# Ocean subsidy providers vs GreenReward

Ocean Protocol's contracts v3.0.0 (24 Sep 2026) added **subsidy providers**: a third party can pay back part of what a user is charged for a compute job.
Clio-X already rewards greener choices with its own contract, `GreenReward` (see [Rewarding greener choices](/project/reward-options)).
On 1 Dec 2026 we tried Ocean's own provider on Sepolia to see how much of the green reward Ocean's parts can do without any new contract.

**Short answer: we keep `GreenReward`; Ocean's subsidy providers cannot replace it.**
A fixed discount for the greener environment works with Ocean's parts and configuration only.
A reward based on each job's estimated carbon does not, because the provider is never told which job it is paying for, and the "greener environment" label is set by the node without any check.
`GreenReward` covers exactly this gap: a checker apart from the node re-estimates each job and signs the result, and the payment is bound to that signature.

## What we ran

Only Ocean's code was used: `OPFSubsidyProvider` from oceanprotocol/contracts tag v3.2.0, unchanged, against Ocean's v3 Escrow on Sepolia.

| Part                                                                     | Address                                                                                                                               |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Ocean v3 Escrow (from Ocean's `addresses/address.json`, `version()` = 2) | [`0xB219578a03474dDE345AC50B93198E7bf3e2a4BF`](https://eth-sepolia.blockscout.com/address/0xB219578a03474dDE345AC50B93198E7bf3e2a4BF) |
| `OPFSubsidyProvider`, owned by the operator wallet                       | [`0x6ae32022984ded82022d2aA994Cd7f4ECD323Df7`](https://eth-sepolia.blockscout.com/address/0x6ae32022984ded82022d2aA994Cd7f4ECD323Df7) |
| Token: PLAY (test token, no value)                                       | `0xa497eDb2e5B86a223737C66002cb24896AC9c932`                                                                                          |

Configuration of the provider:

- Claim-time mode (`setSubsidyMode`, REFUND_ONLY): the subsidy is paid back to the user when the node claims.
- 25 % of the charge, in PLAY, no period caps (`setTokenLimits`). 25 % is a demonstration value.
- Allowed `jobType` values: only `1` (`setAllowedJobTypes([1])`). We used `jobType` as the environment: 1 = place B (lower carbon), 2 = place A.
- Funded with 100 PLAY.

The user was 田中 (`0x05f1…C085`): deposited 2 PLAY in the Escrow and authorized the node.
The operator wallet stood in for the node. The production node (Ocean Node 4.2.0 on mdx) still uses the older Escrow `0x9830…3Cf7`, which has no subsidy hooks (its `createLock` takes 5 arguments). We did not upgrade it for this trial. Ocean Node 5.x names providers itself (`SUBSIDY_PROVIDERS`).

## Result

Two jobs of 1 PLAY each, Sepolia blocks 12251937–12251949:

| Job     | `jobType` | Charged | Back to the user | Claim transaction                                                                                                             |
| ------- | --------- | ------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| place B | 1         | 1 PLAY  | 0.25 PLAY        | [`0x7098d0f5…aa03`](https://eth-sepolia.blockscout.com/tx/0x7098d0f5debd3cbc1f343cad2ea645537b29e0a5c603bc304b1a3a7cfdc4aa03) |
| place A | 2         | 1 PLAY  | 0                | [`0xb3ffffc9…cfa9`](https://eth-sepolia.blockscout.com/tx/0xb3ffffc9991a8ddc36de9fc588ce26a8da642215ff3b89cd82559462e723cfa9) |

Read on chain afterwards: the user's Escrow balance was 0.25 PLAY, the provider held 99.75 PLAY.
The provider was deployed in [`0xbfddd9dc…201f`](https://eth-sepolia.blockscout.com/tx/0xbfddd9dc264fabef2c7de94cabdc05ee1774e7ae1541169486c3f7c64187201f); all 13 transactions are listed in the code's README.

## What the provider is told

At the claim, the Escrow calls the provider with these values only (`onSubsidyClaim` in Ocean's `ISubsidyProvider.sol`):

```
node, payer, jobType, token, amount, subsidyNeeded
```

- **No job id.** The Escrow knows the job id (`claimLock` takes it), but does not pass it on. The provider cannot look the job up.
- **No proof.** Ocean's own comment calls `jobType` "opaque category supplied by the node". Nothing ties it to where the job ran.
  Our fork test `test_nodeCanLabelAnyJobGreen` shows a node getting the 25 % for a job it labels `1`, whatever it ran on.
  So the provider has to trust the node. That is fine when the node operator is also the sponsor; it is not when a third party pays.
- **Free jobs never reach the Escrow.** The free environments (mdx and place B) are therefore out of reach of a provider.

## Side by side

|                           | Ocean subsidy provider (tried)          | `GreenReward` (runs since 27 Nov 2026)                                                                              |
| ------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| New contract needed       | No: Ocean's provider and configuration  | Yes: `GreenReward.sol`                                                                                              |
| What decides the amount   | A fixed share per `jobType`             | (highest − chosen) estimated mg CO2e × 1 PLAY per mg, at most 500 PLAY                                              |
| Where the facts come from | The node's `jobType` label, not checked | A checker apart from the node reads the job (owner, environment, time, vCPUs), re-estimates the carbon and signs it |
| Tied to one job           | No                                      | Yes, once per job                                                                                                   |
| Free jobs                 | Not covered                             | Covered                                                                                                             |
| Who triggers the payment  | The node, at its claim                  | The job's owner, with the checker's signature                                                                       |
| Needs a node change       | Ocean Node 5.x and the v3 Escrow        | No                                                                                                                  |

What `GreenReward` adds is therefore the per-job, signed estimate bound to the payment. A plain discount for one environment does not need it.

On Clio-X, the "cheaper greener place" option already runs by price instead: the paid place B environment costs half (see [Running a paid compute environment](/developers/paid-compute#place-b)). That also needs no new contract.

## Limits

- The trial was two jobs, sent by our own scripts. The operator wallet stood in for the node; no Ocean Node sent these claims.
- Only the claim-time mode was tried. Other subsidy modes and the node bonus (`bonusAmount`) were not.
- PLAY has no value. 25 % is a demonstration value.

## Code and how to run it

Fork `nakamura196/ClioX-mvg-portal`, branch `ocean-subsidy` (commit `cb676dd6`), folder [`contracts/ocean-subsidy/`](https://github.com/nakamura196/ClioX-mvg-portal/tree/ocean-subsidy/contracts/ocean-subsidy).

```
zsh fetch-ocean.zsh          # Ocean v3.2.0, OpenZeppelin 4.9.6, forge-std into vendor/
forge test                   # fork tests against the Sepolia Escrow
DRY=1 zsh run-trial.zsh      # simulate
zsh run-trial.zsh            # send (keys from 1Password, never printed)
```

Pitfall: forge's local gas estimates were about half of what Sepolia charged (faucet 54k vs 141k; the provider's deployment over 6.2M gas). Two attempts ran out of gas, so `run-trial.zsh` uses `--skip-simulation` and lets the RPC estimate each transaction.
