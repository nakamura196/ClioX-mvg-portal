# Removing an asset: status instead of delete

**Clio-X cannot delete a published asset.** The asset is an NFT on the chain, and nothing written to the chain can be removed, not even by its publisher.
What the publisher can change is the asset's **status** (Ocean's metadata state). The status decides whether the portal lists the asset and whether it can be ordered.

Measured on the Sepolia trial on 26 Nov 2026 with a throwaway asset
(`did:op:99a6e1b8149474ace2cbdb6f57ee265b51d49e5861d762109aef5c03c65f8c91`, publisher `0x6E43…32C3`).
Each change is one transaction `setMetadataState(nftAddress, state)`, signed with the publisher's key from a script (no MetaMask).

## The states

| Value | Name in the portal             | Offered in the Edit form |
| ----- | ------------------------------ | ------------------------ |
| 0     | Active                         | yes                      |
| 1     | End-of-life                    | no                       |
| 2     | Deprecated (by another asset)  | no                       |
| 3     | Revoked by publisher           | yes                      |
| 4     | Ordering is temporary disabled | yes                      |
| 5     | Asset unlisted                 | yes                      |

Sources: `src/@utils/assetState.ts`, `content/pages/editMetadata.json` (field `assetState`).

## What we saw

| Status       | Search on cliox.ldas.jp | Asset page by URL                                     | Node API (`/api/aquarius/assets/ddo/<did>`) |
| ------------ | ----------------------- | ----------------------------------------------------- | ------------------------------------------- |
| Active (0)   | listed                  | normal, can be ordered                                | full record                                 |
| Unlisted (5) | not listed              | still opens, shows "Asset unlisted", ordering offered | full record                                 |
| Revoked (3)  | not listed              | only an error box; no content, no Edit form           | state only; name and services removed       |

Transactions: unlisted `0x301e151e…ed17`, revoked `0x5611bbe1…c5e4`, back to active `0xefc79536…263c`, revoked again `0x89c293bb…27ac`.
(The first time we set Revoked, the node still returned the name a few seconds later; the second time it had already removed it. The node strips the record shortly after indexing the change.)

## Revoked is not final on chain

The portal's terms (`content/pages/terms.md`, section on the service lifecycle) call End-of-life, Deprecated and Revoked **terminal** states.
**The contract does not enforce this.** We set the asset back from Revoked to Active with one more transaction, and the node rebuilt the full record: the asset page, and search, worked again.

What the portal does enforce: once an asset is Revoked, its page shows only the error box, so **there is no button to undo it in the portal**. Undoing it takes a script (or any tool that can call `setMetadataState`).

## Which one to use

- Hiding a test or demo asset: **Unlisted**. It disappears from search, and you can switch it back in the Edit form.
- Withdrawing an asset for good: **Revoked**. It also disappears from the asset page and from the node's record. Remember that the description, the files' encrypted URLs and all transactions stay on the chain and can be read with a block explorer.
- Pausing sales for a while: **Ordering is temporary disabled**.

The script used is `deploy/trial/deprecate.mjs` with the state value changed (it sets Deprecated, 2).

## Hiding many assets at once

On 2026-11-26 we unlisted the 62 datasets that had never been ordered (Ocean Node `indexedMetadata.stats[].orders` was 0), keeping three that the tutorial videos and the book use.
The script is `deploy/trial/set-state.mjs` on `deploy/hosting` (`STATE=5 PRIVATE_KEY=… node set-state.mjs <did> …`). It sends one transaction per asset and skips assets whose NFT owner is not the signer.
Only the publisher's key can change the state, so 12 unused datasets published by other people's wallets stay listed.
The asset list came from `POST /api/aquarius/assets/metadata/query` with `{"query":{"bool":{"filter":[]}}}`; the node rejects `match_all` and returns nothing for filters.
The same day we also unlisted `did:op:cfe9d0f…`, which holds the same ZIP as `did:op:37f0c50…` (歳旦発句牒, pages 1–7). Duplicates were found by grouping active datasets by name and reading their descriptions.

Later on 2026-11-26 every dataset we hold a key for was unlisted (the project will register them again), and so were three sample algorithms of `0xedAa…`. Two algorithms stay listed because the portal calls them by DID: `did:op:83879b66…` (Visualizations, `src/components/TextAnalysis/_constants.ts`) and `did:op:41787689…` (Chatbot trial, `src/experiment/chatbot-trial/_constants.ts`). After an asset is unlisted the node no longer returns `indexedMetadata.nft.owner`, so `set-state.mjs` reads the owner on chain.
