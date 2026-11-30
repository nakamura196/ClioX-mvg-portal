// [local patch] Ocean Node 4.x paid compute: the payer's escrow balance on the profile.
// Not in upstream; see scripts/local-patches.txt.
// Case from 2026-11-30: after a place B job the node locked 2.5 JPYC, claimed 1 JPYC and
// returned 1.5 JPYC to 田中's escrow balance, which until now only a script could withdraw.
import { ethers } from 'ethers'
import { JPYC, SEPOLIA } from '../../.jest/__fixtures__/computeEnvsNode42'

const ESCROW = '0x98307499910691aaA93A2D753A02ca5d908D3Cf7'
const PAYER = '0x05f174c45840f431d58dA24E7aCE6D107Da1C085'
const OTHER = '0x6E43f56B211d537C6B19Dc89414FE9506f5532C3'
const jpyc = (n: number) => ethers.utils.parseUnits(String(n), 18)

const sent: { fn: string; args: any[] }[] = []
let funds = { available: jpyc(1.5), locked: jpyc(0) }
jest.spyOn(ethers, 'Contract').mockImplementation(((address: string) =>
  address.toLowerCase() === ESCROW.toLowerCase()
    ? {
        getUserFunds: async () => funds,
        withdraw: (...a: any[]) => {
          sent.push({ fn: 'withdraw', args: a })
          return Promise.resolve({
            hash: '0xabc',
            wait: () => Promise.resolve({ status: 1 })
          })
        }
      }
    : {
        symbol: async () => 'JPYC',
        decimals: async () => 18
      }) as any)

// eslint-disable-next-line import/first
import {
  canWithdraw,
  escrowFor,
  readEscrowFunds,
  withdrawEscrow
} from './escrowFunds'

beforeEach(() => {
  sent.length = 0
  funds = { available: jpyc(1.5), locked: jpyc(0) }
})

describe('escrow on the profile', () => {
  it('knows the Sepolia escrow and its token, and nothing for other chains', () => {
    expect(escrowFor(SEPOLIA)?.escrow).toBe(ESCROW)
    expect(escrowFor(SEPOLIA)?.tokens).toEqual([JPYC])
    expect(escrowFor(1)).toBeUndefined()
  })

  it('reads available and locked per token, in whole tokens', async () => {
    funds = { available: jpyc(1.5), locked: jpyc(2.5) }
    const rows = await readEscrowFunds({} as any, SEPOLIA, PAYER)
    expect(rows).toEqual([
      expect.objectContaining({
        token: JPYC,
        symbol: 'JPYC',
        available: '1.5',
        locked: '2.5'
      })
    ])
  })

  it('leaves out a token with nothing in it', async () => {
    funds = { available: jpyc(0), locked: jpyc(0) }
    expect(await readEscrowFunds({} as any, SEPOLIA, PAYER)).toEqual([])
  })

  it('only the owner of the profile may withdraw, and only what is available', () => {
    const row = { available: '1.5', locked: '0' } as any
    expect(canWithdraw(row, PAYER.toLowerCase(), PAYER)).toBe(true)
    expect(canWithdraw(row, OTHER, PAYER)).toBe(false)
    expect(canWithdraw(row, undefined, PAYER)).toBe(false)
    expect(
      canWithdraw({ available: '0', locked: '2.5' } as any, PAYER, PAYER)
    ).toBe(false)
  })

  it('withdraws the whole available amount (read again just before), not the locked part', async () => {
    funds = { available: jpyc(1.5), locked: jpyc(2.5) }
    const signer = { getAddress: async () => PAYER } as any
    const hash = await withdrawEscrow(signer, SEPOLIA, JPYC)
    expect(hash).toBe('0xabc')
    expect(sent).toHaveLength(1)
    expect(sent[0].args[0]).toEqual([JPYC])
    expect(sent[0].args[1][0].toString()).toBe(jpyc(1.5).toString())
  })

  it('sends nothing when nothing is available', async () => {
    funds = { available: jpyc(0), locked: jpyc(2.5) }
    const signer = { getAddress: async () => PAYER } as any
    await expect(withdrawEscrow(signer, SEPOLIA, JPYC)).rejects.toThrow(
      /nothing to withdraw/i
    )
    expect(sent).toHaveLength(0)
  })
})
