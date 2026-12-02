# Ocean の補助の提供者と GreenReward の比較

Ocean Protocol のコントラクトは v3.0.0（2026 年 9 月 24 日）で、**補助の提供者**（subsidy provider）を加えました。計算のジョブで利用者が払った額の一部を、第三者が払い戻せる仕組みです。
Clio-X は、環境にやさしい選択への報酬を、独自の `GreenReward` 契約で既に出しています（[環境にやさしい選択への報酬](/ja/project/reward-options) を参照）。
2026 年 12 月 1 日、Ocean 自身の提供者を Sepolia で動かし、新しいコントラクトを作らずに Ocean の部品だけでどこまでできるかを試しました。

**結論: `GreenReward` は残します。Ocean の補助の提供者では代わりになりません。**
排出の少ない環境への一定の割引は、Ocean の部品と設定だけでできます。
ジョブごとの推定排出に基づく報酬はできません。提供者には、どのジョブの分を払うのかが知らされず、「排出の少ない環境」という印もノードが付けるだけで、誰も確かめないためです。
`GreenReward` が埋めているのは、まさにここです。ノードとは別の確認役がジョブごとに排出を見積もり直して署名し、支払いをその署名に結び付けています。

## 動かしたもの

Ocean のコードだけを使いました。oceanprotocol/contracts のタグ v3.2.0 の `OPFSubsidyProvider` を手を加えずに配置し、Sepolia 上の Ocean の v3 の Escrow につなぎました。

