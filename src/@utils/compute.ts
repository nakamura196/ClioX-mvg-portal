import {
  Asset,
  ServiceComputeOptions,
  PublisherTrustedAlgorithm,
  getHash,
  LoggerInstance,
  ComputeAlgorithm,
  DDO,
  Service,
  ProviderInstance,
  ComputeEnvironment,
  ComputeJob
} from '@oceanprotocol/lib'
import { CancelToken } from 'axios'
import { gql } from 'urql'
import {
  queryMetadata,
  getFilterTerm,
  generateBaseQuery,
  getAssetsFromDids,
  getAsset
} from './aquarius'
import { fetchDataForMultipleChains } from './subgraph'
import { getServiceById, getServiceByName } from './ddo'
import { recallJobAlgorithm, recallJobDataset } from './jobAlgorithmMemory'
import { chains } from '../../chains.config'
import { SortTermOptions } from '../@types/aquarius/SearchQuery'
import { AssetSelectionAsset } from '@shared/FormInput/InputElement/AssetSelection'
import { transformAssetToAssetSelection } from './assetConvertor'
import { ComputeEditForm } from '../components/Asset/Edit/_types'
import { getFileDidInfo, isUsableProviderUrl } from './provider'
import { toast } from 'react-toastify'
import { safeErrorMessage } from './safeError'
import { fetchComputeJobsViaOceanNode, isLocalOceanNode } from './oceanNodeAuth'

const getComputeOrders = gql`
  query ComputeOrders($user: String!) {
    orders(
      orderBy: createdTimestamp
      orderDirection: desc
      where: { payer: $user }
    ) {
      id
      serviceIndex
      datatoken {
        address
      }
      tx
      createdTimestamp
    }
  }
`

const getComputeOrdersByDatatokenAddress = gql`
  query ComputeOrdersByDatatokenAddress(
    $user: String!
    $datatokenAddress: String!
  ) {
    orders(
      orderBy: createdTimestamp
      orderDirection: desc
      where: { payer: $user, datatoken: $datatokenAddress }
    ) {
      id
      serviceIndex
      datatoken {
        address
      }
      tx
      createdTimestamp
    }
  }
`

async function getAssetMetadata(
  queryDtList: string[],
  cancelToken: CancelToken,
  chainIds: number[]
): Promise<Asset[]> {
  const baseQueryparams = {
    chainIds,
    filters: [
      getFilterTerm('services.datatokenAddress', queryDtList),
      getFilterTerm('services.type', 'compute'),
      getFilterTerm('metadata.type', 'dataset')
    ],
    ignorePurgatory: true
  } as BaseQueryParams
  const query = generateBaseQuery(baseQueryparams)
  const result = await queryMetadata(query, cancelToken)
  return result?.results
}

export async function isOrderable(
  asset: Asset | DDO,
  serviceId: string,
  algorithm: ComputeAlgorithm,
  algorithmDDO: Asset | DDO
): Promise<boolean> {
  const datasetService: Service = getServiceById(asset, serviceId)
  if (!datasetService) return false

  if (datasetService.type === 'compute') {
    if (algorithm.meta) {
      // check if raw algo is allowed
      if (datasetService.compute.allowRawAlgorithm) return true
      LoggerInstance.error('ERROR: This service does not allow raw algorithm')
      return false
    }
    if (algorithm.documentId) {
      const algoService: Service = getServiceById(
        algorithmDDO,
        algorithm.serviceId
      )
      if (algoService && algoService.type === 'compute') {
        if (algoService.serviceEndpoint !== datasetService.serviceEndpoint) {
          this.logger.error(
            'ERROR: Both assets with compute service are not served by the same provider'
          )
          return false
        }
      }
    }
  }
  return true
}

