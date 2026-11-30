import { estimateSeconds } from './jobSeconds'

const JPYC = '0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29'
// Shapes copied from the node's /api/services/computeEnvironments (2026-11-30).
const freeEnv = { maxJobDuration: 900, minJobDuration: 60, fees: {} }
const paidEnv = (price: number) => ({
  maxJobDuration: 900,
  minJobDuration: 60,
  fees: {
    '11155111': [
      {
        feeToken: JPYC,
        prices: [
          { id: 'cpu', price },
          { id: 'ram', price: 0 },
          { id: 'disk', price: 0 }
        ]
      }
    ]
  }
})

describe('estimateSeconds', () => {
  it('free env: the env upper bound (unchanged)', () => {
    expect(estimateSeconds(freeEnv, 900)).toBe(900)
  })
  it('paid env: the duration the portal orders (300 s), same as the cost column', () => {
    expect(estimateSeconds(paidEnv(1), 900)).toBe(300)
    expect(estimateSeconds(paidEnv(0.5), 900)).toBe(300)
  })
  it('no env: the fallback', () => {
    expect(estimateSeconds(undefined, 600)).toBe(600)
  })
})
