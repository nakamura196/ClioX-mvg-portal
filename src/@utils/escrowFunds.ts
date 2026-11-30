// [local patch] Ocean Node 4.x paid compute: the payer's escrow balance on the profile.
// Not in upstream; see scripts/local-patches.txt.
//
// A paid job deposits its upper bound into Ocean's Escrow contract; the node locks it at the
// start and claims only the minutes the job ran. The rest stays in the payer's escrow balance
// ("available"). It pays for the next paid job, or the payer takes it back with withdraw().
// Before 2026-11-30 the portal had no screen for this (only scripts/setup/ch12-escrow-reset.mjs).
//
// The node tells the escrow address only in its compute quote (payment.escrowAddress), so the
// profile, which has no quote, keeps it here per chain. Same address as the node returned on
// Sepolia 2026-11-28..30. Tokens: the fee tokens of the paid environments on the mdx-clio node.
import { ethers } from 'ethers'

const ESCROW_ABI = [
  'function getUserFunds(address payer, address token) view returns (tuple(uint256 available, uint256 locked))',
  'function withdraw(address[] tokens, uint256[] amounts)'
]
const TOKEN_ABI = [
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)'
]

const ESCROWS: Record<number, { escrow: string; tokens: string[] }> = {
  11155111: {
    escrow: '0x98307499910691aaA93A2D753A02ca5d908D3Cf7',
    tokens: ['0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29'] // JPYC (test token)
  }
}

export interface EscrowFundsRow {
  token: string
  symbol: string
  decimals: number
  /** whole tokens, as a decimal string */
  available: string
  /** whole tokens held for running jobs; the node claims or releases it */
  locked: string
}

export function escrowFor(
  chainId: number
): { escrow: string; tokens: string[] } | undefined {
  return ESCROWS[chainId]
}

/** The payer's escrow balance per token; tokens with nothing available or locked are left out. */
export async function readEscrowFunds(
  provider: ethers.providers.Provider,
  chainId: number,
  account: string
): Promise<EscrowFundsRow[]> {
  const conf = escrowFor(chainId)
  if (!conf) return []
  const escrow = new ethers.Contract(conf.escrow, ESCROW_ABI, provider)
  const rows = await Promise.all(
    conf.tokens.map(async (token) => {
      const erc20 = new ethers.Contract(token, TOKEN_ABI, provider)
      const [funds, symbol, decimals] = await Promise.all([
        escrow.getUserFunds(account, token),
        erc20.symbol(),
        erc20.decimals()
      ])
      const available = ethers.BigNumber.from(funds.available)
      const locked = ethers.BigNumber.from(funds.locked)
      if (available.isZero() && locked.isZero()) return undefined
      return {
        token,
        symbol,
        decimals: Number(decimals),
        available: ethers.utils.formatUnits(available, decimals),
        locked: ethers.utils.formatUnits(locked, decimals)
      }
    })
  )
  return rows.filter(Boolean) as EscrowFundsRow[]
}

/** Only the profile's own wallet may withdraw, and only when something is available. */
export function canWithdraw(
  row: Pick<EscrowFundsRow, 'available'>,
  viewer: string | undefined,
  account: string
): boolean {
  if (!viewer || viewer.toLowerCase() !== account.toLowerCase()) return false
  return Number(row.available) > 0
}

/**
 * Withdraw everything available for one token. The amount is read again just before sending,
 * so a job that started in between (and locked part of it) cannot make the withdraw revert.
 * Returns the transaction hash after it is mined.
 */
export async function withdrawEscrow(
  signer: ethers.Signer,
  chainId: number,
  token: string
): Promise<string> {
  const conf = escrowFor(chainId)
  if (!conf) throw new Error(`No escrow known for chain ${chainId}`)
  const escrow = new ethers.Contract(conf.escrow, ESCROW_ABI, signer)
  const payer = await signer.getAddress()
  const funds = await escrow.getUserFunds(payer, token)
  const available = ethers.BigNumber.from(funds.available)
  if (available.isZero()) throw new Error('Nothing to withdraw')
  const tx = await escrow.withdraw([token], [available])
  await tx.wait()
  return tx.hash
}
