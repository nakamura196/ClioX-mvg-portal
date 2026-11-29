// [local patch] Environment list in the order box, with environments as Ocean Node 4.2.0
// returns them. 2026-11-28 two defects were found by hand that a test should have caught:
// clicking an environment's name selected nothing (label htmlFor did not match the radio id,
// upstream bug), and the paid environment's price must match what the rest of the page says.
import { fireEvent, render, screen } from '@testing-library/react'
import {
  computeEnvsNode42,
  freeEnv,
  paidEnv
} from '../../../../../../.jest/__fixtures__/computeEnvsNode42'
import { paidJobCost } from '@utils/paidCompute'

jest.mock('@context/MarketMetadata', () => ({
  useMarketMetadata: () => ({
    approvedBaseTokens: [
      {
        address: '0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29',
        symbol: 'JPYC'
      }
    ],
    appConfig: { defaultTokenSymbol: 'OCEAN' }
  })
}))

// eslint-disable-next-line import/first
import ComputeEnvSelectionTyped from '.'

// Formik passes name and onChange through to the radios; the component's type does not list them
const ComputeEnvSelection = ComputeEnvSelectionTyped as any

function setupList(): jest.Mock {
  const onChange = jest.fn()
  render(
    <ComputeEnvSelection
      computeEnvs={computeEnvsNode42}
      name="computeEnv"
      onChange={onChange}
    />
  )
  return onChange
}

describe('ComputeEnvSelection with Ocean Node 4.2 environments', () => {
  it('every label points at its own radio', () => {
    setupList()
    for (const env of computeEnvsNode42) {
      const label = screen.getByTitle(env.description)
      const radio = document.getElementById(label.getAttribute('for') as string)
      expect(radio).not.toBeNull()
      expect((radio as HTMLInputElement).value).toBe(env.id)
    }
  })

  it('clicking the name of the paid environment selects it', () => {
    const changed = setupList()
    fireEvent.click(screen.getByTitle(paidEnv.description))
    expect(changed).toHaveBeenCalled()
    expect(changed.mock.calls[0][0].target.value).toBe(paidEnv.id)
  })

  it('clicking the name of a free environment selects it', () => {
    const changed = setupList()
    fireEvent.click(screen.getByTitle(freeEnv.description))
    expect(changed.mock.calls[0][0].target.value).toBe(freeEnv.id)
  })

  it('shows the paid price per minute from the node, in the fee token', () => {
    setupList()
    const perMinute = paidJobCost(paidEnv)?.pricePerMinute
    expect(perMinute).toBe(1)
    expect(document.body).toHaveTextContent(/1\s*JPYC\s*\/\s*min/)
  })
})
