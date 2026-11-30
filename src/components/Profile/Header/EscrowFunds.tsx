// [local patch] Ocean Node 4.x paid compute: the escrow balance on the profile, with a button
// for the profile's own wallet to take back what is available. Not in upstream; see
// scripts/local-patches.txt. Logic and tests: src/@utils/escrowFunds.ts.
// Public chain records, so the amounts are shown on anyone's profile (like the green reward line).
import { ReactElement, useCallback, useEffect, useState } from 'react'
import { ethers } from 'ethers'
import { useTranslation } from 'react-i18next'
import { useAccount, useNetwork, useSigner, useSwitchNetwork } from 'wagmi'
import { getOceanConfig } from '@utils/ocean'
import {
  EscrowFundsRow,
  canWithdraw,
  escrowFor,
  readEscrowFunds,
  withdrawEscrow
} from '@utils/escrowFunds'
import styles from './EscrowFunds.module.css'

const CHAIN_ID = 11155111
const EXPLORER = 'https://eth-sepolia.blockscout.com'

type Status =
  | { kind: 'busy' }
  | { kind: 'done'; hash: string }
  | { kind: 'error'; text: string }

export default function EscrowFunds({
  accountId
}: {
  accountId: string
}): ReactElement {
  const { t } = useTranslation('common')
  const { address } = useAccount()
  const { chain } = useNetwork()
  const { switchNetwork } = useSwitchNetwork({ chainId: CHAIN_ID })
  const { data: signer } = useSigner()
  const [rows, setRows] = useState<EscrowFundsRow[]>([])
  const [status, setStatus] = useState<Status>()

  const load = useCallback(async () => {
    if (!ethers.utils.isAddress(accountId || '')) return []
    const provider = new ethers.providers.JsonRpcProvider(
      getOceanConfig(CHAIN_ID).nodeUri
    )
    return readEscrowFunds(provider, CHAIN_ID, accountId)
  }, [accountId])

  useEffect(() => {
    let live = true
    load()
      .then((r) => live && setRows(r))
      .catch(() => live && setRows([]))
    return () => {
      live = false
    }
  }, [load])

  async function withdraw(token: string) {
    if (!signer) return
    setStatus({ kind: 'busy' })
    try {
      const hash = await withdrawEscrow(signer, CHAIN_ID, token)
      setStatus({ kind: 'done', hash })
      setRows(await load())
    } catch (e) {
      const err = e as { reason?: string; message?: string }
      setStatus({ kind: 'error', text: err.reason || err.message || String(e) })
    }
  }

  // Shown only when the address has something in the escrow.
  if (rows.length === 0 && status?.kind !== 'done') return null
  const escrow = escrowFor(CHAIN_ID)?.escrow
  return (
    <div className={styles.box}>
      <p className={styles.line}>
        <strong>{t('profile.escrow.title')}</strong>
        {rows.map((r) => (
          <span key={r.token}>
            {t('profile.escrow.available', {
              amount: r.available,
              symbol: r.symbol
            })}
            {Number(r.locked) > 0 &&
              ` · ${t('profile.escrow.locked', {
                amount: r.locked,
                symbol: r.symbol
              })}`}
          </span>
        ))}
        {escrow && (
          <a
            href={`${EXPLORER}/address/${escrow}`}
            target="_blank"
            rel="noreferrer"
          >
            {t('profile.escrow.records')}
          </a>
        )}
      </p>
      {rows.some((r) => canWithdraw(r, address, accountId)) && (
        <>
          <p className={styles.explain}>{t('profile.escrow.explain')}</p>
          {rows
            .filter((r) => canWithdraw(r, address, accountId))
            .map((r) =>
              chain?.id !== CHAIN_ID ? (
                <button
                  key={r.token}
                  type="button"
                  className={styles.button}
                  onClick={() => switchNetwork?.()}
                >
                  {t('profile.escrow.switch')}
                </button>
              ) : (
                <button
                  key={r.token}
                  type="button"
                  className={styles.button}
                  disabled={status?.kind === 'busy' || !signer}
                  onClick={() => withdraw(r.token)}
                >
                  {t('profile.escrow.withdraw', {
                    amount: r.available,
                    symbol: r.symbol
                  })}
                </button>
              )
            )}
        </>
      )}
      {status?.kind === 'busy' && (
        <p className={styles.explain}>{t('profile.escrow.sending')}</p>
      )}
      {status?.kind === 'done' && (
        <p className={styles.explain}>
          {t('profile.escrow.done')}{' '}
          <a
            href={`${EXPLORER}/tx/${status.hash}`}
            target="_blank"
            rel="noreferrer"
          >
            {status.hash.slice(0, 10)}…
          </a>
        </p>
      )}
      {status?.kind === 'error' && (
        <p className={styles.error}>{status.text}</p>
      )}
    </div>
  )
}
