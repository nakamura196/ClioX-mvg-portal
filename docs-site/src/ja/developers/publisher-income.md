# 「収入」タブの作り

プロフィールの**「収入」**のタブは、公開者が値段の付いた資料について受け取った代金を、1 回ずつ並べます。回数・額・買い手・取引を、分析とダウンロードに分けて出します。
アーキビストの方へ: [自分の資料がいくら稼いだかを見る](/ja/archivists/income)

https://cliox.ldas.jp に 2026 年 11 月 30 日から出ています（ポータルのコミット `86239cee`、`deploy/hosting`）。コード: `src/experiment/archive-income/`（処理と試験は `lib/income.ts`・`lib/income.test.ts`）。元のコードへの手入れは、`src/components/Profile/History/index.tsx` にタブを 1 つ足しただけです。

## もと: Ocean の subgraph の Order

subgraph（`cliox-subgraph.ldas.jp`）に 1 回だけ尋ねます。値段の付いた注文のうち、その datatoken の代金の受け取り先がこのアドレスであるものすべてです。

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

`$collector` は小文字にします。入れ子の絞り込み（`datatoken_`）は、こちらの graph-node で動きます。

## テンプレート 2 の注文は、受け取り済みの代金

テンプレート 2 の datatoken では、`buyFromFreAndOrder` が、同じ取引の中で、固定価格の交換所から datatoken の代金の受け取り先へ代金を送ります。
2026-11-29 に 10 JPYC の注文で測った値: 公開者（中村、`0x6E43…32C3`）+10.00 JPYC、買い手（田中、`0x05f1…1085`）−10.02 JPYC。
0.02 は Ocean の手数料（0.2 %）で、買い手が上乗せして払います。

テンプレート 1 の datatoken では、誰かが `collectBT` を呼ぶまで、代金は交換所に残ります。
その行には「取引所に預けられたまま」と付け、数えません。
Sepolia でポータルから公開した値段付きの資産は、すべてテンプレート 2 です。

## 分析かダウンロードか

資産の DDO から決めます。注文の `serviceIndex` の位置にあるサービスの種類（`compute` か `access`）です。
DDO は DID で引きます。DID は NFT のアドレスから計算します: `did:op:` + sha256(チェックサム付きのアドレス + チェーン ID)。
確認: Sepolia の NFT `0x4452…9ee9` → `did:op:1cea…9600`（ささやき竹草子）。

目録がその資産を知らないときは、`consumer` が計算ノードである注文を分析とみなします（計算の注文は、ノードを consumer にするため）。それ以外は「不明」です。

## 合計から外すもの

- **公開者が自分で買った分**（`payer` がプロフィールのアドレス）。表には薄い色で「（自分で購入）」と付けて残します。
- **テンプレート 1 の注文**（代金がまだ交換所にある）。

## 2026-11-30 に中村のプロフィールで測った値

| 資料             | 用途         | 注文                | 数えた分 | 合計    |
| ---------------- | ------------ | ------------------- | -------- | ------- |
| ささやき竹草子   | 分析         | 3（すべて田中）     | 3        | 30 JPYC |
| Test: JPYC price | ダウンロード | 5（田中 4・自分 1） | 4        | 40 JPYC |

分析の注文の例: [`0xe16f…d515`](https://eth-sepolia.blockscout.com/tx/0xe16feaefbb55901612a9436974558f71a3e53487a33d964eacbab907e2eda515)（consumer はノード `0x8937…33f6`）。
この日の subgraph の答えは、試験用のデータ `lib/__fixtures__/orders-6e43.json` にあります。

## 限界

- 1 つのプロフィールで 1000 件まで（まだ頁送りしていません）。
- 額はトークンごとです。JPYC と USDC を 1 つの数にまとめて換算しません。
- プロフィールの「販売数」は別の数え方で、Ocean Node では正しく出ません。[分かっている問題](/ja/developers/known-problems#kp-sales-zero)を見てください。
