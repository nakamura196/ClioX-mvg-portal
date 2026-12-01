# Environment-level subsidy with Ocean's parts only (Sepolia trial, 2026-12-01)

Question for the green-fee paper: how much of the green reward can be built from what
Ocean already provides? Ocean contracts v3.0.0 (2026-09-24) added _subsidy providers_: a
third party pays part of a payer's escrow claim. This folder runs Ocean's **own**
`OPFSubsidyProvider` (contracts tag v3.2.0, unchanged; nothing of ours is compiled in)
against Ocean's **own** Escrow on Sepolia.

## Setup

- Escrow: Ocean v3 on Sepolia `0xB219578a03474dDE345AC50B93198E7bf3e2a4BF`
  (from `addresses/address.json` of oceanprotocol/contracts; `version()` = 2).
- Provider: `OPFSubsidyProvider` `0x6ae32022984ded82022d2aA994Cd7f4ECD323Df7`, owner = operator
  (trial wallet). Claim-time (REFUND_ONLY), 25 % of a job in PLAY, no period caps,
  jobType allow-list = `[1]`, funded with 100 PLAY.
- `jobType` is the environment: 1 = place B (lower carbon), 2 = place A.
- Payer: Tanaka `0x05f1…1085` (deposits 2 PLAY, authorizes the stand-in node).
- Node: the operator wallet stands in as payee. The production node (Ocean Node 4.2.0 on
  mdx-clio) still uses the older escrow, which has no subsidy hooks; Ocean Node 5.x names
  providers itself (`SUBSIDY_PROVIDERS`). Not upgraded for this trial.

## Result (Sepolia, blocks 12251937–12251949 = 0xbaf321–0xbaf32d)

| Job     | jobType | Charge | Back to payer | claimLock tx      |
| ------- | ------- | ------ | ------------- | ----------------- |
| place-B | 1       | 1 PLAY | 0.25 PLAY     | `0x7098d0f5…aa03` |
| place-A | 2       | 1 PLAY | 0             | `0xb3ffffc9…cfa9` |

Checked on chain afterwards: payer's escrow balance 0.25 PLAY, provider 99.75 PLAY.
All 13 transactions in `broadcast/EnvSubsidyTrial.s.sol/11155111/run-latest.json` (gitignored).

## What it shows

- A per-environment discount paid by a third party needs **no new contract**: Ocean's
  escrow and Ocean's provider do it with configuration.
- At claim time the provider receives only `(node, payer, jobType, token, amount,
subsidyNeeded)`: no job id and no proof. `jobType` is whatever the node sends, so the
  provider cannot tell where the job ran (`test_nodeCanLabelAnyJobGreen`). Free jobs never
  reach the escrow, so they are out of scope.
- What GreenReward adds is therefore unchanged: a per-job estimate recomputed and signed
  by a checker apart from the node, bound to the payment, free jobs included.

## Run

```
zsh fetch-ocean.zsh          # Ocean v3.2.0, OpenZeppelin 4.9.6, forge-std into vendor/
forge test                   # fork tests against the Sepolia escrow
DRY=1 zsh run-trial.zsh      # simulate
zsh run-trial.zsh            # send (keys from 1Password, never printed)
```

Pitfall (2026-12-01): forge's local gas estimates were about half of what Sepolia charged
(faucet 54k vs 141k; provider deploy over 6.2M). Two attempts failed out of gas, so
`run-trial.zsh` uses `--skip-simulation` (the RPC estimates each transaction).
