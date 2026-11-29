// [local patch] The order box for a paid Ocean Node 4.x environment.
// 2026-11-28: with the paid JPYC environment selected, the box said both
// "You can order this Compute Job for free" and "up to 5 JPYC is held in escrow".
// These tests render the box with the node's real environments and check that a paid
// environment never reads as free, and that its amount is the one the table shows.
import { render, screen, waitFor } from '@testing-library/react'
import { Formik } from 'formik'
import {
  computeEnvsNode42,
  freeEnv,
  paidEnv
} from '../../../../../.jest/__fixtures__/computeEnvsNode42'
import { paidJobCost } from '@utils/paidCompute'

// Fixed objects: the component's effects depend on them, a new object per render loops.
const mockMarket = {
  approvedBaseTokens: [
    { address: '0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29', symbol: 'JPYC' }
  ],
  appConfig: { defaultTokenSymbol: 'OCEAN', marketFeeAddress: '0x0' }
}
const mockAutomation = { isAutomationEnabled: false }
const mockBalance = { balance: { native: {} } }
const mockAccount = { address: '0x05f1', isConnected: true }
const mockAssetValue = {
  asset: {
    chainId: 11155111,
    services: [{ type: 'compute', serviceEndpoint: 'https://node.example' }],
    accessDetails: { price: '0', isPurchasable: true },
    metadata: { type: 'dataset' },
    datatokens: [{ symbol: 'DT', address: '0xdt' }]
  },
  isAssetNetwork: true
}
jest.mock('@context/MarketMetadata', () => ({
  useMarketMetadata: () => mockMarket
}))
jest.mock('@context/Asset', () => ({
  useAsset: () => mockAssetValue
}))
jest.mock('../../../../@context/Automation/AutomationProvider', () => ({
  useAutomation: () => mockAutomation
}))
jest.mock('@hooks/useBalance', () => () => mockBalance)
jest.mock('@hooks/useNetworkMetadata', () => () => ({
  isSupportedOceanNetwork: true
}))
jest.mock('wagmi', () => ({
  ...jest.requireActual('wagmi'),
  useAccount: () => mockAccount
}))
jest.mock('@utils/accessDetailsAndPricing', () => ({
  getAccessDetails: jest.fn().mockResolvedValue({})
}))
// not what is tested here
jest.mock('../TermsAndConditionsCheckbox', () => () => null)
jest.mock('../ConsumerParameters', () => () => null)

// eslint-disable-next-line import/first
import { getAccessDetails } from '@utils/accessDetailsAndPricing'
// eslint-disable-next-line import/first
import FormStartCompute from './FormComputeDataset'

const algorithmAsset = {
  accessDetails: { price: '0', isPurchasable: true },
  services: [{ timeout: 0 }]
} as any

const ddoListAlgorithms = [
  {
    id: 'did:op:algo',
    chainId: 11155111,
    services: [{ datatokenAddress: '0xalgo', timeout: 0 }]
  }
] as any

async function renderBox(
  computeEnv: string,
  priced?: { datasetSymbol: string }
) {
  render(
    <Formik
      initialValues={{ algorithm: 'did:op:algo', computeEnv }}
      onSubmit={jest.fn()}
    >
      <FormStartCompute
        algorithms={[]}
        ddoListAlgorithms={ddoListAlgorithms}
        selectedAlgorithmAsset={algorithmAsset}
        setSelectedAlgorithm={jest.fn()}
        isLoading={false}
        isComputeButtonDisabled={false}
        hasPreviousOrder={!priced}
        datasetSymbol={priced?.datasetSymbol}
        algorithmSymbol={priced?.datasetSymbol}
        providerFeesSymbol={priced?.datasetSymbol}
        hasDatatoken={false}
        dtBalance="0"
        assetType="dataset"
        assetTimeout="Forever"
        computeEnvs={computeEnvsNode42}
        setSelectedComputeEnv={jest.fn()}
        stepText=""
        isConsumable
        consumableFeedback=""
        retry={false}
        license="Public Domain"
        providerFeeAmount="0"
      />
    </Formik>
  )
  // wait for the algorithm price lookup the box starts on mount
  await waitFor(() => expect(getAccessDetails).toHaveBeenCalled())
}

describe('order box with a paid environment', () => {
  it('states the escrow amount the table also shows (5 JPYC)', async () => {
    await renderBox(paidEnv.id)
    const amount = paidJobCost(paidEnv)?.maxAmount
    expect(amount).toBe(5)
    expect(document.body).toHaveTextContent(
      new RegExp(`Up to ${amount} JPYC is held in escrow`)
    )
  })

  it('does not say the job is free', async () => {
    await renderBox(paidEnv.id)
    expect(document.body).not.toHaveTextContent(/for free/i)
  })

  it('a free environment has no escrow line', async () => {
    await renderBox(freeEnv.id)
    expect(screen.queryByText(/held in escrow/)).not.toBeInTheDocument()
    // and still reads as free, so the check above is not passing on an empty box
    expect(document.body).toHaveTextContent(/for free/i)
  })
})

describe('order box with a priced dataset on a paid environment', () => {
  beforeEach(() => {
    mockAssetValue.asset.accessDetails = { price: '10', isPurchasable: true }
  })
  afterEach(() => {
    mockAssetValue.asset.accessDetails = { price: '0', isPurchasable: true }
  })

  it('shows the dataset price and the total with the escrow bound (10 + 5 = 15 JPYC)', async () => {
    await renderBox(paidEnv.id, { datasetSymbol: 'JPYC' })
    await waitFor(() =>
      expect(document.body).toHaveTextContent(
        /prices: 10 JPYC, paid to their publishers.*up to 15 JPYC in total/
      )
    )
  })

  it('a free dataset on the paid environment has no total line', async () => {
    mockAssetValue.asset.accessDetails = { price: '0', isPurchasable: true }
    await renderBox(paidEnv.id, { datasetSymbol: 'JPYC' })
    expect(document.body).not.toHaveTextContent(/in total/)
  })
})
