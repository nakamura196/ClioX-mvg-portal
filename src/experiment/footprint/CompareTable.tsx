import { ReactElement, useEffect, useState } from 'react'
import { useAsset } from '@context/Asset'
import { getComputeEnvironments } from '@utils/provider'
import {
  REAL_ENVS_NOTICE,
  findRealEnv,
  realOption,
  realReceiptHref
} from './lib/realEnvs'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import styles from './CompareTable.module.css'
import {
  TrialOption,
  optionFootprint
} from '@experiment/two-condition/lib/experiment'
import TransactionFootprint from './TransactionFootprint'
import { useMarketMetadata } from '@context/MarketMetadata'
import { paidJobCost } from '@utils/paidCompute'
import { estimateSeconds } from './lib/jobSeconds'
import {
  getDemoComputeEnvs,
  isComputeDemo,
  setDemoSelected,
  useDemoSelected
} from './demoEnvs'

// [prototype] 論文の図 1・デモ用（2026-11-04）。本番には配らない。
// 資料ページの情報カードの下に、計算環境を見比べる表を置く（?demo=1 のときだけ）。
// 右の箱は幅が狭く表が入らないため、幅のある左の列に置いた。
// 行 = 環境、列 = 場所・費用・電力・水・炭素。各列で最も小さい値を太字にする。
// 算出できない値は 0 にせず「—」。行を押すと右の箱の選択も替わる（demoEnvs の共有）。
// 電力・PUE・WUE とその出どころのラベルは、表の下の詳しい枠で見せる。

const L = {
  heading: ['Compare compute environments', '計算環境を比べる'],
  env: ['Environment', '計算環境'],
  location: ['Location', '処理地'],
  cost: ['Cost', '費用'],
  energy: ['Electricity', '電力'],
  water: ['Water', '水'],
  carbon: ['Carbon', '炭素'],
  note: [
    'Estimates for this one job. Bold = lowest in the column. — = cannot be established. Select a row to see where each figure comes from.',
    'このジョブ 1 件あたりの見積もり。太字は列で最小。— は算出不可。行を選ぶと、各値の出どころが下に出ます。'
  ]
}

function num(v?: number): string {
  return v === undefined || !Number.isFinite(v) ? '—' : v.toPrecision(3)
}

function minOf(values: (number | undefined)[]): number | undefined {
  const known = values.filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v)
  )
  return known.length ? Math.min(...known) : undefined
}

// [prototype] 2026-11-27: 本物の計算環境が 2 つ以上あるとき(試験サイトの mdx と仮の場所 B)、
// 見本の表と同じ場所・同じ項目(論文の図 1)で、本物の環境を見比べる表を出す。
// 各環境の値は content/experiment/real-envs.json(trials.json と同じ形のダミーのデータ)。
// 計算は見本と同じ部品(computeTransaction)で、1 vCPU が最長時間動いた場合の上限の見積もり。
const R = {
  heading: ['Compare where to run', 'どこで計算するかを比べる'],
  note: [
    'Upper estimate for one job: 1 vCPU running for the maximum time (on a paid environment, the 5 minutes the portal orders and pays in advance). Bold = lowest in the column. — = cannot be established. Select a row to choose it in the order box and see where each figure comes from.',
    'ジョブ 1 件の上限の見積もり（1 vCPU が最長時間動いた場合。有料の環境では、ポータルが注文して先に預ける 5 分）。太字は列で最小。— は算出不可。行を選ぶと右の欄でも選ばれ、各値の出どころが下に出ます。'
  ],
  noData: ['no values registered', '値の登録なし'],
  costUnit: ['upper bound', '上限'],
  free: ['free', '無料']
}

