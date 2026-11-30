import orders from './__fixtures__/orders-6e43.json'
import {
  AssetInfo,
  didFromNft,
  fetchIncomeOrders,
  formatTotals,
  SubgraphOrder,
  summarizeIncome
} from './income'

// Fixture: the subgraph's answer for 中村 (0x6E43…) on 2026-11-30 — 3 analyses of
// ささやき竹草子 (10 JPYC each, bought by 田中), 5 downloads of the 2026-11-25
// JPYC price test (4 by 田中, 1 by 中村 himself).
const ME = '0x6E43f56B211d537C6B19Dc89414FE9506f5532C3'
const NODE = '0x8937149121566d44e8f0a321397B1baa114033f6'
const SASAYAKI = '0xcb43f885d5505a6a11cb029f8f01029ac17ae3eb'
const PRICE_TEST = '0x702af0654507f59cd30e066b089c72e202b70fda'
const ASSETS: Record<string, AssetInfo> = {
  [SASAYAKI]: {
    did: 'did:op:1ceac23031de6ff980f7f052bc2dc5f4bb4c601a360e312812dfd455f0909600',
    name: 'ささやき竹草子',
    serviceTypes: ['compute']
  },
  [PRICE_TEST]: {
    did: 'did:op:41f53cfdbe808655e358ce113d4897b7b7adfc7b257a3f966618217d3fe14499',
    name: 'Test: JPYC price',
    serviceTypes: ['access']
  }
}
const O = orders as unknown as SubgraphOrder[]

describe('archive income', () => {
  it('derives the DID from the NFT address', () => {
    expect(
      didFromNft('0x4452bea3dfcfcb44453070cd46ef441f9e599ee9', 11155111)
    ).toBe(ASSETS[SASAYAKI].did)
  })

  it('counts each analysis and its price', () => {
    const s = summarizeIncome(ME, O, ASSETS, [NODE])
    expect(s.computeCount).toBe(3)
    expect(s.computeTotals).toEqual({ JPYC: 30 })
    const d = s.datasets.find((x) => x.datatoken === SASAYAKI)
    expect(d.count).toBe(3)
    expect(d.payments.every((p) => p.use === 'compute')).toBe(true)
    // newest first
    const ts = d.payments.map((p) => p.timestamp)
    expect([...ts].sort((a, b) => b - a)).toEqual(ts)
  })

  it('keeps downloads apart and leaves out the publisher buying its own dataset', () => {
    const s = summarizeIncome(ME, O, ASSETS, [NODE])
    const d = s.datasets.find((x) => x.datatoken === PRICE_TEST)
    expect(d.payments).toHaveLength(5)
    expect(d.payments.filter((p) => p.ownPurchase)).toHaveLength(1)
    expect(d.count).toBe(4)
    expect(s.otherCount).toBe(4)
    expect(s.otherTotals).toEqual({ JPYC: 40 })
  })

  it('treats an order whose consumer is the node as an analysis when the catalogue does not know the asset', () => {
    const s = summarizeIncome(ME, O, {}, [NODE])
    expect(s.computeCount).toBe(3)
    expect(
      s.datasets.find((x) => x.datatoken === PRICE_TEST).payments[0].use
    ).toBe('unknown')
  })

  it('does not count a template-1 price as received (it stays in the exchange)', () => {
    const t1 = O.map((o) => ({
      ...o,
      datatoken: { ...o.datatoken, templateId: '1' }
    }))
    const s = summarizeIncome(ME, t1, ASSETS, [NODE])
    expect(s.computeCount).toBe(0)
    expect(s.datasets[0].payments.every((p) => p.heldInExchange)).toBe(true)
  })

  it('formats totals per token', () => {
    expect(formatTotals({ JPYC: 30 })).toBe('30 JPYC')
    expect(formatTotals({ JPYC: 10.02, USDC: 1 })).toBe('10.02 JPYC + 1 USDC')
    expect(formatTotals({})).toBe('0')
  })

  it('asks the subgraph with the lower-cased address and surfaces its errors', async () => {
    let body: any
    const ok = (async (_u: string, init: any) => {
      body = JSON.parse(init.body)
      return { ok: true, json: async () => ({ data: { orders: O } }) }
    }) as any
    expect(await fetchIncomeOrders('https://sg', ME, ok)).toHaveLength(8)
    expect(body.variables.collector).toBe(ME.toLowerCase())
    const bad = (async () => ({
      ok: true,
      json: async () => ({ errors: [{ message: 'boom' }] })
    })) as any
    await expect(fetchIncomeOrders('https://sg', ME, bad)).rejects.toThrow(
      'boom'
    )
  })
})
