# How the Income tab is built

The profile's **Income** tab lists each payment a publisher received for a priced dataset: count, amount, buyer and transaction, split into analyses and downloads.
For archivists: [Where do I see what my dataset earned?](/archivists/income)

Live on https://cliox.ldas.jp since 30 Nov 2026 (portal commit `86239cee` on `deploy/hosting`). Code: `src/experiment/archive-income/` (logic and tests in `lib/income.ts`, `lib/income.test.ts`); the hook is one tab appended in `src/components/Profile/History/index.tsx`.

## Source: Orders in the Ocean subgraph

One query to the subgraph (`cliox-subgraph.ldas.jp`): every order with a price, whose datatoken pays this address.

```graphql
orders(
  first: 1000
  orderBy: createdTimestamp
  orderDirection: desc
  where: { lastPriceValue_gt: 0, datatoken_: { paymentCollector: $collector } }
) {
  tx createdTimestamp serviceIndex lastPriceValue
  lastPriceToken { address symbol }
  payer { id } consumer { id }
  datatoken { address templateId nft { address } }
}
```

`$collector` must be lower-case. The nested filter (`datatoken_`) works on our graph-node.

## An order on template 2 is money already received

For a template-2 datatoken, `buyFromFreAndOrder` sends the price from the fixed-rate exchange to the datatoken's payment collector in the same transaction.
Measured on 29 Nov 2026 for a 10 JPYC order: the publisher (中村, `0x6E43…32C3`) +10.00 JPYC, the buyer (田中, `0x05f1…1085`) −10.02 JPYC.
The 0.02 is Ocean's community fee (0.2 %), paid by the buyer on top.

A template-1 datatoken leaves the price in the exchange until someone calls `collectBT`.
Those rows are shown with "held in the exchange" and are not counted.
All priced assets published through the portal on Sepolia are template 2.

## Analysis or download

The use comes from the asset's DDO: the service type (`compute` or `access`) at the order's `serviceIndex`.
The DDO is looked up by DID, computed from the NFT address: `did:op:` + sha256(checksum address + chain id).
Checked: NFT `0x4452…9ee9` on Sepolia → `did:op:1cea…9600` (ささやき竹草子).

If the catalogue does not know the asset, an order whose `consumer` is a compute node is taken as an analysis (compute orders name the node as consumer). Otherwise the use is "unknown".

## What is left out of the totals

- **The publisher's own purchases** (`payer` = the profile address). Listed, greyed, marked "(your own purchase)".
- **Template-1 orders** (price still in the exchange).

## Measured for 中村 on 30 Nov 2026

| Dataset          | Use      | Orders               | Counted | Total   |
| ---------------- | -------- | -------------------- | ------- | ------- |
| ささやき竹草子   | analysis | 3 (all by 田中)      | 3       | 30 JPYC |
| Test: JPYC price | download | 5 (4 by 田中, 1 own) | 4       | 40 JPYC |

Example analysis order: [`0xe16f…d515`](https://eth-sepolia.blockscout.com/tx/0xe16feaefbb55901612a9436974558f71a3e53487a33d964eacbab907e2eda515) (consumer = the node `0x8937…33f6`).
The subgraph's answer for that day is the test fixture `lib/__fixtures__/orders-6e43.json`.

## Limits

- Up to 1000 orders per profile (no paging yet).
- Amounts are per token; JPYC and USDC are not converted into one number.
- The profile's "Sales" number is a different count and is wrong on Ocean Node: see [Known problems](/developers/known-problems#kp-sales-zero).