| 部品                                                                          | アドレス                                                                                                                              |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Ocean v3 の Escrow（Ocean の `addresses/address.json` から。`version()` = 2） | [`0xB219578a03474dDE345AC50B93198E7bf3e2a4BF`](https://eth-sepolia.blockscout.com/address/0xB219578a03474dDE345AC50B93198E7bf3e2a4BF) |
| `OPFSubsidyProvider`（持ち主は運営のウォレット）                              | [`0x6ae32022984ded82022d2aA994Cd7f4ECD323Df7`](https://eth-sepolia.blockscout.com/address/0x6ae32022984ded82022d2aA994Cd7f4ECD323Df7) |
| トークン: PLAY（試験用、価値なし）                                            | `0xa497eDb2e5B86a223737C66002cb24896AC9c932`                                                                                          |

提供者の設定:

- 請求時の払い戻し（`setSubsidyMode`、REFUND_ONLY）。ノードが請求したときに、補助の分が利用者に戻ります。
- 請求額の 25 %、PLAY で、期間ごとの上限なし（`setTokenLimits`）。25 % は説明用の値です。
- 認める `jobType` は `1` だけ（`setAllowedJobTypes([1])`）。`jobType` を環境の番号として使いました。1 = 場所 B（排出が少ない）、2 = 場所 A。
- 原資として 100 PLAY を入れました。

利用者は田中（`0x05f1…C085`）です。Escrow に 2 PLAY を預け、ノードに引き出しを許可しました。
ノードの役は、運営のウォレットが代わりに務めました。本番のノード（mdx の Ocean Node 4.2.0）は古い Escrow `0x9830…3Cf7` を使っていて、補助の仕組みがありません（`createLock` の引数が 5 つ）。この試行のためにノードは更新していません。Ocean Node 5.x では、ノードが提供者を指定します（`SUBSIDY_PROVIDERS`）。

## 結果

1 PLAY のジョブを 2 つ。Sepolia のブロック 12251937〜12251949:

| ジョブ | `jobType` | 請求額 | 利用者に戻った額 | 請求の取引                                                                                                                    |
| ------ | --------- | ------ | ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 場所 B | 1         | 1 PLAY | 0.25 PLAY        | [`0x7098d0f5…aa03`](https://eth-sepolia.blockscout.com/tx/0x7098d0f5debd3cbc1f343cad2ea645537b29e0a5c603bc304b1a3a7cfdc4aa03) |
| 場所 A | 2         | 1 PLAY | 0                | [`0xb3ffffc9…cfa9`](https://eth-sepolia.blockscout.com/tx/0xb3ffffc9991a8ddc36de9fc588ce26a8da642215ff3b89cd82559462e723cfa9) |

終わったあとにチェーンから読んだ値: 利用者の Escrow の残高は 0.25 PLAY、提供者の残りは 99.75 PLAY でした。
提供者は [`0xbfddd9dc…201f`](https://eth-sepolia.blockscout.com/tx/0xbfddd9dc264fabef2c7de94cabdc05ee1774e7ae1541169486c3f7c64187201f) で配置しました。13 件の取引はすべて、コードの README に並べてあります。

## 提供者に渡る値

請求のとき、Escrow が提供者に渡すのは次の値だけです（Ocean の `ISubsidyProvider.sol` の `onSubsidyClaim`）。

```
node, payer, jobType, token, amount, subsidyNeeded
```

- **ジョブの番号が無い。** Escrow 自身はジョブの番号を知っています（`claimLock` の引数にある）が、提供者には渡しません。提供者はジョブを調べられません。
- **証拠が無い。** Ocean のコメント自身が、`jobType` を「ノードが渡す、中身を問わない区分」（opaque category supplied by the node）と書いています。ジョブが実際にどこで動いたかとは結びついていません。
  フォークの上での試験 `test_nodeCanLabelAnyJobGreen` で、ノードが `1` と名乗れば、どこで動いたジョブにも 25 % が出ることを確かめました。
  つまり提供者はノードを信じるしかありません。ノードの運営者が自分で補助を出すなら問題ありませんが、第三者が払う場合は問題になります。
- **無料のジョブは Escrow を通らない。** そのため、無料の環境（mdx と場所 B）は提供者の対象になりません。

## 並べて比べる

|                          | Ocean の補助の提供者（試行）           | `GreenReward`（2026 年 11 月 27 日から稼働）                                                   |
| ------------------------ | -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 新しいコントラクト       | 不要（Ocean の提供者と設定だけ）       | 必要（`GreenReward.sol`）                                                                      |
| 金額の決め方             | `jobType` ごとの一定の割合             | （いちばん多い場所 − 選んだ場所）の推定 mg CO2e × 1 mg あたり 1 PLAY、上限 500 PLAY            |
| 事実の出どころ           | ノードが付けた `jobType`（確かめない） | ノードとは別の確認役が、ジョブ（持ち主・環境・時間・vCPU）を読み、排出を見積もり直して署名する |
| 1 つのジョブとの結びつき | 無い                                   | ある（1 ジョブ 1 回）                                                                          |
| 無料のジョブ             | 対象外                                 | 対象                                                                                           |
| 支払いを起こす人         | ノード（請求のとき）                   | ジョブの持ち主（確認役の署名を添えて）                                                         |
| ノードの変更             | Ocean Node 5.x と v3 の Escrow が必要  | 不要                                                                                           |

`GreenReward` が加えているのは、ジョブごとの署名付きの推定と、支払いとの結びつきです。1 つの環境を一律に割り引くだけなら、これは要りません。

Clio-X では、「排出の少ない場所を安くする」案は、すでに料金で実現しています。有料の場所 B の環境は半額です（[有料の計算環境を動かす](/ja/developers/paid-compute#place-b) を参照）。こちらも新しいコントラクトは要りません。

## 限界

- 試行は 2 つのジョブで、こちらのスクリプトから送りました。ノードの役は運営のウォレットが務め、Ocean Node が請求を送ったわけではありません。
- 試したのは請求時の払い戻しだけです。ほかの補助の方式と、ノードへの上乗せ（`bonusAmount`）は試していません。
- PLAY には価値がありません。25 % は説明用の値です。

## コードと動かし方

フォーク `nakamura196/ClioX-mvg-portal` のブランチ `ocean-subsidy`（コミット `cb676dd6`）、フォルダ [`contracts/ocean-subsidy/`](https://github.com/nakamura196/ClioX-mvg-portal/tree/ocean-subsidy/contracts/ocean-subsidy)。

```
zsh fetch-ocean.zsh          # Ocean v3.2.0、OpenZeppelin 4.9.6、forge-std を vendor/ に取得
forge test                   # Sepolia の Escrow に対するフォーク上の試験
DRY=1 zsh run-trial.zsh      # 試し実行
zsh run-trial.zsh            # 送信（鍵は 1Password から、表示しない）
```

落とし穴: forge が手元で見積もったガスは、Sepolia で実際にかかった量の約半分でした（faucet が 54k に対し 141k、提供者の配置は 620 万を超えた）。2 回ガス切れで失敗したため、`run-trial.zsh` は `--skip-simulation` を付け、取引ごとの見積もりを RPC に任せています。
