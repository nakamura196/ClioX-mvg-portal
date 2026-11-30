#!/usr/bin/env zsh
# Run one PAID compute job on the third environment of the mdx-clio Ocean Node
# ("mdx-kashiwa-paid-cpu", priced in JPYC) with the consumer wallet (田中 0x05f1…C085),
# paying through the Ocean Escrow contract.
#
# Usage: zsh deploy/ocean-node/scripts/try-paid-job.zsh <out-dir> [maxJobDuration-seconds]
#
# Steps: 1) balances before  2) depositEscrow (JPYC)  3) authorizeEscrow (payee = node)
#        4) startCompute on the paid env  5) wait for the job  6) balances after.
# The node locks the cost at job start and claims it later (paymentClaimInterval 300 s),
# so JPYC reaches the node wallet some minutes after the job ends: rerun step 6 with
#   zsh deploy/ocean-node/scripts/try-paid-job.zsh <out-dir> --balances-only
# Cost: the node LOCKS price × amount × ceil(maxJobDuration / 60) at the start (cpu 1 at
# 1 JPYC/min, 300 s → 5 JPYC) and CLAIMS only the minutes the job actually ran, rounded up
# (2026-11-28: ran 110 s → claimed 2 JPYC; 1.996 to the node, 0.004 = 0.2 % to 0x0ee8…7250;
# the rest stays in the buyer's escrow balance).
# The authorization's maxLockSeconds must be ≥ maxJobDuration + 3600, and ocean-cli's
# authorizeEscrow does not change an existing authorization: use escrow-authorize.mjs.
#
# Uses the ocean-cli of the ch14 video (~/git/blog/cliox/scripts/ch14) and the dataset +
# algorithm from that video. Nothing new is published. The private key is read from
# 1Password into a variable, never printed or written; the out-dir is checked for it.
set -euo pipefail

OUT="${1:?usage: try-paid-job.zsh <out-dir> [maxJobDuration|--balances-only]}"
ARG2="${2:-300}"
mkdir -p "$OUT"
CH14=~/git/blog/cliox/scripts/ch14
OCEAN=$CH14/node_modules/.bin/ocean-cli
export NODE_URL=https://cliox-node.ldas.jp RPC=https://ethereum-sepolia-rpc.publicnode.com AVOID_LOOP_RUN=true DISABLE_P2P=true
JPYC=0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29
ESCROW=0x98307499910691aaA93A2D753A02ca5d908D3Cf7
BUYER=0x05f174c45840f431d58dA24E7aCE6D107Da1C085

# JPYC balance of an address, in whole tokens (eth_call balanceOf, no key needed)
jpyc_of() {
  local data="0x70a08231000000000000000000000000${1#0x}"
  curl -fsS -m 20 -H 'content-type: application/json' "$RPC" \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"eth_call\",\"params\":[{\"to\":\"$JPYC\",\"data\":\"$data\"},\"latest\"]}" \
    | python3 -c 'import json,sys; print(int(json.load(sys.stdin)["result"],16)/1e18)'
}

print "▶ Finding the paid environment on the node"
read -r env node <<<"$(curl -fsS -m 20 "$NODE_URL/api/services/computeEnvironments" | python3 -c 'import json,sys; e=next(e for e in json.load(sys.stdin) if "paid in JPYC" in (e.get("description") or "")); print(e["id"], e["consumerAddress"])')"
print "  env:  $env"; print "  node: $node"
print -r -- "$env" > "$OUT/env.id"

balances() {
  print "▶ JPYC balances ($1)"
  print "  buyer  $BUYER  $(jpyc_of $BUYER)"
  print "  node   $node  $(jpyc_of $node)"
  print "  escrow $ESCROW  $(jpyc_of $ESCROW)"
}

if [[ $ARG2 == --balances-only ]]; then balances "now" | tee -a "$OUT/balances.txt"; exit 0; fi
MAXDUR=$ARG2
balances "before" | tee "$OUT/balances.txt"

PRIVATE_KEY="$(op item get 'Clio-X Sepolia tanaka buyer' --vault Personal --fields private_key --reveal)"; export PRIVATE_KEY
[[ ${#PRIVATE_KEY} -ge 64 ]] || { print "✗ key not read"; exit 1; }
trap 'unset PRIVATE_KEY' EXIT
ds=$(<$CH14/run/dataset.did); al=$(<$CH14/run/algo.did)

if [[ -z ${SKIP_DEPOSIT:-} ]]; then   # SKIP_DEPOSIT=1: the escrow already holds enough JPYC
print "▶ 1. Deposit 10 JPYC into the escrow"
"$OCEAN" depositEscrow "$JPYC" 10 2>&1 | tee "$OUT/01-deposit.txt"
fi
# The node asks for a lock of maxJobDuration + 3600 s (initialize: minLockSeconds 3900 for 300 s);
# an authorization with a shorter maxLockSeconds is refused ("maxLockSeconds too low").
print "▶ 2. Authorize the node to lock up to 10 JPYC, for up to 7200 s, at most 5 times"
"$OCEAN" authorizeEscrow "$JPYC" "$node" 10 7200 5 2>&1 | tee "$OUT/02-authorize.txt"
"$OCEAN" getUserFundsEscrow "$JPYC" 2>&1 | tee "$OUT/03-funds.txt"
"$OCEAN" getAuthorizationsEscrow "$JPYC" "$node" 2>&1 | tee -a "$OUT/03-funds.txt"

print "▶ 3. Start a paid job (maxJobDuration $MAXDUR s; dataset $ds, algorithm $al)"
"$OCEAN" startCompute "$ds" "$al" "$env" "$MAXDUR" "$JPYC" '[{"id":"cpu","amount":1},{"id":"ram","amount":1},{"id":"disk","amount":1}]' --accept true 2>&1 | tee "$OUT/04-start.txt"
job=$(grep -o 'JobID: [^ ]*' "$OUT/04-start.txt" | head -1 | cut -d' ' -f2)
[[ -n $job ]] || { print "✗ no job id"; exit 1; }
print -r -- "$job" > "$OUT/job.id"

print "▶ 4. Waiting for the job (up to 15 min)"
i=0
while (( i++ < 60 )); do
  "$OCEAN" getJobStatus "$ds" "$job" > "$OUT/05-status.txt" 2>&1 || true
  grep -q 'Job finished\|"status": *70\|status: 70' "$OUT/05-status.txt" && break
  grep -q '"status": *7[1-9]\|status: 7[1-9]' "$OUT/05-status.txt" && break
  sleep 15
done
grep -o "environment: [^,]*\|status: [0-9]*\|statusText: '[^']*'\|algoStartTimestamp: '[^']*'\|algoStopTimestamp: '[^']*'\|lockTx: '[^']*'\|claimTx: '[^']*'\|cost: [^,]*" "$OUT/05-status.txt" | sed 's/\x1b\[[0-9;]*m//g' | sort -u

if grep -rqiF -- "${PRIVATE_KEY#0x}" "$OUT"; then print "✗ SECRET FOUND in $OUT"; exit 1; fi
unset PRIVATE_KEY
balances "right after the job" | tee -a "$OUT/balances.txt"
print "✓ done: $OUT  (JPYC reaches the node after its claim, about 5 min later: rerun with --balances-only)"
