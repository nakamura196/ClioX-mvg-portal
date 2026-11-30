// [local patch] Ocean Node 4.x support (paid compute through the Escrow contract). Not in upstream; see scripts/local-patches.txt.
import { Signer, ethers } from 'ethers'
import { Datatoken, Dispenser, LoggerInstance } from '@oceanprotocol/lib'
import Decimal from 'decimal.js'
import { getOceanConfig } from './ocean'
import { getFixedBuyPrice } from './ocean/fixedRateExchange'

/**
 * Paid compute on an Ocean Node 4.x environment that has `fees` and no `free` section.
 *
 * Why a separate path: the portal's ocean.js 3.1.3 knows only the old flow
 * (initialize → order → start, with the compute cost inside the provider fee).
 * Ocean Node 4.x charges compute through the Escrow contract instead:
 *   1. initializeCompute with `payment: { chainId, token, resources }` returns the cost
 *      (`payment.amount`, in wei), the escrow, the payee (the node) and `minLockSeconds`;
 *   2. the consumer deposits that amount into the escrow and authorizes the node to lock it;
 *   3. the consumer orders the dataset and the algorithm (datatokens; the order's consumer is
 *      the node, `env.consumerAddress`);
 *   4. startCompute (signed like freeStartCompute, command "startCompute").
 * The node locks price × amount × ceil(maxJobDuration / 60) at the start and claims only the
 * minutes the job actually ran (measured 2026-11-28: 300 s limit locked 5 JPYC, the 110 s job
 * claimed 2 JPYC, 0.2 % of the claim went to the Escrow's fee address). The rest stays in the
 * consumer's escrow balance and can be used for the next job or withdrawn.
 *
 * The authorization is the smallest that lets this one job start: the node may lock what is
 * already locked plus this job's cost, for minLockSeconds (the node asks maxJobDuration + 3600),
 * one more lock than now. An existing larger authorization is left as it is.
 *
 * Free (Dispenser) assets and priced (fixed rate, template 2) assets are ordered here. A priced
 * asset is bought and ordered in one transaction (buyFromFreAndOrder): the buyer pays the price
 * plus the 0.2 % OPC swap fee, and the datatoken sends the price to its payment collector (the
 * publisher) in the same transaction. Priced template 1 assets are refused (not built).
 * The node does not check the price and does not mark an order as used: one order serves any
 * number of jobs until the compute service's timeout ends (TODO item 4 (a), 2026-11-29).
 */

const ESCROW_ABI = [
  'function deposit(address token, uint256 amount)',
  'function authorize(address token, address payee, uint256 maxLockedAmount, uint256 maxLockSeconds, uint256 maxLockCounts)',
  'function getUserFunds(address payer, address token) view returns (tuple(uint256 available, uint256 locked))',
  'function getAuthorizations(address token, address payer, address payee) view returns (tuple(address payee, uint256 maxLockedAmount, uint256 currentLockedAmount, uint256 maxLockSeconds, uint256 maxLockCounts, uint256 currentLocks)[])'
]
const ERC20_ABI = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function balanceOf(address owner) view returns (uint256)'
]

/**
 * Read a balance until it reaches `min` (true), or give up after `tries` reads (false).
 * A failed read counts as "not yet". Used after the template-1 dispense: the tx is
 * mined, but a public RPC can still answer from an older block, and startOrder's gas
 * estimate then reverts "Not enough datatokens to start Order" (seen 2026-11-30).
 */
export async function waitForBalance(
  read: () => Promise<ethers.BigNumberish>,
  min: ethers.BigNumberish,
  {
    tries = 20,
    delayMs = 3000,
    sleep = (ms: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, ms))
  }: {
    tries?: number
    delayMs?: number
    sleep?: (ms: number) => Promise<void>
  } = {}
): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    try {
      if (ethers.BigNumber.from(await read()).gte(min)) return true
    } catch {
      // not yet
    }
    if (i < tries - 1) await sleep(delayMs)
  }
  return false
}

export interface PaidFeeToken {
  feeToken: string
  prices: { id: string; price: number }[]
}

export interface PaidComputeQuote {
  datasets: any[]
  algorithm: any
  payment: {
    escrowAddress: string
    payee: string
    chainId: number
    minLockSeconds: number
    token: string
    amount: string
  }
}

