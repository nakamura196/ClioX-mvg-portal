// [local patch] Ocean Node 4.x paid compute. Not in upstream; see scripts/local-patches.txt.
// The numbers below are the ones measured on Sepolia on 2026-11-28 (TODO item 9 in the
// green-real worktree): 1 JPYC/min, the portal asks 300 s, the node locks 5 JPYC and asks
// minLockSeconds = maxJobDuration + 3600 = 3900.
import { ethers } from 'ethers'
import {
  JPYC,
  SEPOLIA,
  freeEnv,
  paidEnv
} from '../../.jest/__fixtures__/computeEnvsNode42'

jest.mock('@oceanprotocol/lib', () => ({
  LoggerInstance: { error: jest.fn(), log: jest.fn() },
  Datatoken: jest.fn(),
  Dispenser: jest.fn()
}))
jest.mock('./ocean', () => ({
  getOceanConfig: jest.fn(() => ({
    fixedRateExchangeAddress: '0x80E63f73cAc60c1662f27D2DFd2EA834acddBaa8',
    dispenserAddress: '0x2720d405ef7cDC8a2E2e5AeBC8883C99611d893C'
  }))
}))
// What the exchange asks for 1 datatoken of the 10 JPYC dataset: 10 + 0.2 % OPC fee.
jest.mock('./ocean/fixedRateExchange', () => ({
  getFixedBuyPrice: jest.fn(async () => ({
    baseTokenAmount: '10.02',
    oceanFeeAmount: '0.02',
    marketFeeAmount: '0',
    consumeMarketFeeAmount: '0'
  }))
}))

// Fake contracts: the escrow at ESCROW, the token everywhere else. Each records the
// transactions sent, so a test can say exactly which steps ran.
const ESCROW = '0x98307499910691aaA93A2D753A02ca5d908D3Cf7'
const FRE = '0x80E63f73cAc60c1662f27D2DFd2EA834acddBaa8'
const DT = '0x1111111111111111111111111111111111111111'
const NODE = '0x8937149121566d44e8f0a321397B1baa114033f6'
const PAYER = '0x05f174c45840f431d58dA24E7aCE6D107Da1C085'
const sent: { fn: string; args: any[] }[] = []
const tx = (fn: string, args: any[]) => {
  sent.push({ fn, args })
  return Promise.resolve({ wait: () => Promise.resolve({}) })
}
let state: {
  available: ethers.BigNumber
  allowance: ethers.BigNumber
  auth?: {
    maxLockedAmount: ethers.BigNumber
    currentLockedAmount: ethers.BigNumber
    maxLockSeconds: ethers.BigNumber
    maxLockCounts: ethers.BigNumber
    currentLocks: ethers.BigNumber
  }
}
jest.spyOn(ethers, 'Contract').mockImplementation(((address: string) =>
  address.toLowerCase() === ESCROW.toLowerCase()
    ? {
        getUserFunds: async () => ({
          available: state.available,
          locked: ethers.constants.Zero
        }),
        getAuthorizations: async () => (state.auth ? [state.auth] : []),
        deposit: (...a: any[]) => tx('deposit', a),
        authorize: (...a: any[]) => tx('authorize', a)
      }
    : {
        allowance: async () => state.allowance,
        approve: (...a: any[]) => tx('approve', a)
      }) as any)

// eslint-disable-next-line import/first
import { Datatoken } from '@oceanprotocol/lib'
// eslint-disable-next-line import/first
import {
  addToTotals,
  buildPaidResourceRequest,
  orderAssetForCompute,
  ensureEscrowReady,
  firstPaidFee,
  isPaidComputeEnv,
  paidJobCost,
  paidJobDuration,
  paidPricePerMinute,
  waitForBalance
} from './paidCompute'

const signer = { getAddress: async () => PAYER } as any
const jpyc = (n: number) => ethers.utils.parseUnits(String(n), 18)
const payment = {
  escrowAddress: ESCROW,
  payee: NODE,
  chainId: SEPOLIA,
  minLockSeconds: 3900,
  token: JPYC,
  amount: jpyc(5).toString()
}

describe('which environments are paid', () => {
  it('a node 4.2 environment with fees and no free section is paid', () => {
    expect(isPaidComputeEnv(paidEnv, SEPOLIA)).toBe(true)
    expect(firstPaidFee(paidEnv)?.feeToken).toBe(JPYC)
  })
  it('an environment with a free section is not paid (fees is null on the node)', () => {
    expect(isPaidComputeEnv(freeEnv, SEPOLIA)).toBe(false)
    expect(firstPaidFee(freeEnv)).toBeUndefined()
    expect(paidJobCost(freeEnv)).toBeUndefined()
  })
  it('fees on another chain do not make it paid on this chain', () => {
    expect(isPaidComputeEnv(paidEnv, 11155420)).toBe(false)
  })
})

