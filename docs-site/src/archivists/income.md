# Where do I see what my dataset earned?

If you put a price on a dataset, you can see each payment on your profile, under the **Income** tab.

Open your profile page (`/profile/<your wallet address>`) and choose **Income**.
The tab shows:

- **At the top:** how many times your datasets were bought for an analysis, and how much came in.
  Downloads are counted on the same line, in brackets.
- **One table per dataset:** each payment, newest first.
  The table gives the date, what the buyer did (analysis or download), the buyer's address, the price, and a link to the record on the blockchain.

An example from the trial, on 30 November 2026:
the profile of the publisher 中村 shows _3 analyses, 30 JPYC (also 4 downloads, 40 JPYC)_.
The three analyses are of ささやき竹草子, at 10 JPYC each.
[Open that profile](https://cliox.ldas.jp/profile/0x6E43f56B211d537C6B19Dc89414FE9506f5532C3).

## Things to know

- **The money is already in your wallet.** It arrives in the same step as the purchase. You do not have to collect it.
- **Ocean's fee is not taken from your price.** The buyer pays it (0.2 %) on top. For a 10 JPYC dataset, you receive 10 JPYC and the buyer pays 10.02 JPYC.
- **Your own purchases are left out of the totals.** If you buy your own dataset (for a test, say), the row is shown in a lighter colour with "(your own purchase)", and not added up. No money came from anyone else.
- **Anyone can see this tab on anyone's profile.** The payments are public records on the blockchain. The tab only collects them in one place.
- **Free datasets do not appear.** Only payments are listed.

The number "Sales" at the top of the profile may still say 0. That is a separate, known problem: see [Known problems](/developers/known-problems#kp-sales-zero).

For developers: [How the Income tab is built](/developers/publisher-income).