/** Fee tokens the environment accepts on this chain (Ocean Node 4.x `fees`). */
export function getPaidFeeTokens(env: any, chainId: number): PaidFeeToken[] {
  const list = env?.fees?.[String(chainId)]
  return Array.isArray(list) ? list.filter((f: any) => f?.feeToken) : []
}

/** An environment that only takes paid jobs: it has fees on this chain and no free section. */
export function isPaidComputeEnv(env: any, chainId: number): boolean {
  return !env?.free && getPaidFeeTokens(env, chainId).length > 0
}

/** Resources a paid job asks for: the minimum of each resource (cheapest allowed job). */
export function buildPaidResourceRequest(
  env: any
): { id: string; amount: number }[] {
  return (env?.resources || [])
    .map((r: any) => ({ id: r?.id, amount: Number(r?.min ?? 1) }))
    .filter((r: any) => r.id && Number.isFinite(r.amount) && r.amount > 0)
}

/** Price per minute of that request, in whole tokens (prices in `fees` are whole tokens). */
export function paidPricePerMinute(
  env: any,
  fee: PaidFeeToken,
  resources = buildPaidResourceRequest(env)
): number {
  return resources.reduce((sum, r) => {
    const p = fee.prices?.find((x) => x.id === r.id)?.price || 0
    return sum + p * r.amount
  }, 0)
}

/** maxJobDuration for a paid job: 300 s, kept inside the environment's limits. */
export function paidJobDuration(env: any, wanted = 300): number {
  const min = Number(env?.minJobDuration) || 1
  const max = Number(env?.maxJobDuration) || wanted
  return Math.min(Math.max(wanted, min), max)
}