describe('what a paid job costs', () => {
  it('asks the minimum of each resource', () => {
    expect(buildPaidResourceRequest(paidEnv)).toEqual([
      { id: 'cpu', amount: 1 },
      { id: 'ram', amount: 1 },
      { id: 'disk', amount: 1 }
    ])
  })
  it('prices that request per minute (cpu 1, ram 0, disk 0)', () => {
    expect(paidPricePerMinute(paidEnv, firstPaidFee(paidEnv))).toBe(1)
  })
  it('asks 300 s, kept inside the environment limits', () => {
    expect(paidJobDuration(paidEnv)).toBe(300)
    expect(paidJobDuration({ ...paidEnv, maxJobDuration: 120 })).toBe(120)
    expect(paidJobDuration({ ...paidEnv, minJobDuration: 600 })).toBe(600)
  })
  it('locks at most 5 JPYC: 1 JPYC/min x 5 whole minutes (measured on chain)', () => {
    expect(paidJobCost(paidEnv)).toMatchObject({
      pricePerMinute: 1,
      minutes: 5,
      maxAmount: 5
    })
  })
  it('rounds part of a minute up, as the node does', () => {
    expect(paidJobCost({ ...paidEnv, maxJobDuration: 90 })?.minutes).toBe(2)
  })
})

describe('ensureEscrowReady', () => {
  beforeEach(() => {
    sent.length = 0
  })

  it('sends nothing when funds and authorization already cover the job (the 2026-11-28 run)', async () => {
    state = {
      available: jpyc(8),
      allowance: ethers.constants.Zero,
      auth: {
        maxLockedAmount: jpyc(10),
        currentLockedAmount: ethers.constants.Zero,
        maxLockSeconds: ethers.BigNumber.from(7200),
        maxLockCounts: ethers.BigNumber.from(5),
        currentLocks: ethers.constants.Zero
      }
    }
    const r = await ensureEscrowReady(signer, payment)
    expect(sent).toEqual([])
    expect(r).toEqual({ deposited: '0', authorized: false })
  })

  it('first job: approve, deposit the cost, authorize the node for this one job', async () => {
    state = {
      available: ethers.constants.Zero,
      allowance: ethers.constants.Zero
    }
    const steps: string[] = []
    await ensureEscrowReady(signer, payment, (s) => steps.push(s))
    expect(steps).toEqual(['approve', 'deposit', 'authorize'])
    expect(sent.map((s) => s.fn)).toEqual(['approve', 'deposit', 'authorize'])
    const [token, payee, maxLocked, seconds, counts] = sent[2].args
    expect(token).toBe(ethers.utils.getAddress(JPYC))
    expect(payee).toBe(ethers.utils.getAddress(NODE))
    expect(maxLocked.toString()).toBe(jpyc(5).toString())
    expect(seconds.toString()).toBe('3900')
    expect(counts.toString()).toBe('1')
  })

  it('deposits only the shortfall and skips approve when the allowance is enough', async () => {
    state = {
      available: jpyc(3),
      allowance: jpyc(100),
      auth: {
        maxLockedAmount: jpyc(10),
        currentLockedAmount: ethers.constants.Zero,
        maxLockSeconds: ethers.BigNumber.from(7200),
        maxLockCounts: ethers.BigNumber.from(5),
        currentLocks: ethers.constants.Zero
      }
    }
    const r = await ensureEscrowReady(signer, payment)
    expect(sent.map((s) => s.fn)).toEqual(['deposit'])
    expect(sent[0].args[1].toString()).toBe(jpyc(2).toString())
    expect(r.deposited).toBe(jpyc(2).toString())
  })

  it('re-authorizes when maxLockSeconds is below what the node asks (3600 < 3900)', async () => {
    // The pitfall of 2026-11-28: the node refused with "maxLockSeconds too low".
    state = {
      available: jpyc(8),
      allowance: ethers.constants.Zero,
      auth: {
        maxLockedAmount: jpyc(10),
        currentLockedAmount: ethers.constants.Zero,
        maxLockSeconds: ethers.BigNumber.from(3600),
        maxLockCounts: ethers.BigNumber.from(5),
        currentLocks: ethers.constants.Zero
      }
    }
    await ensureEscrowReady(signer, payment)
    expect(sent.map((s) => s.fn)).toEqual(['authorize'])
    expect(sent[0].args[3].toString()).toBe('3900')
  })

  it('keeps what is already locked when it must authorize again', async () => {
    state = {
      available: jpyc(8),
      allowance: ethers.constants.Zero,
      auth: {
        maxLockedAmount: jpyc(5),
        currentLockedAmount: jpyc(5),
        maxLockSeconds: ethers.BigNumber.from(7200),
        maxLockCounts: ethers.BigNumber.from(1),
        currentLocks: ethers.BigNumber.from(1)
      }
    }
    await ensureEscrowReady(signer, payment)
    const [, , maxLocked, , counts] = sent[0].args
    expect(maxLocked.toString()).toBe(jpyc(10).toString())
    expect(counts.toString()).toBe('2')
  })
})

