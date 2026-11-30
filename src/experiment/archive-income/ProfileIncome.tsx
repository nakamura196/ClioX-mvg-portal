// [prototype] Archive income tab on the profile (2026-11-30): each time a priced
// dataset of this address was ordered, what came in (count, amount, buyer, tx).
// Public chain records (Ocean subgraph), so shown on anyone's profile.
// Logic and its tests: lib/income.ts.
import { ReactElement, useEffect, useState } from 'react'
import axios from 'axios'
import Link from 'next/link'
import { ethers } from 'ethers'
import useActiveLocale from '../../i18n/useActiveLocale'
import { getOceanConfig } from '@utils/ocean'
import { getAsset } from '@utils/aquarius'
import {
  AssetInfo,
  didFromNft,
  fetchIncomeOrders,
  formatTotals,
  IncomeSummary,
  Payment,
  summarizeIncome
} from './lib/income'
import styles from './ProfileIncome.module.css'

const CHAIN_ID = 11155111
const EXPLORER = 'https://eth-sepolia.blockscout.com'

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

function kindLabel(ja: boolean, p: Payment): string {
  if (p.use === 'compute') return ja ? '分析' : 'analysis'
  if (p.use === 'access') return ja ? 'ダウンロード' : 'download'
  return ja ? '不明' : 'unknown'
}

export default function ProfileIncome({
  accountId
}: {
  accountId: string
}): ReactElement {
  const ja = useActiveLocale() === 'ja'
  const [summary, setSummary] = useState<IncomeSummary>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (!ethers.utils.isAddress(accountId || '')) return
    let live = true
    const source = axios.CancelToken.source()
    const config = getOceanConfig(CHAIN_ID) as any
    const nodes: string[] = [
      config.providerAddress,
      ...((config.providers || []).map((p: any) => p.address) as string[])
    ].filter(Boolean)
    ;(async () => {
      const orders = await fetchIncomeOrders(config.subgraphUri, accountId)
      // Names and service types from the catalogue, one DDO per datatoken.
      const assets: Record<string, AssetInfo> = {}
      const nfts = new Map<string, string>()
      for (const o of orders)
        nfts.set(o.datatoken.address.toLowerCase(), o.datatoken.nft.address)
      await Promise.all(
        [...nfts].map(async ([dt, nft]) => {
          const did = didFromNft(nft, CHAIN_ID)
          const ddo = await getAsset(did, source.token)
          assets[dt] = {
            did,
            name: ddo?.metadata?.name,
            serviceTypes: (ddo?.services || []).map((s) => s.type)
          }
        })
      )
      if (live) setSummary(summarizeIncome(accountId, orders, assets, nodes))
    })().catch((e) => live && setError(e?.message || String(e)))
    return () => {
      live = false
      source.cancel()
    }
  }, [accountId])

  if (error)
    return (
      <p className={styles.note}>
        {ja ? '記録を読み込めませんでした: ' : 'Could not load the records: '}
        {error}
      </p>
    )
  if (!summary)
    return <p className={styles.note}>{ja ? '読み込み中…' : 'Loading…'}</p>
  if (summary.datasets.length === 0)
    return (
      <p className={styles.note}>
        {ja
          ? '値段の付いた資料の利用による収入は、まだありません。'
          : 'No income from priced datasets yet.'}
      </p>
    )

  return (
    <div className={styles.income}>
      <p className={styles.summary}>
        <strong>{ja ? '分析で受け取った代金' : 'Received for analyses'}</strong>{' '}
        {ja
          ? `${summary.computeCount} 回・${formatTotals(summary.computeTotals)}`
          : `${summary.computeCount} time${
              summary.computeCount === 1 ? '' : 's'
            }, ${formatTotals(summary.computeTotals)}`}
        {summary.otherCount > 0 && (
          <span className={styles.other}>
            {ja
              ? `（ほかにダウンロードで ${
                  summary.otherCount
                } 回・${formatTotals(summary.otherTotals)}）`
              : ` (also ${summary.otherCount} download${
                  summary.otherCount === 1 ? '' : 's'
                }, ${formatTotals(summary.otherTotals)})`}
          </span>
        )}
      </p>
      <p className={styles.note}>
        {ja
          ? '代金は、買い手が払ったその取引の中で、この財布に直接届いています。Ocean の手数料（0.2 %）は買い手が別に払うので、ここに出る額から引かれていません。自分の資料を自分で買った分は合計に入れていません。'
          : 'Each price reached this wallet directly, in the same transaction as the purchase. Ocean’s 0.2 % fee is paid by the buyer on top, so it is not taken from these amounts. Purchases of your own datasets are left out of the totals.'}
      </p>

      {summary.datasets.map((d) => (
        <section key={d.datatoken} className={styles.dataset}>
          <h4>
            {d.did ? (
              <Link href={`/asset/${d.did}`}>{d.name || short(d.did)}</Link>
            ) : (
              short(d.datatoken)
            )}
            <span className={styles.total}>
              {ja
                ? `${d.count} 回・${formatTotals(d.totals)}`
                : `${d.count} time${d.count === 1 ? '' : 's'}, ${formatTotals(
                    d.totals
                  )}`}
            </span>
          </h4>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{ja ? '日時' : 'When'}</th>
                  <th>{ja ? '用途' : 'Use'}</th>
                  <th>{ja ? '買い手' : 'Buyer'}</th>
                  <th className={styles.num}>{ja ? '代金' : 'Amount'}</th>
                  <th>{ja ? '記録' : 'Record'}</th>
                </tr>
              </thead>
              <tbody>
                {d.payments.map((p) => (
                  <tr
                    key={p.tx}
                    className={p.ownPurchase ? styles.muted : undefined}
                  >
                    <td>
                      {new Date(p.timestamp * 1000).toLocaleString(
                        ja ? 'ja-JP' : 'en-CA',
                        {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        }
                      )}
                    </td>
                    <td>{kindLabel(ja, p)}</td>
                    <td>
                      <Link href={`/profile/${p.payer}`}>{short(p.payer)}</Link>
                      {p.ownPurchase &&
                        (ja ? '（自分で購入）' : ' (your own purchase)')}
                    </td>
                    <td className={styles.num}>
                      {p.amount} {p.symbol}
                      {p.heldInExchange &&
                        (ja
                          ? '（取引所に預けられたまま）'
                          : ' (held in the exchange)')}
                    </td>
                    <td>
                      <a
                        href={`${EXPLORER}/tx/${p.tx}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {ja ? '取引を見る' : 'transaction'}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  )
}
