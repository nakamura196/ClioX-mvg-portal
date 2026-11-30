## TODO — feat/green-real (green choice on real jobs)

Design and decisions: `docs/notes/green-choice-in-production.md`.

Done (2026-11-27): mdx per-vCPU power estimate in
`src/experiment/footprint/lib/computeFootprint.ts` (`options.cpuCount`), test added
(footprint tests 21/21, carbon-choice unchanged).

Next, in order:

1. `src/experiment/green-real/lib/jobImpact.ts` (+ test): read run time / CPUs /
   environment from a real job, estimate it on every real environment of the
   portal's nodes (`chains.config.js` isCustom + providerUri →
   `/api/services/computeEnvironments`), build the job receipt and the
   `CarbonChoiceRecord.record` arguments (reuse `carbon-choice/lib/carbonChoice.ts`).
2. `src/experiment/green-real/JobImpact.tsx`: block in
   `src/components/Profile/History/ComputeJobs/Details.tsx` (one import + one call,
   `// [prototype]`), en/ja; download receipt; "Keep a record" with the wallet.
3. `ImpactSummary.tsx`: running total above the job list
   (`ComputeJobs/index.tsx`).
4. `npm run check:layout`, `npm run lint`, jest; check on `next dev` with a real
   job of the consumer wallet (0x05f1…1085) before any deploy. Show the owner the
   local URL first; no push or deploy without OK.
5. Docs site page (en/ja) per the fork's CLAUDE.md.
6. Second place to run: decided 2026-11-27 (owner) — for now a **second compute
   environment in the same Ocean Node on mdx-clio**, with provisional values,
   labelled as such. Oracle (account nakamura196, home region unknown) or a new
   mdx VM later. mdx-clio disk was 97 % full on 2026-11-27: graph-node block cache
   `chain1.blocks` 40 GB. Cleaned 2026-11-27 with the owner's OK (97 % → 52 %, 48 GB
   free) and a weekly cleanup installed (Mon 03:00 JST, `deploy/ocean-node/scripts/
install-cleanup.zsh`, log /opt/cliox-node/cleanup.log). Still to do: a
   known-problems page on docs/site (en/ja); check the log after the first Monday.
   6a. Done 2026-11-27: the node now lists two environments. Second one:
   "Provisional place B …" (id suffix 0xfa68f4b7…), 2 CPU / 2 GB, free jobs 1 at a
   time, same allowed wallets. First one's id unchanged (0x8505cbd8…). Portal
   registry: `provisional-place-b` (30 g/kWh, provisional, labelled) +
   test. Applied by copying only docker-compose.yml (backup on the VM as
   docker-compose.yml.bak-20261127-\*) and `docker compose up -d ocean-node`;
   deploy.zsh was NOT used, because its rsync --delete would remove the .env
   backups and the VM's chatbot/server.py and .env.example are older than this
   branch. Not committed yet (docker-compose.yml, computeFootprint.ts + test).
   Done 2026-11-27: real free job on place B with the consumer wallet (CLI,
   `deploy/ocean-node/scripts/try-place-b-job.zsh`): job
   0xff1004b6…-cddbb725…, finished (70), 1 CPU, 97.627 s. The portal's code
   resolves it to `provisional-place-b` (0.0058 g; the same job on mdx 0.0827 g).
   Still to do: docs/site pages (en/ja) on the two environments — users now have
   to pick one on the compute form (it pre-selects only when there is one), and
   the ch10–ch12 videos show one; check the form on cliox.ldas.jp in Chrome.
   6d. Checked on cliox.ldas.jp 2026-11-27 (Chrome, ch14 dataset page): the compute
   form lists both environments, neither pre-selected. Footprint block (hover the
   (i)): mdx shows Kashiwa / 429 g but "cannot be established" (production lacks the
   per-vCPU power); place B shows "not declared". Both registry changes exist only
   in this worktree (uncommitted). Even after deploy, the form passes no cpuCount
   (`ComputeEnvDetails.tsx` → `<ComputeFootprint computeEnv durationSeconds>`), so
   the per-vCPU estimate will not apply there: pass the env's cpu max (or the
   chosen amount). Then check on `next dev`, show the owner, merge to
   deploy/hosting and deploy only with OK.
   6e. 2026-11-27 local (not committed): the selector now passes cpuCount (cpu
   min) and shows a "dummy data" line for place B; a real-environment table
   ("Compare where to run") sits under the info card when the node lists ≥2
   environments (CompareTable.tsx → RealCompareTable; ?demo=1 still shows the
   4 sample providers). Table row ↔ order box selection stay in sync. Values (1
   vCPU × 15 min): mdx 0.762 g, place B 0.0533 g. Owner is comparing the two
   tables. Local run: `NODE_OPTIONS=--no-experimental-webstorage
   NEXT_PUBLIC_METADATACACHE_URI=https://cliox-node.ldas.jp npx next dev -p 3017`
   (after `npm run pregenerate`; Node 25 breaks SSR without the first flag).
   Rewards: not built yet (item 7).
   6f. Owner 2026-11-27: the real table shows fewer items than the paper's Fig. 1
   (CAS sustainability paper, rev2/overleaf main.tex l.141: location,
   jurisdiction, Indigenous-data suitability, certifications, cost, electricity,
   water, carbon, quality labels, "View the calculation"). Proposed: keep A and B
   as dummy entries in a data file of the same shape as
   content/experiment/trials.json (TrialOption), matched to the node's
   environments by description, and reuse TransactionFootprint + the
   calculation view, so the real table equals the demo/paper. Awaiting the
   owner's OK on the dummy values. Dummy badge fixed; English location/source
   text fixed (both local only).
   2026-11-27 done locally (not committed): A and B live in
   content/experiment/real-envs.json (TrialOption shape + match + dummy list;
   loader src/experiment/footprint/lib/realEnvs.ts, test realEnvs.test.ts).
   The real table now has the demo's columns (location, cost, electricity,
   water, carbon) and the demo's detail block (jurisdiction, Indigenous data,
   certifications, PUE, WUE, labels with "dummy"), and "View the calculation"
   opens /experiment/two-condition?view=receipt&sample=real-b&sec=900&cpu=1.
   Checked in Chrome (1 vCPU, 15 min: A 0.00231 kWh / 0.991 g, B 0.00196 kWh /
   0.0587 g). Left: the receipt page still shows the demo's fixed 1-hour times
   and "shared GPU" wording; the right order box still uses the older block;
   the old Grid/Basis columns are gone (labels are in the detail block).
   6c. Impact values in the node's API: decided 2026-11-27 to keep the portal
   registry for now (the node drops unknown config keys; see the note). Revisit
   when the real second node exists: upstream issue or a patch on both nodes.
   6b. Oracle (third place, owner 2026-11-27): home region ap-osaka-1. Creating
   `cliox-node-osaka` in the console (Ubuntu 24.04, A1.Flex 2 OCPU / 12 GB, vcn01
   public subnet, SSH key ~/.ssh/oracle/id_ed25519 — owner copies the .pub to the
   clipboard). Check the console's "resource limit is critical" warning before
   creating. 2026-11-27: Create failed — "Out of capacity for shape VM.Standard.A1.Flex
   in AD-1" (Osaka has one AD). Existing: orardf-server-instance (E2.1.Micro, stopped,
   2021). Next: retry later, or automate retries with the OCI CLI (needs an API key
   in 1Password). Meanwhile build the two environments on mdx-clio.
