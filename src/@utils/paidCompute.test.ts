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
jest.mock('./ocean', () => ({ getOceanConfig: jest.fn() }))

// Fake contracts: the escrow at ESCROW, the token everywhere else. Each records the
// transactions sent, so a test can say exactly which steps ran.
const ESCROW = '0x98307499910691aaA93A2D753A02ca5d908D3Cf7'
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
import {
  buildPaidResourceRequest,
  ensureEscrowReady,
  firstPaidFee,
  isPaidComputeEnv,
  paidJobCost,
  paidJobDuration,
  paidPricePerMinute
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
