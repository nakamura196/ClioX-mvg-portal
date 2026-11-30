# Running a paid compute environment

Since 28 Nov 2026 the Clio-X node on mdx (Kashiwa) offers a third compute environment that is **paid**: 1 JPYC per minute, at most 5 minutes.
The other two environments (mdx and the provisional place B) stay free.
Since 30 Nov 2026 there is a fourth, a **paid environment at place B for half the price** (0.5 JPYC per vCPU per minute), so that the place with lower estimated emissions is also the cheaper one. See [A cheaper paid environment at place B](#place-b).
JPYC here is a test token on Sepolia with no value, and the price is provisional.

This page is for node operators. It explains how the payment works, how the environment is configured, and what we measured on real jobs.
For the user's side, see the video and chapter 12 of the book [Using Clio-X](https://tech.ldas.jp/en/books/cliox-guide/compute-run/).

<iframe width="560" height="315" src="https://www.youtube-nocookie.com/embed/bHerSSB5aMk" title="Requesting an analysis and receiving the result" frameborder="0" allowfullscreen style="max-width:100%"></iframe>

## In one paragraph

The user deposits tokens in Ocean Protocol's **Escrow** contract and authorizes the node to take from it.
When the job starts, the node **locks** the cost of the longest allowed run.
When the job ends, the node **claims** only the minutes the job actually ran; the rest is released back to the user's escrow balance.
At the claim, the Escrow takes Ocean Protocol's fee (0.2 %), so **the node receives 99.8 %** of what is charged.
Neither the node operator nor Clio-X sets this fee.

## What happened on one real job

Job `4054738d…` (the one in the Japanese video, user 田中 `0x05f1…C085`, 29 Nov 2026), read on Blockscout:

| Step                | Transaction                                                                                                                                                           | Sent by     | Result                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------- |
| Lock at start       | [`0x8a38004d…f954`](https://eth-sepolia.blockscout.com/tx/0x8a38004de6bf947b44671f7bb8b253f9c94a31c563c8d2381a32dcc298ccf954) (`createLock`, 02:57:24 UTC)            | node wallet | 5 JPYC of 田中's escrow balance locked                                    |
| Claim after the job | [`0xd6552e7c…8943`](https://eth-sepolia.blockscout.com/tx/0xd6552e7c61d622e4106abecdde87959145a77c56ef5a746f4a238fd62aae8943) (`claimLocksAndWithdraw`, 03:01:00 UTC) | node wallet | 1.996 JPYC to the node, 0.004 JPYC to Ocean's fee collector `0x0Ee8…7250` |

The job ran for 111 seconds. Time is counted in whole minutes, so 2 minutes = 2 JPYC were charged.
The other 3 JPYC went back to 田中's escrow balance, where they can pay for the next job or be [withdrawn](#withdraw).

The same split (1.996 + 0.004) appeared on every paid job we ran: the CLI test of 28 Nov (claim `0xec4ae8d7…ac8a`), the two browser runs with MetaMask (`0x51d6f8bb…bf56`, `0xd47bf0e4…de31`), the first video take (`0x8b2eed66…62b8`) and the English video (job `aa0b5651…`, 106 seconds, claim `0xef299e42…dfea`).

## Where the 0.2 % goes

The Escrow is Ocean Protocol's contract (Sepolia `0x98307499910691aaA93A2D753A02ca5d908D3Cf7`).
When it pays a claim, it asks Ocean's factory router for the fee rate (`getOPCFee`) and sends that share to Ocean's fee collector (code read in `Escrow.sol`; amounts checked on the transactions above).
This is the same Ocean Protocol Community fee as on buying a dataset (0.2 %).
A node operator who wants to receive a round number has to set the price with this in mind.

## The environment's configuration

The node reads its environments from `DOCKER_COMPUTE_ENVIRONMENTS` in `deploy/ocean-node/docker-compose.yml`.
The paid one is the free mdx environment with a `fees` section instead of a `free` section (shortened):

```json
{
  "id": "mdx-kashiwa-paid-cpu",
  "description": "mdx (University of Tokyo, Kashiwa, Japan) mdx-kashiwa / paid in JPYC (test token, provisional price) / CPU only",
  "minJobDuration": 60,
  "maxJobDuration": 900,
  "access": {
    "addresses": ["<the same wallet list as the free environments>"],
    "accessLists": []
  },
  "resources": [{ "id": "cpu", "total": 2, "min": 1, "max": 2 }, "…ram, disk…"],
  "fees": {
    "11155111": [
      {
        "feeToken": "0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29",
        "prices": [
          { "id": "cpu", "price": 1 },
          { "id": "ram", "price": 0 },
          { "id": "disk", "price": 0 }
        ]
      }
    ]
  }
}
```

and, for all environments, `"paymentClaimInterval": 300` (the node looks for jobs to claim every 5 minutes).

- **Price rule** (Ocean Node 4.2.0, `compute_engine_base.js`): price × amount of each resource × minutes, in whole tokens (the node converts to wei). With 1 vCPU at 1 JPYC, one minute costs 1 JPYC.
- **Lock and claim use different durations.** The lock is on `ceil(maxJobDuration / 60)` minutes as the user asks for it (the portal asks for 5 minutes, so 5 JPYC). The claim is on the minutes the job actually ran, rounded up.
- **Access.** The paid environment uses the same wallet list as the free ones (`C2D_ALLOWED_ADDRESSES`). Paying does not let an unknown wallet in.

## Things the operator has to prepare

- **ETH for the node's own wallet.** The node sends `createLock` and `claimLocksAndWithdraw` itself, so its wallet (`0x8937…33f6`) pays the gas.
  Measured: about 1.14 million gas for the lock and 0.35 million for the claim (job `4054738d…`).
  With 0 ETH the paid job cannot start. We funded the node from the operator wallet (0.005 ETH, then 0.05 ETH on 28 Nov 2026).
- **The right Escrow address.** It differs by contracts version: Ocean Node 4.2.0 (contracts 2.9.0) and `ocean-cli` 2.1.0 (contracts 2.10.0) use `0x9830…3Cf7`; contracts 3.2.0 lists another one, `0xB219…a4BF`. A deposit into the other one is not seen by our node.
- **The user's authorization must allow long enough locks.** The node refuses with "No valid escrow auths found (maxLockSeconds too low)" unless `maxLockSeconds ≥ maxJobDuration + 3600`. The portal authorizes 7200 seconds.

## What the portal does

Upstream's portal (ocean.js 3.1.3) has no escrow support, so this fork added its own path, `src/@utils/paidCompute.ts` (portal commit `7b17d224` on `deploy/hosting`, live since 28 Nov 2026):

1. Ask the node for the cost of the chosen environment (`initializeCompute` with payment).
2. Only if the user's escrow balance or authorization is short: approve, deposit the shortfall, authorize the node.
3. Order the dataset and the algorithm (both free, but the orders are recorded on chain).
4. Sign "startCompute".

The order box shows "≤ 5 JPYC" and explains the deposit; it never says "free" for a paid environment.
Two problems found on the way are in [Known problems](/developers/known-problems#kp-env-label-radio).

## A priced dataset: the publisher is paid too

The steps above are for free datasets: the user pays only the node.
Since 2026-11-29 (deploy/hosting `1097ea8b` and `f942202b`, live on cliox.ldas.jp) the same path can also order a dataset that has a fixed price, so the publisher is paid for each analysis.

- Only fixed-price datasets with datatoken template 2 (the portal's own publish form makes these). The portal buys one datatoken from the exchange and orders in one transaction (`buyFromFreAndOrder`), with the node as the consumer. A template 1 dataset (what `ocean-cli` publishes) is refused, because its exchange lets only the publisher buy.
- The price comes from the exchange and includes Ocean's 0.2 % fee: a 10 JPYC dataset costs 10.02 JPYC. The portal approves JPYC to the datatoken only if the allowance is short.
- The order box adds a line (measured): "Dataset and algorithm prices: 10.02 JPYC, paid to their publishers when you order. With the escrow (up to 5 JPYC) you need up to 15.02 JPYC in total.", and the balance check now needs every line covered.

Measured on 29 Nov 2026 (dataset ささやき竹草子, `did:op:1cea…9600`, 10 JPYC, published by 中村 `0x6E43…32C3`; user 田中; job `6c3279d3…7568`, OCR-Lite, 89 seconds, local portal):

| Wallet         | JPYC before | after      | Change                                           |
| -------------- | ----------- | ---------- | ------------------------------------------------ |
| Publisher 中村 | 998,532.98  | 998,542.98 | +10.00 (the dataset's price)                     |
| Node           | 17.964      | 19.96      | +1.996 (2 minutes × 99.8 %)                      |
| User 田中      | 3,338.92    | 3,326.90   | −12.02 (10.02 for the dataset, 2.00 into escrow) |

Order transaction [`0xb9980c59…`](https://eth-sepolia.blockscout.com/tx/0xb9980c597f9f810efa18e6b7fc35912790810ebd33e6db3cfc157912142bcf4c), claim [`0x771094d6…`](https://eth-sepolia.blockscout.com/tx/0x771094d6e92ec76019d4b5d65aff5ac9c369a0640162e8b25504ac7e865208a3). The result (7 pages, 132 lines of text) opened in the portal.

**One purchase covers one hour, not one job.** An order stays valid for the dataset's service timeout (here 3600 seconds), and the node checks only that the order exists and is young enough; it does not mark an order as used (Ocean Node 4.2.0). So a second job within the hour reuses the order and the publisher is not paid again. The order box says so ("You bought this dataset already…"). A publisher who wants payment per job has to set a short timeout. This is Ocean's design, not a Clio-X choice.

Also seen: `ocean-cli downloadJobResults` (9.2.1) on this job got a 500 from the node, with no reason in the node's log; the portal's download worked. Cause not found.

## What the result can contain

A question that comes up: the dataset is seven page images that cannot be downloaded, so can the images come back inside the result?

The result is one archive, `outputs.tar`, holding whatever the algorithm wrote to its output folder.
The node does not inspect it and does not limit file types. So the node itself does not stop images.

What stops them is the dataset's allow list (its compute service, read from the node's metadata):

| Setting                                     | Value                                                              | Meaning                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `publisherTrustedAlgorithms`                | one entry: the NDL Kotenseki OCR-Lite algorithm `did:op:041e…428c` | only this algorithm may run on the images                                                       |
| `containerSectionChecksum`, `filesChecksum` | pinned in that entry                                               | if the algorithm's container (image, tag, digest) or code files change, it is no longer allowed |
| `allowRawAlgorithm`                         | `false`                                                            | a user cannot send their own code                                                               |
| `allowNetworkAccess`                        | `false`                                                            | the job cannot send the images anywhere else                                                    |

So what can come out is decided by the code of that one OCR algorithm (container `ghcr.io/nakamura196/ocean-c2d-ndlkotenocr-lite:1.1.0`), which writes text only.
On the English video's job `aa0b5651…` the archive held 7 `.txt`, 14 `.xml` and 8 `.json` files, and no images.

The protection is the publisher's choice of algorithm. If a publisher allows an algorithm that copies its inputs to the output folder, the images will come out, in a free or a paid environment alike.

## A cheaper paid environment at place B {#place-b}

On 30 Nov 2026 we added a fourth environment, `provisional-place-b-paid-cpu`: the same block as the paid mdx one, with description "Provisional place B … / paid in JPYC …" and `"price": 0.5` for `cpu`.
It is option (c) of [Rewarding greener choices](/project/reward-options#option-c-now): the place with lower estimated emissions costs less.
"Place B" is still a second environment on the same mdx machine, with dummy grid values set by us.

- **A price of 0.5 is fine.** Ocean Node 4.2.0 rounds the cost to the token's decimals before converting to wei (`utils/escrow.js`, `getPaymentAmountInWei`), so half a token per minute is charged exactly.
- **Applied without changing the other three environments.** Only `docker-compose.yml` was copied to the VM (backup `docker-compose.yml.bak-20261130-004146`, no jobs running). The ids of the first three environments stayed the same, so existing links and the reward checker kept working.
- **The order box** shows "≤ 2.5 JPYC" for place B and "≤ 5 JPYC" for mdx (5 minutes ordered in advance).
- **The "Compare where to run" table** now estimates electricity, water and carbon over the same 5 minutes as the cost (portal commit `70d81db2`). Before, cost used 5 minutes and the footprint used the environment's 15-minute maximum. Now (1 vCPU, 5 min) paid mdx is 0.330 g and paid place B 0.0196 g CO2e.

Measured on 30 Nov 2026 (user 田中, ch14 dataset, OCR-Lite, job `474de07b…5e`, about 1 min 50 s):

| Step  | Transaction                                                                                                               | Result                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Lock  | [`0x76c93b47…`](https://eth-sepolia.blockscout.com/tx/0x76c93b476fbd2798a2421a57435b52717313b1b18246cb55168cd490bedf1809) | 2.5 JPYC of 田中's escrow balance locked                 |
| Claim | [`0x27899464…`](https://eth-sepolia.blockscout.com/tx/0x2789946417ce9d2d2f6579f637a4d6ae88bf9c2e6cd35e570ed825b61c644bc0) | node 23.952 → 24.95 JPYC (+0.998 = 2 min × 0.5 × 99.8 %) |

The result (outputs.tar, 210.5 KB, 7 of 7 images, 185 lines) opened in the portal.
The green reward quote for this job: mdx 114.18 mg, place B 6.76 mg, so 107.42 PLAY (not claimed).
The first try failed before the job because of a stale public RPC ([Known problems](/developers/known-problems#kp-dispense-race)); it is fixed in portal commit `fe558b04`.
Both commits are live on cliox.ldas.jp since 30 Nov 2026 (Version `5ffd0f2e`).

## Getting the rest back {#withdraw}

What the node does not claim stays in the user's escrow balance as "available".
It pays for the next paid job without a new deposit, or the user can take it back to the wallet.
Until 30 Nov 2026 the portal had no screen for this; only a script kept with the tutorial videos could withdraw (`ch12-escrow-reset.mjs`, not in this repository).

Since portal commit `68655094` (live on cliox.ldas.jp since 30 Nov 2026, Version `5b7502a9`), the **profile page** shows a box "Compute deposit (escrow)":

- **On anyone's profile:** "available X JPYC", "held for running jobs Y JPYC" while a job is running, and a link to the escrow's records on Blockscout. These are public chain records, like the green reward line. The box is not shown when both are 0.
- **On your own profile (the connected wallet is the profile's address):** a button "Withdraw X JPYC to my wallet". If the wallet is on another network, the button asks to switch to Sepolia first.
- **What the button sends:** one `withdraw([token], [amount])` to the Escrow ([`0x9830…3Cf7`](https://eth-sepolia.blockscout.com/address/0x98307499910691aaA93A2D753A02ca5d908D3Cf7)), signed in the wallet. The amount is the whole available balance, read again just before sending, so a job that started in the meantime and locked part of it does not make the withdraw fail. The locked part is never withdrawn; the node claims or releases it.

Code: `src/@utils/escrowFunds.ts` (with tests), `src/components/Profile/Header/EscrowFunds.tsx`. The escrow address and its token are kept in the portal per chain, because the node names the escrow only in a compute quote, and the profile has none.

Measured on 30 Nov 2026: after the place B job above (2.5 JPYC locked, 1 JPYC charged), 田中's profile showed "available 1.5 JPYC".
The button sent [`0x4afe5bc2…`](https://eth-sepolia.blockscout.com/tx/0x4afe5bc2dcc486a3afae6f96a9362b95043a43cf501731f1758f55723e48461f) (block 12,245,905); afterwards `getUserFunds` returned 0 available and 0 locked, and the box disappeared.

## Limits of what we checked

- Only on Sepolia, with a test token, one node, CPU only.
- We did not try a price on RAM or disk, or a second fee token.
- We did not test what happens if the node never claims (for example, if its wallet runs out of ETH after the lock). The lock has an expiry, so the user's tokens should come back after it, but we have not measured it.
- We did not check whether the node pulls the algorithm's image by the recorded digest (`sha256:3578…e0eb`) or by the tag `1.1.0`. If by the tag, a new image pushed under the same tag would run without the checksums noticing.
