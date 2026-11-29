// [local patch] "Your Compute Jobs" on an asset page with Ocean Node 4.x paid jobs.
// Paid jobs create on-chain orders, but the node's job records have inputDID null.
// The order-based path matched jobs to assets by inputDID and dropped them all
// (2026-11-28: two finished paid jobs, empty list).
import { getComputeJobs } from './compute'
import { fetchDataForMultipleChains } from './subgraph'
import { fetchComputeJobsViaOceanNode } from './oceanNodeAuth'

jest.mock('./subgraph', () => ({ fetchDataForMultipleChains: jest.fn() }))
jest.mock('./oceanNodeAuth', () => ({
  fetchComputeJobsViaOceanNode: jest.fn(),
  isLocalOceanNode: (url: string) => url.includes('cliox-node.ldas.jp')
}))
jest.mock('./aquarius', () => ({
  getAssetsFromDids: jest.fn(),
  getAssetsFromDidList: jest.fn(),
  queryMetadata: jest.fn(),
  generateBaseQuery: jest.fn(),
  getFilterTerm: jest.fn()
}))
jest.mock('./jobAlgorithmMemory', () => ({
  recallJobAlgorithm: () => 'did:op:algo',
  recallJobDataset: () => undefined
}))

const NODE = 'https://cliox-node.ldas.jp'
const asset: any = {
  id: 'did:op:dataset',
  chainId: 11155111,
  metadata: { name: 'Kotenseki images' },
  datatokens: [{ address: '0xDT', symbol: 'DT-1' }],
  services: [{ type: 'compute', serviceEndpoint: NODE }]
}
// Shape of a paid job as Ocean Node 4.2.0 returns it
const paidJob = {
  jobId: 'job-1',
  owner: '0x6E43f56B211d537C6B19Dc89414FE9506f5532C3',
  inputDID: null,
  algoDID: null,
  did: null,
  isFree: false,
  statusText: 'Job finished',
  dateCreated: '1795884357.36',
  payment: { chainId: 11155111, token: '0xJPYC', lockTx: '0xlock' }
}

describe('getComputeJobs on an asset of our own node', () => {
  beforeEach(() => {
    ;(fetchComputeJobsViaOceanNode as jest.Mock).mockResolvedValue([paidJob])
  })

  it('lists a paid job even though it has an on-chain order and no inputDID', async () => {
    ;(fetchDataForMultipleChains as jest.Mock).mockResolvedValue([
      {
        orders: [
          { datatoken: { address: '0xdt' }, createdTimestamp: 1795884300 }
        ]
      }
    ])
    const res = await getComputeJobs([11155111], paidJob.owner, asset)
    expect(res.computeJobs.map((j) => j.jobId)).toEqual(['job-1'])
    expect(res.computeJobs[0].inputDID).toEqual(['did:op:dataset'])
    expect(res.computeJobs[0].assetName).toBe('Kotenseki images')
    expect(res.computeJobs[0].algoDID).toBe('did:op:algo')
  })

  it('still lists a free job (no order)', async () => {
    ;(fetchDataForMultipleChains as jest.Mock).mockResolvedValue([
      { orders: [] }
    ])
    const res = await getComputeJobs([11155111], paidJob.owner, asset)
    expect(res.computeJobs).toHaveLength(1)
  })
})
