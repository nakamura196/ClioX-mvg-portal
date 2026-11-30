// [prototype] The "Income" tab for Profile → History (2026-11-30). Added last,
// so the upstream tab indexes (defaultTab=computeJobs → 2) stay the same.
// Title key profile.income in src/i18n/locales/{en,ja}.json.
import type { TFunction } from 'i18next'
import ProfileIncome from './ProfileIncome'

export function incomeTab(accountId: string, t: TFunction) {
  return {
    title: t('profile.income'),
    content: <ProfileIncome accountId={accountId} />
  }
}
