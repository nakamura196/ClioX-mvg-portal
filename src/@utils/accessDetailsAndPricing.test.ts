// [local patch] validOrderTx only while the order is valid (expired orders made the order box say "already bought"). See scripts/local-patches.txt.
import { getAccessDetailsFromTokenPrice } from './accessDetailsAndPricing'

const now = Date.now() / 1000
const tokenPrice = (ageSeconds: number) =>
  ({
    templateId: 2,
    orders: [
      {
        tx: '0xorder',
        createdTimestamp: now - ageSeconds,
        providerFee: null,
        reuses: []
      }
    ],
    dispensers: [],
    fixedRateExchanges: [
      {
        exchangeId: '0xex',
        price: '10',
        active: true,
        baseToken: {
          symbol: 'JPYC',
          name: 'JPY Coin',
          address: '0xjpyc',
          decimals: 18
        },
        datatoken: { symbol: 'DT', name: 'DT', address: '0xdt' }
      }
    ]
  } as any)

describe('getAccessDetailsFromTokenPrice: previous order', () => {
  it('keeps the order while it is within the service timeout', () => {
    const d = getAccessDetailsFromTokenPrice(tokenPrice(600), 3600)
    expect(d.isOwned).toBe(true)
    expect(d.validOrderTx).toBe('0xorder')
  })

  it('drops an expired order, so the price is asked again', () => {
    const d = getAccessDetailsFromTokenPrice(tokenPrice(9 * 3600), 3600)
    expect(d.isOwned).toBe(false)
    expect(d.validOrderTx).toBeUndefined()
  })

  it('keeps the order forever when the timeout is 0', () => {
    const d = getAccessDetailsFromTokenPrice(tokenPrice(9 * 3600), 0)
    expect(d.validOrderTx).toBe('0xorder')
  })
})