export function getValidUntilTime(
  computeEnvMaxJobDuration: number,
  datasetTimeout?: number,
  algorithmTimeout?: number
) {
  const inputValues = []
  computeEnvMaxJobDuration && inputValues.push(computeEnvMaxJobDuration)
  datasetTimeout && inputValues.push(datasetTimeout)
  algorithmTimeout && inputValues.push(algorithmTimeout)

  const minValue = Math.min(...inputValues)
  const mytime = new Date()
  mytime.setMinutes(mytime.getMinutes() + Math.floor(minValue / 60))
  return Math.floor(mytime.getTime() / 1000)
}

export async function getComputeEnvironment(
  asset: Asset
): Promise<ComputeEnvironment> {
  if (asset?.services[0]?.type !== 'compute') return null
  // [local patch] 届かない提供サーバ（ipfs:// や登録者の手元の Node）には問い合わせない
  if (!isUsableProviderUrl(asset.services[0].serviceEndpoint)) return null
  try {
    const computeEnvs = await ProviderInstance.getComputeEnvironments(
      asset.services[0].serviceEndpoint
    )
    const computeEnv = Array.isArray(computeEnvs)
      ? computeEnvs[0]
      : computeEnvs[asset.chainId][0]

    if (!computeEnv) return null
    return computeEnv
  } catch (e) {
    const message = safeErrorMessage(e.message)
    LoggerInstance.error(
      '[Compute to Data] Fetch compute environment:',
      message
    )
    toast.error(message)
  }
}

export function getQueryString(
  trustedAlgorithmList: PublisherTrustedAlgorithm[],
  trustedPublishersList: string[],
  chainId?: number
): SearchQuery {
  const algorithmDidList = trustedAlgorithmList?.map((x) => x.did)

  const baseParams = {
    chainIds: [chainId],
    sort: { sortBy: SortTermOptions.Created },
    filters: [getFilterTerm('metadata.type', 'algorithm')],
    esPaginationOptions: {
      size: 3000
    }
  } as BaseQueryParams
  // "*" means "any": ocean-cli and Ocean Node 4.x write
  // publisherTrustedAlgorithms [{ did: '*' }] and publisherTrustedAlgorithmPublishers
  // ['*'] for "allow all". Searching for the literal id "*" found nothing.
  algorithmDidList?.length > 0 &&
    !algorithmDidList.includes('*') &&
    baseParams.filters.push(getFilterTerm('_id', algorithmDidList))
  trustedPublishersList?.length > 0 &&
    !trustedPublishersList.includes('*') &&
    baseParams.filters.push(
      getFilterTerm(
        'nft.owner',
        trustedPublishersList.map((address) => address.toLowerCase())
      )
    )
  const query = generateBaseQuery(baseParams)

  return query
}

export async function getAlgorithmsForAsset(
  asset: Asset,
  token: CancelToken
): Promise<Asset[]> {
  const computeService: Service = getServiceByName(asset, 'compute')

  if (
    !computeService.compute ||
    (computeService.compute.publisherTrustedAlgorithms?.length === 0 &&
      computeService.compute.publisherTrustedAlgorithmPublishers?.length === 0)
  ) {
    return []
  }

  const gueryResults = await queryMetadata(
    getQueryString(
      computeService.compute.publisherTrustedAlgorithms,
      computeService.compute.publisherTrustedAlgorithmPublishers,
      asset.chainId
    ),
    token
  )
  const algorithms: Asset[] = gueryResults?.results
  return algorithms
}

export async function getAlgorithmAssetSelectionList(
  asset: Asset,
  algorithms: Asset[],
  accountId: string
): Promise<AssetSelectionAsset[]> {
  if (!algorithms || algorithms?.length === 0) return []

  const computeService: Service = getServiceByName(asset, 'compute')
  let algorithmSelectionList: AssetSelectionAsset[]
  if (!computeService.compute) {
    algorithmSelectionList = []
  } else {
    algorithmSelectionList = await transformAssetToAssetSelection(
      computeService?.serviceEndpoint,
      algorithms,
      accountId,
      []
    )
  }
  return algorithmSelectionList
}

