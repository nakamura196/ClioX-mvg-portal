// [prototype] Archive income (2026-11-30): what a publisher received each time
// one of its priced datasets was ordered (for an analysis or a download).
//
// Source: the Ocean subgraph's Order entities whose datatoken pays this
// address (datatoken.paymentCollector). For a template-2 datatoken the price
// goes to the payment collector inside the same transaction
// (buyFromFreAndOrder → FixedRateExchange collectBT), so each order is money
// already received. The buyer pays Ocean's 0.2 % community fee on top; the
// publisher gets the full price (measured 2026-11-29: 中村 +10.00 JPYC for a
// 10 JPYC order, buyer −10.02).
//
// Template-1 datatokens leave the price in the exchange until someone calls
// collectBT, so those rows are marked "held in the exchange", not received.

import { ethers } from 'ethers'

/** Ocean's DID of an asset: sha256(checksummed NFT address + chainId).
 *  Checked 2026-11-30: NFT 0x4452…9ee9 on Sepolia → did:op:1cea…9600. */
export function didFromNft(nftAddress: string, chainId: number): string {
  const hash = ethers.utils.sha256(
    ethers.utils.toUtf8Bytes(ethers.utils.getAddress(nftAddress) + chainId)
  )
  return `did:op:${hash.slice(2)}`
}

export const INCOME_QUERY = `query ArchiveIncome($collector: String!, $first: Int!) {
  orders(
    first: $first
    orderBy: createdTimestamp
    orderDirection: desc
    where: { lastPriceValue_gt: 0, datatoken_: { paymentCollector: $collector } }
  ) {
    tx
    createdTimestamp
    serviceIndex
    lastPriceValue
    lastPriceToken { address symbol }
    payer { id }
    consumer { id }
    datatoken { address templateId nft { address } }
  }
}`

export interface SubgraphOrder {
  tx: string
  createdTimestamp: number
  serviceIndex: number
  lastPriceValue: string
  lastPriceToken: { address: string; symbol: string }
  payer: { id: string }
  consumer: { id: string }
  datatoken: {
    address: string
    templateId: string | number
    nft: { address: string }
  }
}

export type UseKind = 'compute' | 'access' | 'unknown'

/** What the portal knows about a datatoken from the catalogue. */
export interface AssetInfo {
  did: string
  name: string
  /** service type of each service index (compute / access) */
  serviceTypes: string[]
}

export interface Payment {
  tx: string
  timestamp: number
  payer: string
  amount: number
  symbol: string
  use: UseKind
  /** the publisher bought its own dataset: no money came from anyone else */
  ownPurchase: boolean
  /** template 1: the price is still in the exchange */
  heldInExchange: boolean
}

export interface DatasetIncome {
  datatoken: string
  did?: string
  name?: string
  payments: Payment[]
  /** received from others, per token symbol */
  totals: Record<string, number>
  /** number of received payments from others */
  count: number
}

export interface IncomeSummary {
  datasets: DatasetIncome[]
  /** received from others for analyses, per symbol */
  computeTotals: Record<string, number>
  computeCount: number
  /** received from others for downloads (and unknown use), per symbol */
  otherTotals: Record<string, number>
  otherCount: number
}

const add = (t: Record<string, number>, sym: string, v: number) => {
  // keep two-decimal tokens exact enough for display (JPYC, USDC)
  t[sym] = Math.round(((t[sym] || 0) + v) * 1e6) / 1e6
}

/** Use of one order: the dataset's service type at that index; if the
 *  catalogue does not know the asset, an order whose consumer is a compute
 *  node is an analysis (compute orders name the node as consumer). */
export function kindOfOrder(
  o: SubgraphOrder,
  asset: AssetInfo | undefined,
  nodeAddresses: string[]
): UseKind {
  const type = asset?.serviceTypes?.[o.serviceIndex]
  if (type === 'compute') return 'compute'
  if (type === 'access') return 'access'
  const nodes = nodeAddresses.map((a) => a.toLowerCase())
  if (nodes.includes(o.consumer.id.toLowerCase())) return 'compute'
  return 'unknown'
}

export function summarizeIncome(
  collector: string,
  orders: SubgraphOrder[],
  assets: Record<string, AssetInfo>,
  nodeAddresses: string[]
): IncomeSummary {
  const me = collector.toLowerCase()
  const byDt = new Map<string, DatasetIncome>()
  const s: IncomeSummary = {
    datasets: [],
    computeTotals: {},
    computeCount: 0,
    otherTotals: {},
    otherCount: 0
  }
  for (const o of orders) {
    const dt = o.datatoken.address.toLowerCase()
    const asset = assets[dt]
    let d = byDt.get(dt)
    if (!d) {
      d = {
        datatoken: dt,
        did: asset?.did,
        name: asset?.name,
        payments: [],
        totals: {},
        count: 0
      }
      byDt.set(dt, d)
    }
    const amount = Number(o.lastPriceValue)
    const symbol = o.lastPriceToken?.symbol || '?'
    const p: Payment = {
      tx: o.tx,
      timestamp: Number(o.createdTimestamp),
      payer: o.payer.id.toLowerCase(),
      amount,
      symbol,
      use: kindOfOrder(o, asset, nodeAddresses),
      ownPurchase: o.payer.id.toLowerCase() === me,
      heldInExchange: String(o.datatoken.templateId) !== '2'
    }
    d.payments.push(p)
    if (p.ownPurchase || p.heldInExchange || !(amount > 0)) continue
    add(d.totals, symbol, amount)
    d.count++
    if (p.use === 'compute') {
      add(s.computeTotals, symbol, amount)
      s.computeCount++
    } else {
      add(s.otherTotals, symbol, amount)
      s.otherCount++
    }
  }
  for (const d of byDt.values())
    d.payments.sort((a, b) => b.timestamp - a.timestamp)
  s.datasets = [...byDt.values()].sort(
    (a, b) => (b.payments[0]?.timestamp || 0) - (a.payments[0]?.timestamp || 0)
  )
  return s
}

export function formatTotals(t: Record<string, number>): string {
  const parts = Object.entries(t).map(
    ([sym, v]) => `${Number(v.toFixed(6)).toString()} ${sym}`
  )
  return parts.length ? parts.join(' + ') : '0'
}

export async function fetchIncomeOrders(
  subgraphUri: string,
  collector: string,
  fetcher: typeof fetch = fetch
): Promise<SubgraphOrder[]> {
  const res = await fetcher(
    `${subgraphUri}/subgraphs/name/oceanprotocol/ocean-subgraph`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: INCOME_QUERY,
        variables: { collector: collector.toLowerCase(), first: 1000 }
      })
    }
  )
  if (!res.ok) throw new Error(`subgraph ${res.status}`)
  const json = await res.json()
  if (json.errors?.length) throw new Error(json.errors[0].message)
  return json.data?.orders || []
}
