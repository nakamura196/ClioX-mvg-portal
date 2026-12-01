#!/usr/bin/env zsh
# Run script/EnvSubsidyTrial.s.sol on Sepolia. Keys come from 1Password and are never printed.
# Usage: zsh run-trial.zsh        (DRY=1 simulates only)
# Before: the operator takes 1,000 PLAY from the faucet with cast send ... faucet() --gas-limit 200000
# (forge under-estimates faucet(): 2026-12-01 it ran out of gas twice, 0x6b7a..b753, 0xd79d..ecb).
set -euo pipefail
cd "${0:A:h}"
RPC="${RPC:-https://ethereum-sepolia-rpc.publicnode.com}"
export OPERATOR_KEY="$(op item get 'Clio-X Sepolia trial wallet' --vault Personal --fields private_key --reveal)"
export PAYER_KEY="$(op item get 'Clio-X Sepolia tanaka buyer' --vault Personal --fields private_key --reveal)"
if [[ -n "${DRY:-}" ]]; then
  forge script script/EnvSubsidyTrial.s.sol:EnvSubsidyTrial --rpc-url "$RPC" 2>&1 | grep -E 'provider|payer|Error|revert|SIMULATION'
else
  forge script script/EnvSubsidyTrial.s.sol:EnvSubsidyTrial --rpc-url "$RPC" --broadcast --slow --skip-simulation --gas-estimate-multiplier 130 2>&1 | grep -E 'provider|payer|Hash|ONCHAIN EXECUTION|Error|revert'
fi
unset OPERATOR_KEY PAYER_KEY