async function readText(res: Response, what: string): Promise<any> {
  // The node often answers errors in plain text; keep it as the message.
  const raw = await res.text()
  if (!res.ok) {
    LoggerInstance.error(`[paidCompute] ${what}:`, res.status, raw)
    throw new Error(`${what} failed (${res.status}): ${raw}`)
  }
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

export async function initializePaidCompute(
  providerUrl: string,
  params: {
    consumerAddress: string
    environment: string
    chainId: number
    token: string
    maxJobDuration: number
    resources: { id: string; amount: number }[]
    datasets: { documentId: string; serviceId: string }[]
    algorithm: { documentId: string; serviceId: string; meta?: any }
  }
): Promise<PaidComputeQuote> {
  const res = await fetch(`${providerUrl}/api/services/initializeCompute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      consumerAddress: params.consumerAddress,
      environment: params.environment,
      maxJobDuration: params.maxJobDuration,
      datasets: params.datasets,
      algorithm: params.algorithm,
      payment: {
        chainId: params.chainId,
        token: params.token,
        resources: params.resources
      }
    })
  })
  const quote = await readText(res, 'initializeCompute')
  if (!quote?.payment?.amount || !quote?.payment?.escrowAddress)
    throw new Error('The node did not return a payment quote.')
  return quote
}

export async function tokenInfo(
  signer: Signer,
  token: string
): Promise<{ symbol: string; decimals: number }> {
  const c = new ethers.Contract(token, ERC20_ABI, signer)
  const [symbol, decimals] = await Promise.all([c.symbol(), c.decimals()])
  return { symbol, decimals: Number(decimals) }
}

/**
 * Make sure the escrow holds this job's cost for the payer and the node may lock it.
 * Sends at most three transactions (approve, deposit, authorize), each only when needed.
 */
export async function ensureEscrowReady(
  signer: Signer,
  payment: PaidComputeQuote['payment'],
  onStep?: (step: 'approve' | 'deposit' | 'authorize') => void
): Promise<{ deposited: string; authorized: boolean }> {
  const payer = await signer.getAddress()
  const escrowAddress = ethers.utils.getAddress(payment.escrowAddress)
  const token = ethers.utils.getAddress(payment.token)
  const payee = ethers.utils.getAddress(payment.payee)
  const amount = ethers.BigNumber.from(payment.amount)
  const escrow = new ethers.Contract(escrowAddress, ESCROW_ABI, signer)

  const funds = await escrow.getUserFunds(payer, token)
  const available = ethers.BigNumber.from(funds.available ?? funds[0])
  let deposited = ethers.constants.Zero
  if (available.lt(amount)) {
    deposited = amount.sub(available)
    const erc20 = new ethers.Contract(token, ERC20_ABI, signer)
    const allowance = await erc20.allowance(payer, escrowAddress)
    if (ethers.BigNumber.from(allowance).lt(deposited)) {
      onStep?.('approve')
      await (await erc20.approve(escrowAddress, deposited)).wait()
    }
    onStep?.('deposit')
    await (await escrow.deposit(token, deposited)).wait()
  }

  const auths = await escrow.getAuthorizations(token, payer, payee)
  const a = auths?.[0]
  const minLockSeconds = ethers.BigNumber.from(payment.minLockSeconds)
  const enough =
    a &&
    ethers.BigNumber.from(a.maxLockSeconds).gte(minLockSeconds) &&
    ethers.BigNumber.from(a.maxLockedAmount)
      .sub(a.currentLockedAmount)
      .gte(amount) &&
    ethers.BigNumber.from(a.maxLockCounts).gt(a.currentLocks)
  if (!enough) {
    const locked = a
      ? ethers.BigNumber.from(a.currentLockedAmount)
      : ethers.constants.Zero
    const locks = a
      ? ethers.BigNumber.from(a.currentLocks)
      : ethers.constants.Zero
    onStep?.('authorize')
    await (
      await escrow.authorize(
        token,
        payee,
        locked.add(amount),
        minLockSeconds,
        locks.add(1)
      )
    ).wait()
  }
  return { deposited: deposited.toString(), authorized: !enough }
}

/**
 * Order a dataset or algorithm for a compute job on this node. The node checks that the
 * order's consumer is the node itself (env.consumerAddress) and that the provider fee it
 * signed in initializeCompute is the one used.
 */
export async function orderAssetForCompute(
  signer: Signer,
  asset: any,
  initEntry: any,
  nodeConsumerAddress: string
): Promise<string> {
  if (initEntry?.validOrder) return initEntry.validOrder
  const type = asset?.accessDetails?.type
  const templateId = asset?.accessDetails?.templateId
  const name = asset?.metadata?.name || asset?.id
  if (type !== 'free' && type !== 'fixed')
    throw new Error(
      `${name}: this kind of price is not supported on a paid compute environment.`
    )
  if (type === 'fixed' && templateId !== 2)
    throw new Error(
      `${name}: priced datasets with datatoken template 1 are not supported on a paid compute environment.`
    )
  const config = getOceanConfig(asset.chainId)
  const datatoken = new Datatoken(signer)
  const accountId = await signer.getAddress()
  const datatokenAddress =
    asset.accessDetails?.datatoken?.address ||
    asset.services[0].datatokenAddress
  const serviceIndex = Math.max(
    0,
    asset.services.findIndex((s: any) => s.id === initEntry?.serviceId)
  )
  const consumeMarketFee = {
    consumeMarketFeeAddress: ethers.constants.AddressZero,
    consumeMarketFeeAmount: '0',
    consumeMarketFeeToken: ethers.constants.AddressZero
  }
  const { providerFee } = initEntry
  const orderParams = {
    consumer: nodeConsumerAddress,
    serviceIndex,
    _providerFee: providerFee,
    _consumeMarketFee: consumeMarketFee
  }

  if (type === 'fixed') {
    // What the exchange asks for 1 datatoken now: the price plus the OPC fee (no market fee).
    const { baseTokenAmount } = await getFixedBuyPrice(
      asset.accessDetails,
      asset.chainId,
      signer
    )
    const { baseToken } = asset.accessDetails
    const decimals = Number(baseToken?.decimals ?? 18)
    const units = ethers.utils.parseUnits(String(baseTokenAmount), decimals)
    // The datatoken pulls the base token from the buyer, so the datatoken is the spender.
    const erc20 = new ethers.Contract(baseToken.address, ERC20_ABI, signer)
    const allowance = await erc20.allowance(accountId, datatokenAddress)
    if (ethers.BigNumber.from(allowance).lt(units))
      await (await erc20.approve(datatokenAddress, units)).wait()
    const tx: any = await datatoken.buyFromFreAndOrder(
      datatokenAddress,
      orderParams,
      {
        exchangeContract: config.fixedRateExchangeAddress,
        exchangeId: asset.accessDetails.addressOrId,
        maxBaseTokenAmount: String(baseTokenAmount),
        baseTokenAddress: baseToken.address,
        baseTokenDecimals: decimals,
        swapMarketFee: '0',
        marketFeeAddress: ethers.constants.AddressZero
      }
    )
    const r = await tx.wait()
    return r?.transactionHash
  }

  if (templateId === 2) {
    const tx: any = await datatoken.buyFromDispenserAndOrder(
      datatokenAddress,
      orderParams,
      config.dispenserAddress
    )
    const r = await tx.wait()
    return r?.transactionHash
  }
  const dispenser = new Dispenser(config.dispenserAddress, signer)
  const dispenseTx: any = await dispenser.dispense(
    datatokenAddress,
    '1',
    accountId
  )
  // Wait for the datatoken before ordering, or startOrder reverts on Sepolia.
  if (typeof dispenseTx?.wait === 'function') await dispenseTx.wait()
  // ...and until the RPC shows it: a mined tx is not yet seen by every node of a public RPC.
  const dt = new ethers.Contract(datatokenAddress, ERC20_ABI, signer)
  await waitForBalance(
    () => dt.balanceOf(accountId),
    ethers.utils.parseEther('1')
  )
  const tx: any = await datatoken.startOrder(
    datatokenAddress,
    nodeConsumerAddress,
    serviceIndex,
    providerFee,
    consumeMarketFee
  )
  const r = await tx.wait()
  return r?.transactionHash
}

async function signStart(signer: Signer, address: string, nonce: string) {
  const message = String(address) + nonce + 'startCompute'
  const hash = ethers.utils.solidityKeccak256(
    ['bytes'],
    [ethers.utils.hexlify(ethers.utils.toUtf8Bytes(message))]
  )
  return await signer.signMessage(ethers.utils.arrayify(hash))
}

export async function startPaidCompute(
  signer: Signer,
  providerUrl: string,
  params: {
    environment: string
    chainId: number
    token: string
    maxJobDuration: number
    resources: { id: string; amount: number }[]
    datasets: {
      documentId: string
      serviceId: string
      transferTxId: string
      userdata?: any
    }[]
    algorithm: {
      documentId: string
      serviceId: string
      transferTxId: string
      meta?: any
      algocustomdata?: any
    }
  }
): Promise<any> {
  const consumerAddress = await signer.getAddress()
  // Same rule as freeCompute.ts: any number larger than the last one; use the time.
  const nonce = String(Date.now())
  const signature = await signStart(signer, consumerAddress, nonce)
  const res = await fetch(`${providerUrl}/api/services/compute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      consumerAddress,
      nonce,
      signature,
      environment: params.environment,
      maxJobDuration: params.maxJobDuration,
      resources: params.resources,
      datasets: params.datasets,
      algorithm: params.algorithm,
      payment: {
        chainId: params.chainId,
        token: params.token,
        maxJobDuration: params.maxJobDuration,
        resources: params.resources
      }
    })
  })
  return await readText(res, 'startCompute')
}

