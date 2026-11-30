// [local patch] Job details placeholders follow the portal language. Not in upstream; see scripts/local-patches.txt.
import { render, screen } from '@testing-library/react'
import i18n from 'i18next'
import ja from '../../../../i18n/locales/ja.json'
import { Asset } from './Details'

// A job opened in another browser has no algorithm name or DID (the node often
// returns no algoDID). The placeholders must follow the portal's language.
describe('ComputeJobs Details Asset placeholders', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('shows English placeholders in English', () => {
    render(<Asset title={undefined} symbol={undefined} did={undefined} />)
    expect(screen.getByText('(Name unknown)')).toBeInTheDocument()
    expect(screen.getByText('(No DID)')).toBeInTheDocument()
    expect(screen.queryByText(/名称不明/)).not.toBeInTheDocument()
  })

  it('shows Japanese placeholders in Japanese', async () => {
    i18n.addResourceBundle('ja', 'common', ja, true, true)
    await i18n.changeLanguage('ja')
    render(<Asset title={undefined} symbol={undefined} did={undefined} />)
    expect(screen.getByText('(名称不明)')).toBeInTheDocument()
    expect(screen.getByText('(DID なし)')).toBeInTheDocument()
  })

  it('shows the real name and DID when known', () => {
    render(<Asset title="NDL Kotenseki OCR" symbol="" did="did:op:abc" />)
    expect(screen.getByText('NDL Kotenseki OCR')).toBeInTheDocument()
    expect(screen.getByText('did:op:abc')).toBeInTheDocument()
  })
})
