// Set (or overwrite) the payer's Escrow authorization for one payee, calling the Escrow
// contract directly. ocean-cli 2.1.0's authorizeEscrow leaves an existing authorization
// untouched, so a too-short maxLockSeconds cannot be fixed with it.
//
// Usage: PRIVATE_KEY=... node escrow-authorize.mjs <escrow> <token> <payee> <maxLockedTokens> <maxLockSeconds> <maxLockCounts>
// (amount in whole tokens; the token's decimals are read from the chain)
// Uses ethers from the ch14 ocean-cli install. Prints the authorization before and after.
import { createRequire } from 'node:module'
import os from 'node:os'
const require = createRequire(
  `${os.homedir()}/git/blog/cliox/scripts/ch14/package.json`
)
const { ethers } = require('ethers')

const [escrowAddr, token, payee, maxTokens, maxSeconds, maxCounts] =
  process.argv.slice(2)
if (!maxCounts) {
  console.error(
    'usage: escrow-authorize.mjs <escrow> <token> <payee> <maxLockedTokens> <maxLockSeconds> <maxLockCounts>'
  )
  process.exit(2)
}
const provider = new ethers.JsonRpcProvider(
  process.env.RPC || 'https://ethereum-sepolia-rpc.publicnode.com'
)
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider)
const escrow = new ethers.Contract(
  escrowAddr,
  [
    'function authorize(address token, address payee, uint256 maxLockedAmount, uint256 maxLockSeconds, uint256 maxLockCounts)',
    'function getAuthorizations(address token, address payer, address payee) view returns (tuple(address payee, uint256 maxLockedAmount, uint256 currentLockedAmount, uint256 maxLockSeconds, uint256 maxLockCounts, uint256 currentLocks)[])'
  ],
  wallet
)
const erc20 = new ethers.Contract(
  token,
  ['function decimals() view returns (uint8)'],
  provider
)
const show = async (label) => {
  const a = await escrow.getAuthorizations(token, wallet.address, payee)
  console.log(
    label,
    a.map((x) => ({
      maxLockedAmount: x.maxLockedAmount.toString(),
      currentLockedAmount: x.currentLockedAmount.toString(),
      maxLockSeconds: x.maxLockSeconds.toString(),
      maxLockCounts: x.maxLockCounts.toString(),
      currentLocks: x.currentLocks.toString()
    }))
  )
}
await show('before:')
const amount = ethers.parseUnits(maxTokens, await erc20.decimals())
const tx = await escrow.authorize(
  token,
  payee,
  amount,
  BigInt(maxSeconds),
  BigInt(maxCounts)
)
console.log('authorize tx:', tx.hash)
await tx.wait()
await show('after:')