function RealCompareTable(): ReactElement {
  const { asset } = useAsset()
  const selected = useDemoSelected()
  const { i18n } = useTranslation('common')
  const { approvedBaseTokens } = useMarketMetadata()
  const [envs, setEnvs] = useState<any[]>([])
  const endpoint =
    asset?.services?.[0]?.type === 'compute'
      ? asset.services[0].serviceEndpoint
      : undefined

  useEffect(() => {
    if (!endpoint) return
    let alive = true
    getComputeEnvironments(endpoint, asset.chainId).then((list) => {
      if (alive) setEnvs(Array.isArray(list) ? list : [])
    })
    return () => {
      alive = false
    }
  }, [endpoint, asset?.chainId])

  if (envs.length < 2) return null
  const ja = (i18n?.language || 'en').startsWith('ja')
  const i = ja ? 1 : 0

  const rows = envs.map((env) => {
    const seconds = estimateSeconds(env, env.maxJobDuration || 0)
    const entry = findRealEnv(env)
    const option = entry ? realOption(entry, seconds, 1) : undefined
    const f = option ? optionFootprint(option) : undefined
    // 2026-11-28: the cost is what the portal will lock at the node's price (paidJobCost, the
    // same number as the order box), not the fixed value in real-envs.json, which was 0 for
    // every env so the paid env also showed 0.
    const paid = paidJobCost(env)
    const cost = paid ? paid.maxAmount : 0
    const costUnit = paid
      ? approvedBaseTokens?.find(
          (tk) => tk.address.toLowerCase() === paid.fee.feeToken.toLowerCase()
        )?.symbol || 'token'
      : ''
    return {
      env,
      seconds,
      entry,
      option,
      cost,
      costUnit,
      energy: f?.facilityEnergy.value,
      water: f?.water.value,
      carbon: f?.carbon.value
    }
  })
  const min = {
    cost: minOf(rows.map((r) => r.cost)),
    energy: minOf(rows.map((r) => r.energy)),
    water: minOf(rows.map((r) => r.water)),
    carbon: minOf(rows.map((r) => r.carbon))
  }
  const cell = (v: number | undefined, m: number | undefined, s: string) => (
    <td
      className={`${styles.num} ${
        v !== undefined && v === m ? styles.min : ''
      }`}
    >
      {s}
    </td>
  )
  const current = rows.find((r) => r.env.id === selected)
  // Same text in the table and in the details below it
  const costText = (r: { cost: number; costUnit: string }) =>
    r.cost === 0
      ? R.free[i]
      : `≤ ${Number(r.cost.toPrecision(3))} ${r.costUnit}`

  return (
    <section className={styles.wrapper}>
      <h3 className={styles.heading}>{R.heading[i]}</h3>
      <p className={styles.note}>{REAL_ENVS_NOTICE[ja ? 'ja' : 'en']}</p>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{L.env[i]}</th>
            <th>{L.location[i]}</th>
            <th className={styles.num}>
              {L.cost[i]}
              <span className={styles.unit}>{R.costUnit[i]}</span>
            </th>
            <th className={styles.num}>
              {L.energy[i]}
              <span className={styles.unit}>kWh</span>
            </th>
            <th className={styles.num}>
              {L.water[i]}
              <span className={styles.unit}>L</span>
            </th>
            <th className={styles.num}>
              {L.carbon[i]}
              <span className={styles.unit}>gCO2e</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isSelected = r.env.id === selected
            return (
              <tr
                key={r.env.id}
                className={isSelected ? styles.selected : ''}
                onClick={() => setDemoSelected(r.env.id)}
              >
                <td>
                  <label className={styles.envCell}>
                    <input
                      className={styles.radio}
                      type="radio"
                      name="real-compare"
                      checked={isSelected}
                      onChange={() => setDemoSelected(r.env.id)}
                    />
                    <span className={styles.name}>
                      {r.option?.provider || r.env.description}
                    </span>
                  </label>
                </td>
                <td className={styles.place}>
                  {r.option ? r.option.location[ja ? 'ja' : 'en'] : R.noData[i]}
                </td>
                {cell(r.cost, min.cost, costText(r))}
                {cell(r.energy, min.energy, num(r.energy))}
                {cell(r.water, min.water, num(r.water))}
                {cell(r.carbon, min.carbon, num(r.carbon))}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className={styles.note}>{R.note[i]}</p>
      {current?.option && (
        <TransactionFootprint
          option={current.option}
          dummy={current.entry.dummy}
          href={realReceiptHref(current.entry, current.seconds, 1)}
          costText={costText(current)}
        />
      )}
    </section>
  )
}

export default function CompareTable(): ReactElement {
  const router = useRouter()
  const selected = useDemoSelected()
  const { i18n } = useTranslation('common')
  if (!isComputeDemo(router.query)) return <RealCompareTable />

  const ja = (i18n?.language || 'en').startsWith('ja')
  const i = ja ? 1 : 0
  const envs = getDemoComputeEnvs() as {
    id: string
    trialOption: TrialOption
    sample: string
  }[]

  const rows = envs.map((env) => {
    const f = optionFootprint(env.trialOption)
    return {
      env,
      cost: env.trialOption.costUSD,
      energy: f.facilityEnergy.value,
      water: f.water.value,
      carbon: f.carbon.value
    }
  })
  const min = {
    cost: minOf(rows.map((r) => r.cost)),
    energy: minOf(rows.map((r) => r.energy)),
    water: minOf(rows.map((r) => r.water)),
    carbon: minOf(rows.map((r) => r.carbon))
  }
  const cell = (v: number | undefined, m: number | undefined, s: string) => (
    <td
      className={`${styles.num} ${
        v !== undefined && v === m ? styles.min : ''
      }`}
    >
      {s}
    </td>
  )
  const current = envs.find((e) => e.id === selected)

  return (
    <section className={styles.wrapper}>
      <h3 className={styles.heading}>{L.heading[i]}</h3>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{L.env[i]}</th>
            <th>{L.location[i]}</th>
            <th className={styles.num}>
              {L.cost[i]}
              <span className={styles.unit}>USD</span>
            </th>
            <th className={styles.num}>
              {L.energy[i]}
              <span className={styles.unit}>kWh</span>
            </th>
            <th className={styles.num}>
              {L.water[i]}
              <span className={styles.unit}>L</span>
            </th>
            <th className={styles.num}>
              {L.carbon[i]}
              <span className={styles.unit}>gCO2e</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ env, cost, energy, water, carbon }) => {
            const isSelected = env.id === selected
            return (
              <tr
                key={env.id}
                className={isSelected ? styles.selected : ''}
                onClick={() => setDemoSelected(env.id)}
              >
                <td>
                  <label className={styles.envCell}>
                    <input
                      className={styles.radio}
                      type="radio"
                      name="demo-compare"
                      checked={isSelected}
                      onChange={() => setDemoSelected(env.id)}
                    />
                    <span className={styles.name}>
                      {env.trialOption.provider}
                    </span>
                  </label>
                </td>
                <td className={styles.place}>
                  {env.trialOption.location[ja ? 'ja' : 'en']}
                </td>
                {cell(cost, min.cost, cost.toFixed(2))}
                {cell(energy, min.energy, num(energy))}
                {cell(water, min.water, num(water))}
                {cell(carbon, min.carbon, num(carbon))}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className={styles.note}>{L.note[i]}</p>
      {current && (
        <TransactionFootprint
          option={current.trialOption}
          sample={current.sample}
        />
      )}
    </section>
  )
}