async function getJobs(
  providerUrls: string[],
  accountId: string,
  assets: Asset[]
): Promise<ComputeJobMetaData[]> {
  const uniqueProviders = [...new Set(providerUrls)]
  const providersComputeJobsExtended: ComputeJobExtended[] = []
  const computeJobs: ComputeJobMetaData[] = []

  try {
    for (let i = 0; i < uniqueProviders.length; i++) {
      // Ocean Node 3.2.0 に対しては ocean.js 3.1.3 の computeStatus が空を返す。
      // 手元のノードには直接問い合わせる。
      const providerComputeJobs = (
        isLocalOceanNode(uniqueProviders[i])
          ? await fetchComputeJobsViaOceanNode(uniqueProviders[i], accountId)
          : await ProviderInstance.computeStatus(uniqueProviders[i], accountId)
      ) as ComputeJob[]

      providerComputeJobs.forEach((job) =>
        providersComputeJobsExtended.push({
          ...job,
          providerUrl: uniqueProviders[i]
        })
      )
    }

    if (providersComputeJobsExtended) {
      providersComputeJobsExtended.sort((a, b) => {
        if (a.dateCreated > b.dateCreated) {
          return -1
        }
        if (a.dateCreated < b.dateCreated) {
          return 1
        }
        return 0
      })

      providersComputeJobsExtended.forEach((job) => {
        // ComputeJob.inputDID は optional で、Ocean Node 3.2.0 のジョブには無い。
        // datatokens も Ocean Node 由来の文書では欠けることがある。
        const did = job.inputDID?.[0]
        const asset = assets.filter((x) => x.id === did)[0]
        if (asset) {
          const compJob: ComputeJobMetaData = {
            ...job,
            // ノードが algoDID を返さないと詳細画面が「(名称不明)」になる。
            // 投入時にポータル側で控えた値で補う（もう一方の組み立て箇所と対）。
            algoDID: job.algoDID ?? recallJobAlgorithm(job.jobId),
            assetName: asset.metadata?.name,
            assetDtSymbol: asset.datatokens?.[0]?.symbol,
            networkId: asset.chainId
          }
          computeJobs.push(compJob)
        }
      })
    }
  } catch (err) {
    const message = safeErrorMessage(err.message)
    LoggerInstance.error('[Compute to Data] Error:', message)
    toast.error(message)
  }
  return computeJobs
}

/**
 * in case multiple providers return the same computeJob, filter these duplicates
 * e.g. same instance listens on multiple domains
 */
export function filterForUniqueJobs(
  jobs: ComputeJobMetaData[],
  assets: Asset[]
): ComputeJobMetaData[] {
  return jobs.filter((job) => {
    const { inputDID, providerUrl } = job

    // compare providerUrl where the job status was accessed from
    // with the serviceEndpoint found in asset with first inputDID
    // inputDID は Ocean Node 3.2.0 のジョブには存在しないため optional で読む。
    const inputAsset = assets.find((asset) => asset.id === inputDID?.[0])
    return providerUrl === inputAsset?.services[0]?.serviceEndpoint
  })
}

/**
 * 自分で建てたノード（chains.config.js の isCustom）から、利用者の無償ジョブを集める。
 *
 * 無償ジョブはオンチェーンの注文を作らないので、注文から組み立てる本来の経路では
 * 1 件も出ない。さらに Ocean Node 4.2.0 は無償ジョブの inputDID / algoDID を null で
 * 返すため、投入時にブラウザで控えた値で補う（jobAlgorithmMemory.ts）。控えが無い
 * ジョブ（CLI や別のブラウザで流したもの）は DID が分からないまま返る。
 */