7. Reward contract + claim. Owner OK 2026-11-27 (start: PLAY from a sponsor pool,
   rule changeable). Done locally, not committed:
   - contracts/carbon-choice/src/GreenReward.sol (+ test, 6 pass): one claim per
     jobIdHash, pays the job owner (highestUg − chosenUg) × unitsPerMg / 1000,
     capped; rate/cap/token/checker settable by the owner.
   - worker/greenReward.ts (+ greenReward.test.mjs, 4 pass): reads the job from
     the node (owner, env, algo start/stop, vCPU), estimates every real env with
     content/experiment/real-envs.json, signs (EIP-191). The node ignores an
     unknown jobId and returns a list, so the checker matches jobId exactly.
   - contracts/carbon-choice/try-reward-local.zsh <jobId>: anvil end-to-end with
     the real place-B job: 101.169 PLAY to 田中, second claim refused. ✓
     2026-11-27 done: checker key created (1Password "Clio-X Sepolia green reward
     checker", 0x5A3f…a3Eb, no funds); GreenReward on Sepolia
     0x428745BC1aa9B5465A211742f5Dde111340CD3A0 (owner = trial wallet = operator,
     PLAY, 1 PLAY/mg, cap 500), pool 1,000 PLAY (contracts/carbon-choice/
     deploy-green-reward.zsh). Pitfall: forge's local simulation underestimates
     creation gas on Sepolia (chain estimate 5.38M vs simulated ~0.8M); two
     attempts ran out of gas (0x6827…, 0x0b76…, no PLAY moved). Use
     --skip-simulation so the RPC estimates. Owner decided: trial wallet = operator
     (written in ~/git/web3/CLAUDE.md); checker = separate signing-only key.
     Next: (b) POST /api/green-reward/quote in worker/index.ts (secret
     GREEN_REWARD_CHECKER_KEY, var GREEN_REWARD_CONTRACT); (c) "Receive the reward"
     button in the job details; (d) 田中's wallet end to end on Sepolia (local
     portal first, no deploy without OK). Also: receipt page leftovers (6f).
     2026-11-27 (b)(c)(d) done locally, not committed:
   - (b) worker/index.ts POST /api/green-reward/quote → handleQuoteBody in
     worker/greenReward.ts (node URL and contract fixed in code/vars, never from
     the request). Dev twin: src/pages/api/green-reward/quote.ts (reads
     process['env']: this build turns `process.env.NAME` into undefined in API
     routes). Start locally with `zsh scripts/dev-green-reward.zsh` (reads the
     checker key from 1Password into the dev server's env only).
   - (c) src/experiment/green-reward/ClaimBox.tsx in the compute job details
     (finished jobs): asks for the quote, reads amount + "claimed" from the
     contract, sends claim() from the connected wallet. en/ja inline.
   - (d) 田中 end to end on Sepolia through the local portal (headless browser
     with ~/git/blog/cliox/scripts/lib/wallet.mjs, script
     ~/git/blog/cliox/scripts/probe/green-reward-claim.mjs): place-B job
     cddbb725…, mdx 107.53 mg / B 6.36 mg → 101.169 PLAY to 0x05f1…C085,
     tx 0x9191bb5f3fdd6de363294ccef9b85c420791d5bf992eb194f52414dd7d921639.
     Pool now 898.831 PLAY. Reopening the job shows "already received".
     Before production: set the secret on the Worker
     (`op item get 'Clio-X Sepolia green reward checker' --vault Personal --fields
private_key --reveal | tr -d '\n' | npx wrangler secret put
GREEN_REWARD_CHECKER_KEY`), merge into deploy/hosting, deploy only with OK.
     Docs (en/ja): how the reward works, with the tx above (item 8 too).
     Small: the job details show "(名称不明)(DID なし)" for this job (existing).
     2026-11-27 profile line (owner OK): src/experiment/green-reward/ProfileRewards.tsx
     under the profile stats — total PLAY received (Claimed events for the address,
     from the deploy block 12225716) and PLAY balance, link to Blockscout. Checked
     on 田中's profile: "受け取った合計 101.169 PLAY（1 件） 財布の PLAY 残高 101.169".
     Note: getLogs from the deploy block to latest; if the RPC caps the range later,
     page the query.
     2026-11-27 job for the video (田中, place B, NOT claimed — keep it for the
     recording): 0xff1004b6…-f36940052fc8d04addb418a1a91bd58e11f6ac6d8f2a7263d8654ae7d6205761,
     finished 70, exitCode 0, 99.2 s. Claim it on the redeployed contract.
     2026-11-27 REDEPLOYED (hardened): GreenReward 0x5e80A701fc5Cb3Bd1c3aC77fD510D0B2B202fD40
     (block 12225869). Zero checker/token/owner rejected, zero signer rejected,
     received/receivedCount per address, importClaimed (the first claim carried
     over: received(0x05f1…C085) = 101.169). Pool moved: 898.831 PLAY in the new
     contract, old 0x4287…D3A0 emptied. txs: create 0xbb84acbd…, import 0x0fa43302…,
     withdraw 0x79bb9573…, transfer 0x52656797…. forge 53 pass; TS + forge share the
     fixed digest vector 0xd0cb6d5f…788c. Portal points at the new address
     (worker/greenReward.ts GREEN_REWARD_DEFAULTS, used by ProfileRewards, which now
     reads received/receivedCount: no getLogs). Checked locally: profile line OK,
     quote for the video job f3694005… = mdx 109.31 mg / B 6.47 mg (not claimed).
     2026-11-27 RELEASED (owner OK): deploy/hosting 663b70c3 (fast-forward from
     feat/green-real), Worker cliox-portal Version 0107da09, secret
     GREEN_REWARD_CHECKER_KEY set. Live check: POST cliox.ldas.jp/api/green-reward/quote
     for the video job f3694005... gives mdx 109305 / B 6468 ug; eth_call of claim() on
     0x5e80...fD40 with that signature returns 102837000 (102.837 PLAY, not sent).
     Docs: docs/site 4b5a0066 (new address + sidebar entry), cliox-docs Version
     49e6f130, built from a clean copy so the other session's asset-status draft is
     not live. Pushed to the fork (remote `fork`; `origin` is ciferresearch, 403).
     The production build first failed on two lint errors in ClaimBox (fixed in
     663b70c3): run `npm run build:cf` before calling a branch ready.
     2026-11-27 video ch15 recorded on cliox.ldas.jp as 田中 (headless, wallet.mjs): job
     f3694005... claimed, 102.837 PLAY, tx 0xc2ec1b463e258d46a4bf6407f5ae6fcae58188ced8e0a0fae7cac03ab2373d6a;
     profile now 204.006 PLAY (2). Built with Kokoro: ~/git/blog/cliox/narration-ch15/final-final/
     (178 s). README row + book chapter green-reward (ja/en, weight 15) written. Remaining work
     for the video is in ~/git/blog/cliox/narration/ch15/TODO.md (YouTube needs the owner's OK).
     A new unclaimed job is needed to re-shoot (deploy/ocean-node/scripts/try-place-b-job.zsh).
     2026-11-27 Fable review (no way found to get paid for another's job or twice).
     Fixed locally: stale quote after expiry (ClaimBox builds the tx from the fresh
     quote), contract errors shown in en/ja, pool balance checked before sending,
     decimals read from the token, exitCode must be 0 and not OOM-killed, contract
     address validated (503), longest env match wins, wording ("estimate",
     "same mdx machine, B dummy", "test token, no value"). Open:
   - Contract (needs a redeploy + moving the pool, ask first): reject a zero
     checker in configure and a zero recovered signer; guard setOwner(0).
   - Farming: reward scales with vCPU × wall time (sleep 600 on B, 2 vCPU hits
     the 500 cap); fine while only 4 allow-listed wallets can run jobs. Before
     opening: per-recipient cap/cooldown or a checker allow-list.
   - Quote endpoint: tighter id pattern, reject unless exactly one match, skip
     signing when claimed, rate-limit rule; measure Worker CPU per quote.
   - Profile line: getLogs range grows; add received/count to the contract or
     page the query; contract address is duplicated (ProfileRewards vs Worker var).
   - A fixed digest test vector shared by the TS and forge tests.
   8. Owner asked 2026-11-27: write a list of reward options with pros/cons
      (user reward [now], provider incentive (more jobs routed to green providers,
      rebate/bonus to the provider), usage-fee discount once analyses have a price,
      records only, …) and say which one is chosen now and why. Put it in the docs
      site (project/open-questions or a developers page), en/ja. Also correct the
      wallet PDF (~/git/web3/people/wallets-2026-11-27.\*): the Worker already holds
      always-on secrets that are not wallets (SESSION_SECRET, CHATBOT_API_KEY,
      CHATBOT_SIGNIN_SECRET, RESEND_API_KEY, APPLICATION_SIGNING_KEY = HMAC).
      2026-11-27 done: docs page project/reward-options (en/ja) committed on docs/site
      0a56bff1 (not pushed), linked from green-choice and open-questions. Left: the
      sidebar entry in docs-site/.vitepress/config.mts (another session has
      uncommitted edits there; add after the /project/green-choice entries:
      en 'Reward options' /project/reward-options, ja '報酬の選択肢'
      /ja/project/reward-options). Update the contract address on the page after
      the redeploy. Wallet PDF corrected (③ non-wallet keys, one page).

# Clio-X（Sepolia 試用環境）TODO

依頼を受けた順に並べる。終わったら `[x]` にして、日付と結果を 1 行添える。
結果はドキュメント（docs-site）にも書く。

## この作業場所（deploy/hosting）で対応

- [x] 日本語で検索しても結果が出ない（例: 「きりつぼ」）
  - 2026-09-27 検索語がまったく効いていなかった（英語も全件）。1715d358 で修正、公開サイトで「きりつぼ」2 件を確認。docs 43b5dff1
- [ ] ダウンロードすると file.json（エラーの中身）が落ちてくる
  - 原因: MetaMask のスマートアカウントが中継の契約経由で注文を送り、Ocean Node 4.2.0 が「取引の宛先＝データトークン」と決めつけて失敗する
  - ポータル: 失敗時にエラーを表示する（ファイルとして保存しない）
  - ノード: 注文の記録（OrderStarted）からデータトークンを読むよう直す
  - [x] ドキュメント: 原因と回避策（docs 43b5dff1）
- [ ] ダウンロードしたファイル名が本来の名前でなく file.txt になる
- [ ] メタデータを編集し、「メタデータの更新履歴」に「更新」が出るか確かめる
- [ ] 英語のまま・キー名のままの箇所を洗い出して直す（設定画面など）
  - [x] 2026-09-27 プロフィールの「profile.sales」（件数の読み込み中にキー名が出ていた）
- [ ] 初回の試用で登録した源氏の資産（6668… / 7358…）が一覧に残っている。取り下げる

## 別のセッションで対応

- [ ] 可視化（/usecases/visualizations）とチャットボット（/usecases/chatbot）を Sepolia で動かす。追加の手順をドキュメントにする
- [ ] 検証ページ（/verify）の使い方をドキュメントにする
- [ ] 機能ごとのチュートリアル動画
- [x] 補助を「承認した人」だけに出す（EAS。PR #6 で 2026-10-09 に公開済み）
  - [ ] 他の会員の登録: `zsh contracts/carbon-choice/eas-member.zsh attest-file <一覧>`（一覧はリポジトリの外に置く）
- [ ] 差額を誰が出すか、4 通りを切り替えて比べられる試作（ブランチ proto/green-options）
  - 2026-11-06 型 1・型 2 を追加し、Sepolia に配布（0xd8748Aee…DF25）。記録は docs/prototypes/carbon-choice/README.ja.md
  - 残り: PR を出して公開 → 人が MetaMask で払う確認 → 文書サイト（green-choice）の更新 → Vicki 先生たちと相談

9. Paid compute environment (owner 2026-11-27): a THIRD environment on the same mdx-clio
   node (no new VM), priced in JPYC; mdx and place B stay free (videos ch10–ch12, ch15 stay
   true). Ocean Node 4.2.0 takes paid jobs through the Escrow contract (Sepolia
   0x98307499910691aaA93A2D753A02ca5d908D3Cf7: what the node (contracts 2.9.0) and ocean-cli 2.1.0
   (contracts 2.10.0) use; contracts 3.2.0 lists another one, 0xB219…a4BF — not ours): the consumer
   deposits + authorizes the node, the node claims after the job (paymentClaimInterval 300).
   The portal's ocean.js 3.1.3 has no escrow, so the portal needs its own paid path (like
   freeCompute.ts). Order: (a) env with `fees` in docker-compose.yml, apply like 6a;
   (b) paid job from the CLI with 田中 and check JPYC reaches the node's wallet;
   (c) portal paid path, local check first; (d) video; (e) docs en/ja.
   2026-11-27 (a) written locally, not applied, not committed: third env
   `mdx-kashiwa-paid-cpu` in deploy/ocean-node/docker-compose.yml (description contains
   "mdx-kashiwa"; access = C2D*ALLOWED_ADDRESSES; fees on 11155111: JPYC 0xE7C3…3c29, cpu 1
   JPYC/vCPU/min, ram 0, disk 0 — provisional). Node cost rule (compute_engine_base.js):
   price × amount × ceil(maxJobDuration/60), whole tokens (node converts to wei).
   The VM's compose file differs from this one only by this change (checked by diff).
   The node's wallet 0x8937149121566d44e8f0a321397B1baa114033f6 has 0 ETH: it sends createLock at
   start and claim later, so top it up from the operator (0xedAa…262E, 0.075 ETH) first.
   ocean-cli 2.1.0 (~/git/blog/cliox/scripts/ch14) has depositEscrow / authorizeEscrow /
   startCompute --token, for step (b). 田中 holds 3,355.92 JPYC.
   Waiting for the owner's OK to apply (copy compose + `docker compose up -d ocean-node`) and fund.
   2026-11-28 (a) APPLIED (owner OK): compose copied to the VM (backup
   docker-compose.yml.bak-20261128-000003), `docker compose up -d ocean-node`; node lists 3 envs,
   the paid one ends …22307a092784 with the JPYC fees. Node wallet funded 0.005 ETH from the
   operator (tx 0xbd7ebf9fe6d776e7d8a3ed372ac42c5a4296fb718bc308e34f1da0a6db090f96).
   Still not committed (compose + TODO).
   (b) DONE 2026-11-28 with 田中, script deploy/ocean-node/scripts/try-paid-job.zsh (+ escrow-authorize.mjs):
   deposit 10 JPYC into the Escrow, authorize the node (10 JPYC, 7200 s, 5 locks), one paid job
   (ch14 dataset + OCR algorithm, cpu 1, maxJobDuration 300) → status 70 "Job finished", ran 110 s.
   lockTx 0x23a37fb461d9681f17f164c3d50685de9e6496f3e51d5d185cbdba240105d4d8 (locks 5 JPYC),
   claimTx 0xec4ae8d70b264fe3c4729db858b315779cc6fd08bd0a2042afd9a6c290a7ac8a (claims 2 JPYC:
   1.996 to the node 0x8937…33f6, 0.004 = 0.2 % to 0x0ee8b03dafc868a0899ebe1c12d734d53a957250,
   probably the Escrow's fee address, not confirmed). 田中 escrow balance left: 8 JPYC.
   Measured: the lock is on ceil(maxJobDuration/60) minutes, the claim on the minutes the job
   actually ran (rounded up). Two failures first: "No valid escrow auths found(maxLockSeconds
   too low)" — the node asks maxLockSeconds ≥ maxJobDuration + 3600 (minLockSeconds 3900); and
   ocean-cli 2.1.0 authorizeEscrow leaves an existing authorization untouched, so it was
   overwritten with the Escrow's authorize() directly (tx 0x7617…7746). Output kept only in the
   session scratchpad (not needed again). Script and .mjs are uncommitted.
   (c) IN PROGRESS 2026-11-28, worktree cliox.worktrees/paid-compute (branch feat/paid-compute from
   deploy/hosting 663b70c3, uncommitted): src/@utils/paidCompute.ts (initializeCompute with payment →
   escrow approve/deposit/authorize only when short → order the free dataset + algorithm with the
   node as consumer → startCompute signed "startCompute"); Compute/index.tsx branches on the
   ENVIRONMENT (paid-only env = fees and no free section) before the free path; env list shows
   "1 JPYC/min" from `fees`; order box shows a price line (compute.paidSummary) and the "you also pay
   for the c2d resources" sentence; i18n en/ja; local-patches.txt. tsc, eslint, check:layout pass.
   Seen on local next dev (npm start, port 8000) with a throwaway wallet: list and price OK.
   NOT yet run with a real wallet: the check script ~/git/blog/cliox/scripts/dev/paid-compute-check.mjs
   (RUN=1 CLIOX_BASE=http://localhost:8000 node dev/paid-compute-check.mjs <out>) stopped twice on the
   1Password approval timeout. 3rd run (owner approved): stopped because the paid env was never
   selected — upstream bug, the env name's label htmlFor did not match the radio id, so clicking the
   name selected nothing (fixed in ComputeEnvSelection, [local patch]; the script now stops early if
   the order box has no escrow summary). 4th run 2026-11-28 DONE end to end from the portal:
   txs 0x9ac3ad55…55a8 (algorithm order), 0x53fa7f4e…1db2 (dispense), 0xf2c45a44…79f3 (dataset
   order, consumer = node). No new deposit/authorize (existing 8 JPYC and 10/7200/5 were enough).
   Escrow of 田中: available/locked 8/0 -> 3/5 at start -> 6/0 after claim, so 2 JPYC charged
   (2 minutes); node 0x8937…33f6 JPYC 1.996 -> 3.992 (2 - 0.2 % fee).
   Also fixed: the order box still said "You can order this Compute Job for free" above the paid
   summary -> PriceOutput hidden for a paid env (FormComputeDataset, [local patch]). NEXT: show the owner on localhost:8000 before merging into deploy/hosting.
   Fixed 2026-11-28: "Compare where to run" and the details under it showed "USD 0.00" for the
   paid env (fixed costUSD from real-envs.json). Now both show "≤ 5 JPYC" / "free" from one helper,
   paidJobCost() in paidCompute.ts, which the order box also uses.
   Tests added (paid-compute worktree, 26 tests, each checked to FAIL on the old code):
   .jest/**fixtures**/computeEnvsNode42.ts (the node's real env list), src/@utils/paidCompute.test.ts
   (cost, escrow steps incl. the maxLockSeconds pitfall), ComputeEnvSelection/index.test.tsx (label
   selects radio; price), Compute/FormComputeDataset.test.tsx (paid never says "free"; 5 JPYC),
   src/experiment/footprint/CompareTable.test.tsx (table + details agree, no USD 0.00).
   Owner ran it from the browser with 中村's MetaMask (0x6E43), 2026-11-28:
   job 1: deposit 5 JPYC (tx 0xf01f2bb3…0dc1) -> claim 2 (0x51d6f8bb…f56, node +1.996) -> 3 back;
   job 2: deposit only the shortfall 2 (0xefc766b3…a409) -> node createLock 17:03:36Z (0x7340a4d6…6066),
   5 locked. Job 1 took 4 min lock->claim, so check job 2's claim on the node wallet's txs.
   Node wallet ETH 0.005 on 2026-11-28 (it pays gas for createLock and claim): top up before the video.
   Merge prep 2026-11-28: feat/paid-compute = deploy/hosting 663b70c3 + uncommitted changes (fast-forward,
   no conflicts). tsc clean, eslint 0 errors, jest 354 pass / 4 fail (only the pre-existing ButtonBuy).
   "Your Compute Jobs" was empty after paid jobs (fixed 2026-11-28, uncommitted): paid jobs create
   orders, so getComputeJobs took the order path, which matches jobs by inputDID, and Ocean Node 4.2.0
   returns inputDID null -> all dropped. src/@utils/compute.ts now asks our own node directly for an
   asset on it; test src/@utils/computeJobs.test.ts (fails on the old code). Add to (e) known-problems.
   Job 2 finished and claimed 2 JPYC (claimTx 0xd47bf0e4…de31); 中村 escrow now 3 available / 0 locked.
   2026-11-28 committed 7b17d224 on feat/paid-compute, fast-forwarded deploy/hosting, deployed to
   production with the owner's OK (Version 4396ae4d; the live \_app chunk has the escrow text).
   Not pushed to the fork yet. paid-compute worktree had no .husky/* (hook failed): copied from hosting.
   Node wallet topped up 2026-11-28: 0.05 ETH from the operator wallet (tx 0xa519abfa…8528),
   node now 0.055 ETH; operator wallet left with about 0.02 ETH.
   Owner decided 2026-11-28: the video is ch12 (compute-run, 田中), recorded as a paid run
   (paid env, Escrow deposit, charge and refund, then the results). README chapter table updated.
   NEXT: (d) record ch12 with 田中 on cliox.ldas.jp (reuse ~/git/blog/cliox/scripts/dev/paid-compute-check.mjs
   as the base of the recording script; the 4K, Kokoro jf_alpha pipeline as ch09/ch15). Before it,
   check on production that "Your Compute Jobs" lists the paid jobs and the OCR result opens.
   2026-11-28 (d) progress: production checked (中村's 2 paid jobs listed, details open,
   outputs.tar downloads with a signature and holds the OCR of 7 frames). 田中's leftover 6 JPYC
   withdrawn from the escrow so the deposit step shows (tx 0x0f71d4bd…920e,
   ~/git/blog/cliox/scripts/setup/ch12-escrow-reset.mjs). Recording script
   ~/git/blog/cliox/scripts/chapters-narration/ch12-compute-run.mjs (dataset 伊勢物語 be47…,
   not ch10's 37f0… which does not allow OCR yet; CH12_DRY=1 for a dry run). Probe:
   scripts/probe/ch12-probe.mjs. NEXT: check the take (narration/videos, subtitles/ch12.ja.vtt),
   then build like ch15 (narration-ch12/, a build-ch12.zsh copied from build-ch15.zsh), show the
   owner. No upload without OK.
   Take 1 (job e7a81ff9…, claim 0x8b2eed66…62b8) discarded: the NDL image did not load in the
   overlay (now a data URI) and the claim splits 1.996 JPYC to the node wallet + 0.004 JPYC
   (0.2 %) to the OPC collector 0x0Ee8…7250 (Escrow.sol: factoryRouter.getOPCFee). Narration now
   names both rows. Put the OPC fee into (e) docs (operator page: the node receives 99.8 %).
   Take 2 after withdrawing the 3 JPYC left (tx 0x54b6ae7b…1641); take 1 cues in narration/\_ch12-take1/.
   Take 2 done (job 4054738d…) and built: ~/git/blog/cliox/narration-ch12/final-final/tutorial.mp4
   (269 s). Remaining video steps: ~/git/blog/cliox/narration-ch12/TODO.md (owner's viewing, upload only
   with OK). NEXT for item 9: (e) docs en/ja (known-problems + operator page incl. the OPC fee).
   Full jest: 4 failures in ButtonBuy/index.test.tsx, also on deploy/hosting 663b70c3 (pre-existing).
   Also for (e) known-problems: the env label/radio mismatch is an upstream bug.
   Then (d) video, (e) docs en/ja.
   Writing it up (owner asked 2026-11-28): docs site page for operators (en/ja) "Running a paid
   compute environment" (fees field, price rule, Escrow, node wallet gas, access list), with the
   real txs above; a Zenn article after (c), from the pitfalls: escrow address differs by
   contracts version (2.9/2.10 = 0x9830…, 3.2.0 = 0xB219…), node wallet needs ETH for lock and
   claim, lock on maxJobDuration but claim on actual minutes, maxLockSeconds ≥ maxJobDuration +
   3600, ocean-cli cannot change an authorization, 0.2 % fee on the claim, ocean.js 3.1.3 has no
   escrow.

## 2026-11-29 next steps for item 9, ordered by value to Vicki (owner: "in the order Vicki will value most")

ch12 done: YouTube ix2PE98VQ-U (unlisted, ja queue #3), book page live (tech-blog PR #368, https://tech.ldas.jp/ja/books/cliox-guide/compute-run/).

1. [x] (2026-11-29 done: en captions AUieDaYqKW2H… on ix2PE98VQ-U, book en page via tech-blog PR #369 b74e3e67) English subtitles for ch12 (narration-ch12/final-final/tutorial.en.vtt from tutorial.ja.vtt, same cue times), register on YouTube ix2PE98VQ-U,
       then the en book page: replace "English subtitles are in preparation." with the CC sentence (PR from origin/main, like #368).
       Why first: Vicki cannot follow the Japanese narration; with subtitles she can watch paid compute end to end.
2. [ ] (2026-11-29 written + built, NOT committed/deployed: docs-site/src/{,ja/}developers/paid-compute.md, known-problems kp-env-label-radio / kp-paid-jobs-missing (en/ja), sidebar in .vitepress/config.mts; local preview port 4179. Waiting for the owner's look, then commit on docs/site (only these files; asset-status.md + its sidebar lines are another session's) and `npm run deploy`) (e) docs en/ja: operator page "Running a paid compute environment" (escrow, lock 5 → claim per minute, OPC 0.2 % taken by Ocean's
       escrow so the node gets 99.8 %, node wallet gas, real txs of job 4054738d…) + known-problems (env label/radio upstream bug,
       inputDID null dropped paid jobs). English first (Vicki, partners), ja as translation.
3. [ ] (2026-11-29 draft in ~/git/web3/reports/weekly/2026-11-29/, see its TODO.md) Weekly report to Vicki (reports/weekly/<date>/, see memory project-cliox-weekly-report-vicki): paid compute works end to end,
       with the video link (en subtitles) and the docs page. Draft only; the owner sends it.
4. [ ] (owner 2026-11-29: "implementation has the most impact") Implementation candidates after the ch12 English video, recommended order:
       (a) archive share: price the dataset's compute service so the publisher (archive) gets paid per analysis — first check Ocean supports it with paid C2D on Node 4.2.0;
       2026-11-29 checked (code + a past Sepolia tx, no new tx; 田中 busy with the ch12 en recording): - Node 4.2.0 does not look at the dataset's price. initialize/startCompute only check that the
       order tx went straight to the datatoken (receipt.to), has OrderStarted with consumer = the node
       (env.consumerAddress), the right service index, and is younger than service.timeout
       (src/components/core/utils/validateOrders.ts, compute/startCompute.ts l.492-524). How the
       datatoken was obtained (dispenser or bought) does not matter, so a priced dataset passes. - Money: template 2 buyFromFreAndOrder (one tx, sent to the datatoken, so the receipt.to check
       passes) buys 1 DT from the FixedRateExchange, orders, then collectBT sends the exchange's
       balance to the datatoken's paymentCollector (= publisher) in the same tx
       (ERC20TemplateEnterprise.sol l.978-1060, FixedRateExchange.sol \_collectBT). Seen on Sepolia
       2026-09-30: tx 0x8ac83fef…f800 (download), 0.001 WETH to the seller 0xedAa…, 0.000002 kept as fee. - Fees: Ocean community fee on the swap for JPYC = 0.2 % (Router getOPCFee(JPYC) = 2e15, read
       2026-11-29), paid by the buyer on top; publisher gets the full price. Market fees are 0 in app.config.js. - Pitfall: the node does not remember used orders. One purchase serves any number of jobs while
       the order is younger than service.timeout (be47… has 86400 s = 24 h). "Per analysis" therefore
       means "per order within timeout"; strict one-job-per-purchase needs a node patch. Proposal: a
       short timeout on priced compute services (e.g. 3600 s) and say so in the docs. - Portal today: paidCompute.ts orderFreeAssetForCompute refuses priced assets ("not supported
       yet"). order.ts order() already has the fixed branch with computeConsumerAddress.
       Plan (not started, ask the owner first): 1. paidCompute.ts: for accessDetails.type 'fixed' (template 2) approve JPYC to the datatoken and
       call buyFromFreAndOrder with consumer = node, providerFee from initialize; keep refusing
       template 1. Order box: dataset price (to the publisher) + escrow upper bound (to the node),
       total; balance check covers both. Tests on fixtures, fail-first like 7b17d224.
       [code done 2026-11-29, UNCOMMITTED in cliox.worktrees/paid-compute (feat/paid-compute on
       7b17d224): paidCompute.ts orderAssetForCompute (renamed from orderFreeAssetForCompute) buys
       fixed/template 2 with getFixedBuyPrice (price + 0.2 % OPC) → approve JPYC to the datatoken
       only if short → buyFromFreAndOrder (consumer = node, no market fee); template 1 refused.
       Compute/index.tsx initPriceAndFees: on a paid env ask the exchange price only (the node's
       initializeCompute would refuse without payment). Order box: new line compute.paidTotal
       (en/ja) "prices X, escrow up to Y, total Z"; balance check now needs EVERY line covered
       (before, the last line alone decided) and includes the escrow bound (addToTotals).
       Tests: paidCompute 19, order box 5 — all pass; tsc and lint clean. Full jest: 4 failures
       in ButtonBuy/index.test.tsx, same on 7b17d224 without the change (not ours).
       Not yet seen on screen: no priced dataset exists until step 2. Committed locally 1097ea8b
       (not pushed).]
       [step 2 in progress 2026-11-29: book chosen = ささやき竹草子 (NDL pid 2533077, 宝永 2/1705,
       うろこがたや, PDM), frames 3–9 at 1600 px → files/sasayaki-takezoshi-2533077-p3-9.zip
       (5,158,863 bytes) + thumb + datasets.json entry in ~/git/web3/cliox-private-files
       (uncommitted, together with an older uncommitted hoichi entry), file server redeployed
       (Version 008eb5fe), served 200 with the node's service token, same bytes.
       Node list searched (118 assets): no ささやき / 2533077.
       ocean-cli cannot publish this: template 1, OCEAN base token, allowedSwapper = publisher.
       So publish through the portal with ~/git/blog/cliox/scripts/trial/publish-priced.mjs
       (new, uncommitted; DRY=1 checked: compute, API headers, 1 hour, PRICED 10 JPYC).
       First real run stopped after tx 0xc11dfd29… (NFT + datatoken created, no metadata → not in
       the catalogue, nothing to hide): the wait matched the Etherscan link. Fixed, second run.
       Second run (tx 0x6fe81099…) also stopped after the 2 encrypt signatures, setMetadata never
       asked, cause not seen (no screenshot then); also no metadata, nothing to hide. Script now logs
       page console errors and screenshots on failure. Third run OK (2026-11-29 16:3x UTC):
       tx 0x80254a06… + setMetadata 0x4b9c6d08…
       → did:op:1ceac23031de6ff980f7f052bc2dc5f4bb4c601a360e312812dfd455f0909600
       Checked: state 0, owner 0x6E43, compute service timeout 3600, datatoken 0xcB43…e3eb template 2,
       paymentCollector 0x6E43, FRE exchange 0x5a6adadd… JPYC rate 10, buy 1 DT = 10.02 JPYC
       (0.02 OPC), allowedSwapper = the datatoken (template 2: buy only via buyFromFreAndOrder),
       node fileInfo valid 5158863 application/zip, OCR-Lite did:op:041e… allowed (ocean-cli allowAlgo).
       Stray NFTs without metadata (not listed): from tx 0xc11dfd29…, 0x6fe81099….
       Uncommitted: ~/git/blog/cliox/scripts/trial/publish-priced.mjs; cliox-private-files datasets.json
       + files/ (files not in git).]
       [paid job DONE 2026-11-29 (ch12 en take finished, owner): 田中 from the LOCAL portal
       (localhost:8000, paid-compute 1097ea8b), OCR-Lite, paid JPYC env, via
       ~/git/blog/cliox/scripts/dev/paid-compute-check.mjs (DS=<did> RUN=1; DS env added, uncommitted).
       Txs 0x8187b074…, 0x18f85a8b…, 0x59dc556f… (JPYC approve to the datatoken), 0xb9980c59…
       (buyFromFreAndOrder to 0xcB43…). Job 6c3279d3…7568: algorithm 89 s, status 70, cost 2,
       lockTx 0x82ddc0e2…, claimTx 0x771094d6…. JPYC (block 12237994 → 12238032):
       中村 998,532.98 → 998,542.98 (+10.00 ✓), node 17.964 → 19.96 (+1.996 = 2 min × 99.8 % ✓),
       田中 3,338.92 → 3,326.90 (−12.02 = 10.02 dataset + 2.00 into escrow).
       Result opened in the portal (new dev/compute-result-check.mjs, uncommitted): 7/7 images, 132 lines,
       3,867 chars. PASS on all four.
       Seen on the way (for the docs): (1) after the purchase the order box says "already bought, no
       payment again" — the order is reused for 1 hour (service timeout), so more jobs within the hour do
       not pay the publisher again (Ocean's design; node does not track used orders). (2) ocean-cli 9.2.1
       downloadJobResults on this job → node 500, no reason in the log; the portal download works.]
       [step 3: owner checked on localhost 2026-11-29 ("確認できた"). Docs written en/ja, local only:
       docs-site/src/{,ja/}developers/paid-compute.md section "A priced dataset" (build OK, uncommitted;
       the docs-site worktree also has other uncommitted work).]
       [2026-11-29 found while the owner looked (Chrome's MetaMask = 田中): 9 h after 田中's purchase the
       order box still said "already bought, no payment again" and left the 10.02 out of the total, while
       starting would (rightly) buy again — the node gives no validOrder. Cause: accessDetailsAndPricing.ts
       set validOrderTx from ANY past order (isOwned checked the timeout, validOrderTx did not). Fixed:
       validOrderTx only while isOwned [local patch] + accessDetailsAndPricing.test.ts (3); 27 tests pass,
       tsc clean, seen on screen (total line "up to 15.02 JPYC" back). Committed f942202b.]
       RELEASED 2026-11-29 (owner OK): deploy/hosting fast-forwarded to f942202b (1097ea8b + fix),
       portal Version 850c7539; live check as 田中 (read-only) shows "Dataset and algorithm prices:
       10.02 JPYC … up to 15.02 JPYC in total". Built from a clean detached checkout, because
       cliox.worktrees/hosting has another session's uncommitted work (job-details i18n, next dev on 8010) — left untouched and not deployed. Docs docs/site a30eb1ff (paid-compute "live",
       known-problems entry en/ja), docs Version 4ed7365d. NOT pushed (deploy/hosting 3 ahead of fork,
       docs/site 1 ahead). Still uncommitted (commit only when asked): ~/git/blog/cliox/scripts
       trial/publish-priced.mjs, dev/paid-compute-check.mjs, dev/compute-result-check.mjs.
       Open: ocean-cli downloadJobResults → node 500.
       [2026-11-29 owner: a feature is not finished without (d) demo video ja/en and (e) a book chapter.
       Video + book = ch16 `priced-dataset`, in progress: ~/git/blog/cliox/narration-ch16/TODO.md.] 2. Sepolia trial (owner OK 2026-11-29; data must not duplicate an existing asset — search the node's
       list first, hide any duplicate with set-state.mjs STATE=5): 中村 publishes ONE new priced dataset (JPYC, compute service, timeout 3600, OCR
       allowed; not be47…, which must stay free for ch10–ch12). Then 田中 (after the ch12 en take)
       runs one paid job from the local portal. Pass = 中村 JPYC + price, node + 99.8 % of minutes,
       job 70, result opens. 3. Owner checks on localhost, then deploy/hosting only with OK; docs en/ja (paid-compute.md section).
       Decided by Claude 2026-11-29 (owner: "お任せします"): - Trial dataset: a NEW NDL classical book (public domain), 7 frames at 1600 px in one ZIP on
       cliox-files.ldas.jp, same shape as ch14 (~/git/blog/cliox/scripts/ch14/metadata/ch14-dataset.json,
       Access service-token headers, compute only, OCR-Lite allowed). NOT 伊勢物語 2533076 (be47…, free,
       videos) and NOT 歳旦発句牒 2534020 (its assets 37f0…/cfe9… are not in the node's list; a priced copy
       would duplicate them). Search the node's list for the chosen title before publishing. - Price 10 JPYC (fixed, template 2), compute service timeout 3600 s. Publisher 中村 0x6E43. - Order of work: portal change first (step 1, local, tests), then publish, then 田中's job after the
       ch12 en take is finished (ask the owner whether it is done before sending any 田中 tx). - Rule against duplicates also written to ~/git/web3/CLAUDE.md and ~/git/blog/cliox/CLAUDE.md
       (new file, uncommitted).
       (b) escrow balance + withdraw on the profile (today leftover JPYC can only be withdrawn by script, scripts/setup/ch12-escrow-reset.mjs);
       (c) greener place cheaper: a paid env at place B priced below mdx (the "lower fee" option from the 11-27 report).
       Owner OK 2026-11-30 (recommended values): 0.5 JPYC per vCPU per minute (half of mdx), PLAY reward stays for B.
       Step 1 DONE 2026-11-30: 4th env "Provisional place B ... / paid in JPYC" on the node
       (id suffix 0xa3cd09d8…54ef53, cpu 0.5). Node source checked: cost is rounded to the token's
       decimals before wei (utils/escrow.js getPaymentAmountInWei), so 0.5 is fine. Applied by copying
       only docker-compose.yml (VM backup docker-compose.yml.bak-20261130-004146, no jobs running);
       first three env ids unchanged. docker-compose.yml still uncommitted here (with the 3rd env).
       Step 2 [x] 2026-11-30 local portal (worktree cliox.worktrees/paid-place-b, branch feat/paid-place-b
       from deploy/hosting 86239cee, next dev on :3017): selector and "Compare where to run" list all 4 envs;
       paid B "≤ 2.5 JPYC" vs paid mdx "≤ 5 JPYC". Found + fixed: cost column used 5 min (paidJobDuration,
       what the portal orders and locks) but electricity/water/carbon used env.maxJobDuration 15 min.
       New src/experiment/footprint/lib/jobSeconds.ts estimateSeconds() (+ test, fail-first), used in
       CompareTable.tsx and footprint/index.tsx (order box block); footnote en/ja says paid = 5 min.
       Now paid mdx 0.330 g, paid B 0.0196 g (bold). 55 footprint tests pass, tsc/lint/check:layout ok.
       UNCOMMITTED (commit only when asked).
       Step 3 [ ] first try 2026-11-30 FAILED before the job: script
       ~/git/blog/cliox/scripts/dev/paid-compute-check.mjs (new ENV_MATCH option, uncommitted), ch14 free dataset.
       Algorithm order tx 0xc4317b6e… ok, dataset dispense tx 0x932f62c5… ok (block 12242207, 田中 now holds
       1 SPAFUG-26 = 0x732b…522b), then startOrder estimateGas reverted "Not enough datatokens to start Order":
       the public RPC answered from a block before the dispense (race; not place-B related). No JPYC moved
       (node 23.952, 田中 3,302.86 before). Next: retry once with the same command
       (CLIOX_BASE=http://localhost:3017 RUN=1 ENV_MATCH='Provisional place B' node dev/paid-compute-check.mjs <out>);
       then fix the race in src/@utils/paidCompute.ts (template-1 free branch after dispense: wait until
       balanceOf(account) >= 1 before startOrder), test fail-first, and add to docs known-problems.
       Step 3 second try 2026-11-30 08:06 UTC: job STARTED and FINISHED. Job 474de07bb6b07691da89ccb652c564f8e1db43338894caba9dd04fdb854ecd5e
       (statuses 20→30→40→60, ran ~1 min 50 s). Escrow lock 0x76c93b47…, claim 0x27899464… :
       node JPYC 23.952 → 24.95 (+0.998 = 2 min × 0.5 × 99.8 %) ✓. Txs: 0x098a0891…, 0x556aa8f5…, 0x3809160e….
       Result opens ✓ (dev/compute-result-check.mjs, run by the owner with `!` because 1Password approval timed out
       in the background twice): outputs.tar 210.5 KB, 7/7 images, 185 lines, 5,616 characters. The "Job finished"
       dialog shows the Green reward box with "Check the reward for this job".
       PLAY quote ✓ (owner's Chrome, local dev restarted with `zsh scripts/dev-green-reward.zsh` — the plain
       `next dev` has no checker key and answers "checker not configured"): mdx 114.18 mg vs place B 6.76 mg
       ("ran here"), difference 107.42 mg → 107.42 PLAY to 0x05f1…C085, run time 103.7 s. "Receive the reward"
       NOT pressed (it sends a tx; owner's choice).
       Step 3 DONE 2026-11-30. Noticed: the dialog says created/finished "about 7 hours ago"
       for a job that ran minutes before (timezone of the node's timestamps? not checked yet).
       Race fix DONE 2026-11-30 (uncommitted): feat/paid-place-b src/@utils/paidCompute.ts waitForBalance +
       balanceOf after the template-1 dispense; 3 tests written fail-first in paidCompute.test.ts (22/22 pass,
       tsc 0, eslint 0 errors). Docs en/ja known-problems #kp-dispense-race on docs/site (uncommitted, build ok).
       Step 4 DONE 2026-11-30: owner OK on localhost:3017. feat/paid-place-b commits fe558b04 (race fix) +
       70d81db2 (footprint over 5 min) fast-forwarded into deploy/hosting, 77 tests pass, deployed
       (Version 5ffd0f2e, live chunk checked). Docs on docs/site a5913235 (known-problems) + a202475c
       (paid-compute #place-b, reward-options #option-c-now, green-choice pointer), en/ja, build ok.
       NOT yet: docs site deploy (`npm run deploy` in docs-site/ on docs/site, ask the owner); push of
       deploy/hosting and docs/site to the fork (only when asked); green-real docker-compose.yml (4th env)
       and ~/git/blog/cliox/scripts/dev/paid-compute-check.mjs (ENV_MATCH) still uncommitted.
       Step 5 [ ] video ja/en + book chapter (feature is not finished without them).
       Plan (2026-11-30, owner chose: new ch17; receive the PLAY on camera and show the claim tx on Blockscout): - New chapter ch17, book page `green-cheaper` (weight 17), title ja「排出の少ない場所のほうが安い ― 場所 B の
       有料の環境で分析する」. Add the row to ~/git/blog/cliox/README.md 章構成 together with the book weight. - Recording `scripts/chapters-narration/ch17-green-cheaper.mjs` copied from ch12-compute-run.mjs (田中 0x05f1,
       production cliox.ldas.jp, same dataset/algorithm as ch12). Scenes: compare table (mdx vs B: ≤5 vs ≤2.5 JPYC,
       carbon 0.330 vs 0.0196 g) → select B → order box ≤2.5 JPYC held in escrow → start, wallet approves → job
       finishes, results → Blockscout lock tx and claim tx → profile job details: PLAY reward quote → press receive (owner OK
       2026-11-30) → Blockscout claim tx. Dry run first (CH17_DRY=1), owner watches before anything is uploaded. - Build `scripts/build-ch17.zsh` from build-ch16.zsh (Kokoro jf_alpha); English version with English UI
       (ch17-green-cheaper-en.mjs, af_heart) like ch15/ch16. Research stage: unlisted, no public queue (as ch15). - Book ja/en green-cheaper.md with the video IDs after upload; link docs paid-compute#place-b and
       reward-options#option-c-now. - [x] 2026-11-30 script written (uncommitted): ~/git/blog/cliox/scripts/chapters-narration/ch17-green-cheaper.mjs
       (from ch12 + the reward part of ch15; asserts compare table ≤5 vs ≤2.5 JPYC and the summary "2.5"; reads the
       reward quote (mg, PLAY) from the box instead of hard-coding). Dry run OK (CH17_DRY=1 REC_HEADLESS=1, 140.7 s,
       12 cues, frames checked: marks on mdx/B paid envs, both table rows, OCR). Production read: carbon 0.330 vs
       0.0196 g, summary "1 分 0.5 JPYC、最長 5 分。開始時に最大 2.5 JPYC". Dry video:
       ~/git/blog/cliox/narration/videos/page@79695eedaacc39574e89df7196aee9bb.webm (+ subtitles/ch17-dry.ja.vtt). - [x] 2026-11-30 owner OK'd the dry video. Real take done (take 2; take 1 crashed at the profile job
       lookup: the profile list is NEWEST first and paged, the script jumped to the last page. Fixed with
       openJobDetails(..., { newestFirst: true }). Take 1's cues were lost because the recorder only writes
       them in finalize(), so the whole take was re-shot). Run headless (REC_HEADLESS=1): the headed
       chromium-1223 is not installed. Take 2: job daf031bb99c3…6ef5 on place B (env …29f72d54ef53), 107 s,
       cost 1 JPYC (node 0.998 + Ocean 0.002), 1.5 JPYC back to escrow, reward 110.875 PLAY
       (mdx 117.85 mg vs B 6.97 mg, claim tx 0xe0052eff…92f5). 33 cues, 872.7 s raw,
       webm narration/videos/page@c88ad0c865e39439ccf97cc226d50fa5.webm, meta copied to narration-ch17/subtitles/.
       Take 1's job bf489d29… is left with its reward unclaimed (109.016 PLAY). Take 1's webm
       page@ef88c00dcdfa65867fb780d84b9cdb7c.webm is unusable (no cues) and can be deleted.
       Known blemish: a third-party ad banner on the Blockscout lockTx page (cue 20). - [x] 2026-11-30 built: scripts/build-ch17.zsh + narration-ch17/narration.config.json (title, description,
       thumbnail text). Output narration-ch17/final-final/ (tutorial.mp4 306.8 s, with-subs, burned-subs,
       muted-subs, listen.ja.txt). Whisper read-back matches the script. All uncommitted in ~/git/blog/cliox. - [x] Owner OK (2026-11-30) → YouTube unlisted gsA5NDSdnGw (ja captions + thumbnail; scratch root with a
       `narration` → `narration-ch17` symlink). Not in the public queue (research stage, like ch15). - [x] README 章構成 row for ch17 (~/git/blog/cliox/README.md, uncommitted); book page green-cheaper.md (weight 17) ja/en
       in zenn.worktrees/cliox-guide (uncommitted, images green-cheaper-01..05.png from the final video). The en page
       uses the ja video for now; swap the YouTube id when the English version is up. - [ ] English version ch17-green-cheaper-en.mjs (English UI, af_heart) + build-ch17-en.zsh. - [x] 2026-11-30 scripts written (~/git/blog/cliox/scripts/chapters-narration/ch17-green-cheaper-en.mjs,
       scripts/build-ch17-en.zsh, uncommitted). Dry run OK (CH17_DRY=1 REC_HEADLESS=1, 153 s, 12 cues;
       frames checked by eye; compare rows read mdx ≤5 JPYC/0.330, B ≤2.5 JPYC/0.0196). Output: narration-ch17-en/. - [x] 2026-11-30 escrow reset (withdraw 1.5 JPYC, tx 0x46f0…4261). Real take 3 OK (takes 1–2 stopped at
       the 1Password prompt timing out, no tx): job c2c9fe8b…, 105 s, cost 1 JPYC (0.998 + 0.002), 1.5 back;
       reward mdx 115.85 mg / B 6.86 mg → 108.991 PLAY (tx 0x3e91…d198). - [x] 2026-11-30 Blockscout banner ad ("$10,000 RACE") on the lock tx Details tab, 578.1–590.7 s raw: covered
       with a white box → narration-ch17-en/videos/take3-masked.mp4; meta webmPath points to it (original webm kept). - [x] 2026-11-30 narration.config.json (youtube.en) written; built with build-ch17-en.zsh → final-final-en/
       (270.9 s, 4 versions). Fixed on the way: ~/git/blog/common/narration/synth-narration.mjs lacked the
       overlap merge that assemble.mjs got today, so voice/subs drifted ~60 s late vs the picture (now 0 ms;
       uncommitted in ~/git/blog). "Place B's" read as "B2C's" → reworded "the paid environment at place B"
       (meta + .mjs). Frames per subtitle checked by eye. - [x] 2026-11-30 en book page (zenn.worktrees/cliox-guide/content/en/books/cliox-guide/green-cheaper.md, uncommitted)
       switched to this take: 105 s, 115.85/6.86/108.99 mg, 108.991 PLAY, the 3 tx links, own screenshots
       web/public/images/books/cliox-guide/green-cheaper-en-01..05.png (raw frames 62/90/610/673/740 s), and
       "The narration and the screens are in English." The YouTube id is still the ja one (gsA5NDSdnGw). - [x] 2026-11-30 Owner OK → uploaded unlisted, no queue (research video): https://youtu.be/HENtnW1WpdE
       (en captions + thumbnail set). Title shortened to 99 chars (112 was refused, YouTube max 100):
       "[How to use Clio-X] Lower emissions, lower price: running an analysis in place B's paid environment".
       en book page now embeds HENtnW1WpdE. - [ ] Uncommitted, commit only when asked: ~/git/blog (cliox/scripts/chapters-narration/ch17-\*-en.mjs,
       cliox/narration-ch17-en/, common/narration/synth-narration.mjs merge fix) and zenn.worktrees/cliox-guide
       (en green-cheaper.md + images green-cheaper-en-01..05.png). Publishing the chapter needs a PR (when asked). - [ ] Idea (owner, 2026-11-30), not decided: a next video (ch18?) with the reversed case, a place that is
       cheap but emits more vs one that costs more but emits less, so the viewer has a real choice to make
       (in ch17 place B wins on both). Needs a paid env whose price/emission are reversed (node env config on
       mdx-clio, or new dummy place C). Caution: PLAY has no price, so the video must not claim the reward
       "makes up" the price gap in money.
       Each: local check by the owner before deploy/hosting.

## 2026-11-30 system work after ch17 (owner OK, in this order)

1. [ ] Clean-up: commit node compose (3rd + 4th env) and scripts escrow-authorize.mjs / try-paid-job.zsh;
       push deploy/hosting, docs/site, feat/green-real to the fork; check the docs site has place B.
       (VM copy of docker-compose.yml not compared: reading the VM was refused by the permission check;
       TODO item 9 (c) step 1 says this exact file was copied.)
2. [ ] (b) escrow balance + withdraw on the profile (local check by the owner before deploy).
3. [ ] Job time shown "about 7 hours ago" for a job that just ran.
4. [ ] ocean-cli downloadJobResults → node 500 (portal download works).
5. [ ] Book ch17 PR (from origin/main, green-cheaper ja/en + 10 images + one line in about.md; the
       worktree's about.md lacks ch16, do not copy it) and ~/git/blog commits (a) synth-narration.mjs fix,
       (b) ch17 ja/en scripts/config/subs, both from main.
       Paper: separate session, see ~/git/web3/reports/manuscript/green-fee/TODO.md.
