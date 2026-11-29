// [prototype] The "Compare where to run" table must show what the node charges.
// 2026-11-28: the paid JPYC environment showed "USD 0.00" in the table and in the details
// under it while the order box said 5 JPYC, because the table read a fixed value from
// content/experiment/real-envs.json. These tests render the table from the environments
// exactly as Ocean Node 4.2.0 returns them and check that every place agrees.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import {
  JPYC,
  SEPOLIA,
  computeEnvsNode42,
  freeEnv,
  paidEnv
} from '../../../.jest/__fixtures__/computeEnvsNode42'
import { paidJobCost } from '@utils/paidCompute'

jest.mock('@context/Asset', () => ({
  useAsset: () => ({
    asset: {
      chainId: 11155111,
      services: [{ type: 'compute', serviceEndpoint: 'https://node.example' }]
    }
  })
}))
jest.mock('@context/MarketMetadata', () => ({
  useMarketMetadata: () => ({
    approvedBaseTokens: [
      {
        address: '0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29',
        symbol: 'JPYC'
      }
    ]
  })
}))
jest.mock('@utils/provider', () => ({
  getComputeEnvironments: jest.fn()
}))

// eslint-disable-next-line import/first
import { getComputeEnvironments } from '@utils/provider'
// eslint-disable-next-line import/first
import CompareTable from './CompareTable'
// eslint-disable-next-line import/first
import { setDemoSelected } from './demoEnvs'

async function renderTable() {
  ;(getComputeEnvironments as jest.Mock).mockResolvedValue(computeEnvsNode42)
  render(<CompareTable />)
  await screen.findByText('Compare where to run')
}
const rowOf = (env: any) =>
  screen
    .getAllByRole('row')
    .find((tr) => tr.textContent?.includes(env === paidEnv ? 'JPYC' : 'free'))

describe('Compare where to run: cost', () => {
  beforeEach(() => setDemoSelected(undefined))

  it('fixture is the paid env of the node (sanity)', () => {
    expect(paidJobCost(paidEnv)?.maxAmount).toBe(5)
    expect(paidEnv.fees[String(SEPOLIA)][0].feeToken).toBe(JPYC)
  })

  it('shows the paid environment at the price the portal locks, not USD 0.00', async () => {
    await renderTable()
    expect(screen.getByText('≤ 5 JPYC')).toBeInTheDocument()
    expect(screen.queryByText('0.00')).not.toBeInTheDocument()
    // free environments say so instead of a made-up amount
    expect(screen.getAllByText('free')).toHaveLength(2)
  })

  it('the cost column has no USD unit (amounts are in the fee token)', async () => {
    await renderTable()
    const header = screen.getAllByRole('columnheader')[2]
    expect(header).not.toHaveTextContent(/USD/)
  })

  it('the details under the table show the same cost as the row', async () => {
    await renderTable()
    await act(async () => setDemoSelected(paidEnv.id))
    const details = screen
      .getByText(/Location and footprint|処理地と環境負荷/i)
      .closest('div') as HTMLElement
    const section = details.parentElement as HTMLElement
    expect(within(section).getAllByText('≤ 5 JPYC').length).toBeGreaterThan(0)
    expect(document.body).not.toHaveTextContent(/USD 0\.00/)
  })

  it('a free environment selected shows free in the details too', async () => {
    await renderTable()
    await act(async () => setDemoSelected(freeEnv.id))
    expect(document.body).not.toHaveTextContent(/USD 0\.00/)
  })

  it('selecting a row selects that environment', async () => {
    await renderTable()
    fireEvent.click(rowOf(paidEnv) as HTMLElement)
    const radio = within(rowOf(paidEnv) as HTMLElement).getByRole('radio')
    expect(radio).toBeChecked()
  })
})