async function getJobsFromOwnNodes(
  chainIds: number[],
  accountId: string,
  cancelToken?: CancelToken
): Promise<ComputeJobMetaData[]> {
  const nodes = (chains as any[]).filter(
    (c) =>
      c?.isCustom &&
      chainIds.includes(c.chainId) &&
      c.providerUri &&
      isLocalOceanNode(c.providerUri)
  )
  const jobs: ComputeJobMetaData[] = []
  const names = new Map<string, string>()
  for (const node of nodes) {
    const found = await fetchComputeJobsViaOceanNode(
      node.providerUri,
      accountId
    )
    for (const job of found) {
      const datasetDid = job.inputDID?.[0] ?? recallJobDataset(job.jobId)
      if (datasetDid && !names.has(datasetDid)) {
        const ddo = await getAsset(datasetDid, cancelToken).catch(() => null)
        names.set(datasetDid, ddo?.metadata?.name ?? '')
      }
      jobs.push({
        ...job,
        inputDID: job.inputDID?.length
          ? job.inputDID
          : datasetDid
          ? [datasetDid]
          : [],
        algoDID: job.algoDID ?? recallJobAlgorithm(job.jobId),
        assetName: datasetDid ? names.get(datasetDid) : '',
        assetDtSymbol: '',
        networkId: node.chainId,
        providerUrl: node.providerUri
      })
    }
  }
  return jobs.sort((a, b) => (a.dateCreated > b.dateCreated ? -1 : 1))
}

export async function getComputeJobs(
  chainIds: number[],
  accountId: string,
  asset?: AssetExtended,
  cancelToken?: CancelToken
): Promise<ComputeResults> {
  if (!accountId) return
  const assetDTAddress = asset?.datatokens[0]?.address
  const computeResult: ComputeResults = {
    computeJobs: [],
    isLoaded: false
  }
  const variables = assetDTAddress
    ? {
        user: accountId.toLowerCase(),
        datatokenAddress: assetDTAddress.toLowerCase()
      }
    : {
        user: accountId.toLowerCase()
      }

  const results = await fetchDataForMultipleChains(
    assetDTAddress ? getComputeOrdersByDatatokenAddress : getComputeOrders,
    variables,
    assetDTAddress ? [asset?.chainId] : chainIds
  )

  let tokenOrders: TokenOrder[] = []
  results.map((result) =>
    result.orders.forEach((tokenOrder: TokenOrder) =>
      tokenOrders.push(tokenOrder)
    )
  )
  const ownEndpoint = asset?.services?.[0]?.serviceEndpoint
  // [local patch] 2026-11-28: paid jobs on Ocean Node 4.x do create orders, but the node's job
  // records carry no dataset DID (inputDID null), so the order-based path below drops every job
  // and the asset page showed none. For an asset on our own node, always ask the node directly.
  if (
    tokenOrders.length === 0 ||
    (asset && ownEndpoint && isLocalOceanNode(ownEndpoint))
  ) {
    // 【重要】ジョブ一覧を「オンチェーンの注文」から組み立てる前提が、
    // 無償実行（freeStartCompute）では成り立たない。無償ジョブは注文を
    // 一切作らないため、ここで打ち切ると実行済みのジョブが画面に出ない。
    // 手元のノードには直接問い合わせて補う。
    const endpoint = asset?.services?.[0]?.serviceEndpoint
    if (!asset) {
      // 資産を指定しない呼び出し（可視化・チャットボットのページ）。
      // 選んでいるネットワークのうち、自分で建てたノードに直接たずねる。
      computeResult.computeJobs = await getJobsFromOwnNodes(
        chainIds,
        accountId,
        cancelToken
      )
    } else if (endpoint && isLocalOceanNode(endpoint)) {
      const jobs = await fetchComputeJobsViaOceanNode(endpoint, accountId)
      computeResult.computeJobs = jobs.map((job) => ({
        ...job,
        // Ocean Node 3.2.0 のジョブには inputDID が無い。
        // 画面側（Results）はこれを使ってデータセットの Provider を引くので、
        // 無いまま渡すと job.inputDID[0] で落ちる。今見ている資産で補う。
        inputDID: job.inputDID?.length ? job.inputDID : [asset?.id],
        // ノードが algoDID を返さないと、詳細画面はアルゴリズム名を解決できず
        // 「(名称不明)」になる。投入時にポータル側で控えた値で補う。
        algoDID: job.algoDID ?? recallJobAlgorithm(job.jobId),
        assetName: asset?.metadata?.name,
        assetDtSymbol: asset?.datatokens?.[0]?.symbol,
        networkId: asset?.chainId,
        providerUrl: endpoint
      })) as ComputeJobMetaData[]
    }
    computeResult.isLoaded = true
    return computeResult
  }

  tokenOrders = tokenOrders.sort(
    (a, b) => b.createdTimestamp - a.createdTimestamp
  )

  const datatokenAddressList = tokenOrders.map(
    (tokenOrder: TokenOrder) => tokenOrder.datatoken.address
  )
  if (!datatokenAddressList) return

  const assets = await getAssetMetadata(
    datatokenAddressList,
    cancelToken,
    chainIds
  )

  const providerUrls: string[] = []
  assets.forEach((asset: Asset) =>
    providerUrls.push(asset.services[0].serviceEndpoint)
  )

  const allProviderJobs = await getJobs(providerUrls, accountId, assets)
  computeResult.computeJobs = filterForUniqueJobs(allProviderJobs, assets)
  if (!asset) {
    // 注文がある利用者でも、無償ジョブは注文に結び付かないので上では漏れる
    // （データセットの DID が分からず getJobs で落ちる）。自前ノードの分を足す。
    const seen = new Set(computeResult.computeJobs.map((j) => j.jobId))
    const own = await getJobsFromOwnNodes(chainIds, accountId, cancelToken)
    computeResult.computeJobs = computeResult.computeJobs.concat(
      own.filter((j) => !seen.has(j.jobId))
    )
  }

  computeResult.isLoaded = true

  return computeResult
}