/**
 * For the environment list: the first fee of a paid-only environment, on whichever chain it
 * is listed (the list has no chain id). Undefined for environments with a free section.
 */
export function firstPaidFee(env: any): PaidFeeToken | undefined {
  if (env?.free || !env?.fees) return undefined
  for (const chainId of Object.keys(env.fees)) {
    const fee = getPaidFeeTokens(env, Number(chainId))[0]
    if (fee) return fee
  }
  return undefined
}

/**
 * What one paid job started from the portal costs at most: price per minute of the cheapest
 * allowed resources x whole minutes of paidJobDuration. This is what the node locks in the
 * escrow at the start; it claims only the minutes the job ran. The order box and the
 * "Compare where to run" table both use this, so they cannot show different numbers.
 * Undefined for an environment without fees (free).
 */
export function paidJobCost(env: any):
  | {
      fee: PaidFeeToken
      pricePerMinute: number
      minutes: number
      maxAmount: number
    }
  | undefined {
  const fee = firstPaidFee(env)
  if (!fee) return undefined
  const pricePerMinute = paidPricePerMinute(env, fee)
  const minutes = Math.ceil(paidJobDuration(env) / 60)
  return { fee, pricePerMinute, minutes, maxAmount: pricePerMinute * minutes }
}

/**
 * Order box totals on a paid environment: the dataset and algorithm prices (to their
 * publishers) plus the escrow upper bound (to the node), merged by token. The balance check
 * uses the result, so a wallet that has the price but not the escrow bound is told so.
 */
export function addToTotals(
  totals: { value: string; symbol: string }[],
  amount: number | string,
  symbol: string
): { value: string; symbol: string }[] {
  const out = totals.map((t) => ({ ...t }))
  const line = out.find((t) => t.symbol === symbol)
  if (line) line.value = new Decimal(line.value || 0).add(amount).toString()
  else out.push({ value: new Decimal(amount).toString(), symbol })
  return out
}