describe('orderAssetForCompute: a priced dataset (fixed price, template 2)', () => {
  const buyFromFreAndOrder = jest.fn(async () => ({
    wait: async () => ({ transactionHash: '0xpriced' })
  }))
  const buyFromDispenserAndOrder = jest.fn()
  beforeEach(() => {
    sent.length = 0
    buyFromFreAndOrder.mockClear()
    ;(Datatoken as unknown as jest.Mock).mockImplementation(() => ({
      buyFromFreAndOrder,
      buyFromDispenserAndOrder
    }))
    state = {
      available: ethers.constants.Zero,
      allowance: ethers.constants.Zero
    }
  })
  const priced = (templateId: number) => ({
    id: 'did:op:priced',
    chainId: SEPOLIA,
    metadata: { name: 'Priced book' },
    services: [{ id: 'compute-1', datatokenAddress: DT }],
    accessDetails: {
      type: 'fixed',
      templateId,
      price: '10',
      addressOrId: '0xexchangeid',
      datatoken: { address: DT },
      baseToken: { address: JPYC, decimals: 18, symbol: 'JPYC' }
    }
  })
  const initEntry = {
    serviceId: 'compute-1',
    providerFee: { providerFeeAmount: '0' }
  }

  it('lets the datatoken take the price plus the OPC fee, then buys and orders in one call', async () => {
    const hash = await orderAssetForCompute(signer, priced(2), initEntry, NODE)
    expect(hash).toBe('0xpriced')
    expect(sent.map((s) => s.fn)).toEqual(['approve'])
    expect(sent[0].args[0]).toBe(DT)
    expect(sent[0].args[1].toString()).toBe(jpyc(10.02).toString())
    const [dt, orderParams, freParams] = buyFromFreAndOrder.mock.calls[0] as any
    expect(dt).toBe(DT)
    // The node accepts the order only when its consumer is the node itself.
    expect(orderParams.consumer).toBe(NODE)
    expect(orderParams._providerFee).toBe(initEntry.providerFee)
    expect(freParams).toMatchObject({
      exchangeContract: FRE,
      exchangeId: '0xexchangeid',
      maxBaseTokenAmount: '10.02',
      baseTokenAddress: JPYC,
      baseTokenDecimals: 18
    })
  })

  it('does not approve again when the datatoken may already take enough', async () => {
    state.allowance = jpyc(20)
    await orderAssetForCompute(signer, priced(2), initEntry, NODE)
    expect(sent).toEqual([])
    expect(buyFromFreAndOrder).toHaveBeenCalledTimes(1)
  })

  it('reuses a valid order without paying again', async () => {
    const hash = await orderAssetForCompute(
      signer,
      priced(2),
      { ...initEntry, validOrder: '0xold' },
      NODE
    )
    expect(hash).toBe('0xold')
    expect(buyFromFreAndOrder).not.toHaveBeenCalled()
  })

  it('refuses a priced template 1 dataset (two transactions, not built)', async () => {
    await expect(
      orderAssetForCompute(signer, priced(1), initEntry, NODE)
    ).rejects.toThrow(/template 1/)
    expect(sent).toEqual([])
  })
})

describe('addToTotals: the order box adds the escrow bound to the dataset price', () => {
  it('adds to the line with the same token', () => {
    expect(
      addToTotals(
        [
          { value: '10', symbol: 'JPYC' },
          { value: '0', symbol: 'OCEAN' }
        ],
        5,
        'JPYC'
      )
    ).toEqual([
      { value: '15', symbol: 'JPYC' },
      { value: '0', symbol: 'OCEAN' }
    ])
  })
  it('adds a new line for another token, and leaves the input alone', () => {
    const totals = [{ value: '10', symbol: 'OCEAN' }]
    expect(addToTotals(totals, 5, 'JPYC')).toEqual([
      { value: '10', symbol: 'OCEAN' },
      { value: '5', symbol: 'JPYC' }
    ])
    expect(totals).toEqual([{ value: '10', symbol: 'OCEAN' }])
  })
})

// 2026-11-30: the dispense tx was mined (block 12242207), but the public RPC answered
// startOrder's gas estimate from an older block and it reverted "Not enough datatokens
// to start Order". So after the dispense the portal waits until the balance shows.
describe('waitForBalance', () => {
  const noSleep = jest.fn(async () => undefined)

  it('keeps reading until the balance reaches the minimum', async () => {
    const reads = ['0', '0', '1000000000000000000']
    const read = jest.fn(async () => ethers.BigNumber.from(reads.shift()))
    await expect(
      waitForBalance(read, ethers.utils.parseEther('1'), { sleep: noSleep })
    ).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('gives up after the last try and lets the caller go on', async () => {
    const read = jest.fn(async () => ethers.BigNumber.from(0))
    await expect(
      waitForBalance(read, 1, { tries: 4, sleep: noSleep })
    ).resolves.toBe(false)
    expect(read).toHaveBeenCalledTimes(4)
  })

  it('treats a failed read as not yet', async () => {
    const read = jest
      .fn()
      .mockRejectedValueOnce(new Error('rpc'))
      .mockResolvedValueOnce(ethers.BigNumber.from(1))
    await expect(waitForBalance(read, 1, { sleep: noSleep })).resolves.toBe(
      true
    )
  })
})