export async function createTrustedAlgorithmList(
  selectedAlgorithms: string[], // list of DIDs,
  assetChainId: number,
  cancelToken: CancelToken
): Promise<PublisherTrustedAlgorithm[]> {
  const trustedAlgorithms: PublisherTrustedAlgorithm[] = []

  // Condition to prevent app from hitting Aquarius with empty DID list
  // when nothing is selected in the UI.
  if (!selectedAlgorithms || selectedAlgorithms.length === 0)
    return trustedAlgorithms

  const selectedAssets = await getAssetsFromDids(
    selectedAlgorithms,
    [assetChainId],
    cancelToken
  )

  if (!selectedAssets || selectedAssets.length === 0) return []

  for (const selectedAlgorithm of selectedAssets) {
    const filesChecksum = await getFileDidInfo(
      selectedAlgorithm?.id,
      selectedAlgorithm?.services?.[0].id,
      selectedAlgorithm?.services?.[0]?.serviceEndpoint,
      true
    )
    const containerChecksum =
      selectedAlgorithm.metadata.algorithm.container.entrypoint +
      selectedAlgorithm.metadata.algorithm.container.checksum
    const trustedAlgorithm = {
      did: selectedAlgorithm.id,
      containerSectionChecksum: getHash(containerChecksum),
      filesChecksum: filesChecksum?.[0]?.checksum
    }
    trustedAlgorithms.push(trustedAlgorithm)
  }
  return trustedAlgorithms
}

export async function transformComputeFormToServiceComputeOptions(
  values: ComputeEditForm,
  currentOptions: ServiceComputeOptions,
  assetChainId: number,
  cancelToken: CancelToken
): Promise<ServiceComputeOptions> {
  const publisherTrustedAlgorithms = values.allowAllPublishedAlgorithms
    ? null
    : await createTrustedAlgorithmList(
        values.publisherTrustedAlgorithms,
        assetChainId,
        cancelToken
      )

  // TODO: add support for selecting trusted publishers and transforming here.
  // This only deals with basics so we don't accidentially allow all accounts
  // to be trusted.
  const publisherTrustedAlgorithmPublishers: string[] = []

  const privacy: ServiceComputeOptions = {
    ...currentOptions,
    publisherTrustedAlgorithms,
    publisherTrustedAlgorithmPublishers
  }

  return privacy
}
