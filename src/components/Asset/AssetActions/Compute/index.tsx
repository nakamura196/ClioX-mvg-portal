import { useState, ReactElement, useEffect, useCallback } from 'react'
import {
  Asset,
  DDO,
  FileInfo,
  Datatoken,
  ProviderInstance,
  ComputeAsset,
  ZERO_ADDRESS,
  ComputeEnvironment,
  LoggerInstance,
  ComputeAlgorithm,
  ComputeOutput,
  ProviderComputeInitializeResults,
  unitsToAmount,
  ProviderFees,
  AssetPrice,
  UserCustomParameters,
  getErrorMessage
} from '@oceanprotocol/lib'
import { toast } from 'react-toastify'
import { useTranslation } from 'react-i18next'
import Price from '@shared/Price'
import FileIcon from '@shared/FileIcon'
import Alert from '@shared/atoms/Alert'
import { Formik } from 'formik'
import {
  ComputeDatasetForm,
  getComputeValidationSchema,
  getInitialValues
} from './_constants'
import FormStartComputeDataset from './FormComputeDataset'
import styles from './index.module.css'
import SuccessConfetti from '@shared/SuccessConfetti'
import { getServiceByName, secondsToString } from '@utils/ddo'
import {
  isOrderable,
  getAlgorithmAssetSelectionList,
  getAlgorithmsForAsset,
  getComputeJobs
} from '@utils/compute'
import { AssetSelectionAsset } from '@shared/FormInput/InputElement/AssetSelection'
import AlgorithmDatasetsListForCompute from './AlgorithmDatasetsListForCompute'
import ComputeHistory from './History'
import ComputeJobs from '../../../Profile/History/ComputeJobs'
import { useCancelToken } from '@hooks/useCancelToken'
import { Decimal } from 'decimal.js'
import { useAbortController } from '@hooks/useAbortController'
import {
  getAvailablePrice,
  getOrderPriceAndFees
} from '@utils/accessDetailsAndPricing'
import { handleComputeOrder } from '@utils/order'
import { getComputeFeedback } from '@utils/feedback'
import {
  getComputeEnvironments,
  initializeProviderForCompute
} from '@utils/provider'
import { useUserPreferences } from '@context/UserPreferences'
import { getDummySigner } from '@utils/wallet'
import { useRouter } from 'next/router'
import {
  DEMO_DEFAULT_ENV,
  demoEnvId,
  getDemoComputeEnvs,
  isComputeDemo
} from '@experiment/footprint/demoEnvs' // [prototype]
import useNetworkMetadata from '@hooks/useNetworkMetadata'
import { useAsset } from '@context/Asset'
import WhitelistIndicator from './WhitelistIndicator'
import { parseConsumerParameterValues } from '../ConsumerParameters'
import { useAutomation } from '../../../../@context/Automation/AutomationProvider'
import { Signer, ethers } from 'ethers'
import { useAccount } from 'wagmi'
import { useMarketMetadata } from '@context/MarketMetadata'
import { safeErrorMessage } from '../../../../@utils/safeError'
import { startFreeCompute, isFreeAsset } from '../../../../@utils/freeCompute'
import {
  isPaidComputeEnv,
  getPaidFeeTokens,
  buildPaidResourceRequest,
  paidJobDuration,
  paidPricePerMinute,
  initializePaidCompute,
  ensureEscrowReady,
  orderAssetForCompute,
  startPaidCompute,
  tokenInfo
} from '../../../../@utils/paidCompute' // [local patch]
import {
  rememberJobAlgorithm,
  rememberJobDataset
} from '../../../../@utils/jobAlgorithmMemory'

/**
 * 実行環境が提供している資源を、そのまま要求量に変換する。
 *
 * Ocean Node 3.2.0 の環境は resources: [{id, max, total}] を返す。
 * 画面には資源量を選ばせる UI が無いため、free 枠の上限（無ければ max）を
 * そのまま要求する。**特に gpu を要求しないと GPU がコンテナに渡らない。**
 */
function buildResourceRequest(
  env: any
): { id: string; amount: number }[] | undefined {
  const list = env?.free?.resources?.length
    ? env.free.resources
    : env?.resources
  if (!Array.isArray(list) || !list.length) return undefined
  const req = list
    .map((r: any) => ({ id: r?.id, amount: Number(r?.max ?? r?.total ?? 0) }))
    .filter((r: any) => r.id && Number.isFinite(r.amount) && r.amount > 0)
  return req.length ? req : undefined
}

const refreshInterval = 10000 // 10 sec.

export default function Compute({
  accountId,
  signer,
  asset,
  dtBalance,
  file,
  isAccountIdWhitelisted,
  fileIsLoading,
  consumableFeedback
}: {
  accountId: string
  signer: Signer
  asset: AssetExtended
  dtBalance: string
  file: FileInfo
  isAccountIdWhitelisted: boolean
  fileIsLoading?: boolean
  consumableFeedback?: string
}): ReactElement {
  const { t } = useTranslation('common')
  // [prototype] ?demo=1 のときだけ、計算環境を見本の 4 社に差し替える
  // （論文の図 1・デモ用。値は説明用のダミー）。本番には配らない。
  const router = useRouter()
  const isDemo = isComputeDemo(router.query)
  const demoPick =
    typeof router.query.env === 'string' ? router.query.env : DEMO_DEFAULT_ENV
  const { address } = useAccount()
  const { chainIds } = useUserPreferences()

  const {
    appConfig: { defaultTokenSymbol }
  } = useMarketMetadata()

  const newAbortController = useAbortController()
  const newCancelToken = useCancelToken()

  const [isOrdering, setIsOrdering] = useState(false)
  const [isOrdered, setIsOrdered] = useState(false)
  const [error, setError] = useState<string>()

  const [algorithmList, setAlgorithmList] = useState<AssetSelectionAsset[]>()
  const [ddoAlgorithmList, setDdoAlgorithmList] = useState<Asset[]>()
  const [selectedAlgorithmAsset, setSelectedAlgorithmAsset] =
    useState<AssetExtended>()
  const [hasAlgoAssetDatatoken, setHasAlgoAssetDatatoken] = useState<boolean>()
  const [algorithmDTBalance, setAlgorithmDTBalance] = useState<string>()

  const [validOrderTx, setValidOrderTx] = useState('')
  const [validAlgorithmOrderTx, setValidAlgorithmOrderTx] = useState('')

  const [isConsumablePrice, setIsConsumablePrice] = useState(true)
  const [isConsumableaAlgorithmPrice, setIsConsumableAlgorithmPrice] =
    useState(true)
  const [computeStatusText, setComputeStatusText] = useState('')
  const [computeEnvs, setComputeEnvs] = useState<ComputeEnvironment[]>()
  const [selectedComputeEnv, setSelectedComputeEnv] =
    useState<ComputeEnvironment>()
  const [initializedProviderResponse, setInitializedProviderResponse] =
    useState<ProviderComputeInitializeResults>()
  const [providerFeeAmount, setProviderFeeAmount] = useState<string>('0')
  const [providerFeesSymbol, setProviderFeesSymbol] =
    useState<string>(defaultTokenSymbol)
  const [computeValidUntil, setComputeValidUntil] = useState<string>('0')
  const [datasetOrderPriceAndFees, setDatasetOrderPriceAndFees] =
    useState<OrderPriceAndFees>()
  const [algoOrderPriceAndFees, setAlgoOrderPriceAndFees] =
    useState<OrderPriceAndFees>()
  const [isRequestingAlgoOrderPrice, setIsRequestingAlgoOrderPrice] =
    useState(false)
  const [refetchJobs, setRefetchJobs] = useState(false)
  const [isLoadingJobs, setIsLoadingJobs] = useState(false)
  const [jobs, setJobs] = useState<ComputeJobMetaData[]>([])
  const [retry, setRetry] = useState<boolean>(false)
  const { isSupportedOceanNetwork } = useNetworkMetadata()
  const { isAssetNetwork } = useAsset()
  const { autoWallet } = useAutomation()

  const price: AssetPrice = getAvailablePrice(asset)

  const hasDatatoken = Number(dtBalance) >= 1
  const isComputeButtonDisabled =
    isOrdering === true ||
    file === null ||
    (!validOrderTx && !hasDatatoken && !isConsumablePrice) ||
    (!validAlgorithmOrderTx &&
      !hasAlgoAssetDatatoken &&
      !isConsumableaAlgorithmPrice)

  const isUnsupportedPricing = asset?.accessDetails?.type === 'NOT_SUPPORTED'

  async function checkAssetDTBalance(asset: DDO) {
    if (!asset?.services[0].datatokenAddress) return
    const dummySigner = await getDummySigner(asset?.chainId)
    const datatokenInstance = new Datatoken(dummySigner)
    const dtBalance = await datatokenInstance.balance(
      asset?.services[0].datatokenAddress,
      accountId || ZERO_ADDRESS // if the user is not connected, we use ZERO_ADDRESS as accountId
    )

    setAlgorithmDTBalance(new Decimal(dtBalance).toString())
    const hasAlgoDt = Number(dtBalance) >= 1
    setHasAlgoAssetDatatoken(hasAlgoDt)
  }

  async function setComputeFees(
    providerData: ProviderComputeInitializeResults
  ): Promise<ProviderComputeInitializeResults> {
    if (asset.accessDetails.validProviderFees) {
      providerData.datasets[0].providerFee.providerFeeAmount = '0'
    }

    const providerFeeToken =
      providerData?.datasets?.[0]?.providerFee?.providerFeeToken
    const providerFeeAmount = asset.accessDetails.validProviderFees
      ? '0'
      : providerData?.datasets?.[0]?.providerFee?.providerFeeAmount
    const feeValidity = providerData?.datasets?.[0]?.providerFee?.validUntil

    const feeAmount = await unitsToAmount(
      !isSupportedOceanNetwork || !isAssetNetwork
        ? await getDummySigner(asset?.chainId)
        : signer,
      providerFeeToken,
      providerFeeAmount
    )
    setProviderFeeAmount(feeAmount)

    const datatoken = new Datatoken(await getDummySigner(asset?.chainId))
    setProviderFeesSymbol(await datatoken.getSymbol(providerFeeToken))

    const computeDuration = asset.accessDetails.validProviderFees
      ? asset.accessDetails.validProviderFees.validUntil
      : (parseInt(feeValidity) - Math.floor(Date.now() / 1000)).toString()
    setComputeValidUntil(computeDuration)

    return providerData
  }

  async function setAlgoPrice(algoProviderFees: ProviderFees) {
    if (
      selectedAlgorithmAsset?.accessDetails?.addressOrId !== ZERO_ADDRESS &&
      selectedAlgorithmAsset?.accessDetails?.type !== 'free' &&
      algoProviderFees
    ) {
      const algorithmOrderPriceAndFees = await getOrderPriceAndFees(
        selectedAlgorithmAsset,
        accountId || ZERO_ADDRESS,
        signer,
        algoProviderFees
      )
      if (!algorithmOrderPriceAndFees)
        throw new Error('Error setting algorithm price and fees!')

      setAlgoOrderPriceAndFees(algorithmOrderPriceAndFees)
    }
  }

  async function setDatasetPrice(datasetProviderFees: ProviderFees) {
    if (
      asset?.accessDetails?.addressOrId !== ZERO_ADDRESS &&
      asset?.accessDetails?.type !== 'free' &&
      datasetProviderFees
    ) {
      const datasetPriceAndFees = await getOrderPriceAndFees(
        asset,
        accountId || ZERO_ADDRESS,
        signer,
        datasetProviderFees
      )
      if (!datasetPriceAndFees)
        throw new Error('Error setting dataset price and fees!')

      setDatasetOrderPriceAndFees(datasetPriceAndFees)
    }
  }

  async function initPriceAndFees() {
    try {
      // 【無償資産では価格の初期化そのものが不要】
      // initializeProviderForCompute は Ocean Node 3.2.0 では payment(escrow) を
      // 必須とするため、無償の組み合わせでは必ず 400 になる。実行自体は
      // freeStartCompute に振り分けて成功するのに、アルゴリズムを選んだ時点で
      // このエラーが赤帯として出てしまい、失敗したように見えていた。
      // 支払いが無い以上、価格も手数料も算出するものが無いので手前で抜ける。
      if (isFreeAsset(asset) && isFreeAsset(selectedAlgorithmAsset)) {
        setIsConsumablePrice(true)
        setIsConsumableAlgorithmPrice(true)
        return
      }

      if (!selectedComputeEnv || !selectedComputeEnv.id)
        throw new Error(`Error getting compute environment!`)

      // [local patch] Paid environment on Ocean Node 4.x: the node's initializeCompute
      // needs the payment section, which startPaidJob sends. Here only the prices of the
      // priced assets are needed (exchange price + OPC fee), so ask the exchange directly.
      if (isPaidComputeEnv(selectedComputeEnv, asset.chainId)) {
        const noProviderFee = { providerFeeAmount: '0' } as ProviderFees
        await setDatasetPrice(noProviderFee)
        await setAlgoPrice(noProviderFee)
        return
      }

      const initializedProvider = await initializeProviderForCompute(
        asset,
        selectedAlgorithmAsset,
        accountId || ZERO_ADDRESS, // if the user is not connected, we use ZERO_ADDRESS as accountId
        selectedComputeEnv
      )

      if (
        !initializedProvider ||
        !initializedProvider?.datasets ||
        !initializedProvider?.algorithm
      )
        throw new Error(`Error initializing provider for the compute job!`)

      setComputeStatusText(
        getComputeFeedback(
          asset.accessDetails?.baseToken?.symbol,
          asset.accessDetails?.datatoken?.symbol,
          asset.metadata.type
        )[0]
      )

      await setDatasetPrice(initializedProvider?.datasets?.[0]?.providerFee)
      setComputeStatusText(
        getComputeFeedback(
          selectedAlgorithmAsset?.accessDetails?.baseToken?.symbol,
          selectedAlgorithmAsset?.accessDetails?.datatoken?.symbol,
          selectedAlgorithmAsset?.metadata?.type
        )[0]
      )

      await setAlgoPrice(initializedProvider?.algorithm?.providerFee)
      const sanitizedResponse = await setComputeFees(initializedProvider)
      setInitializedProviderResponse(sanitizedResponse)
    } catch (error) {
      setError(error.message)
      LoggerInstance.error(`[compute] ${error.message} `)
    }
  }

  useEffect(() => {
    if (!asset?.accessDetails || !accountId || isUnsupportedPricing) return

    setIsConsumablePrice(asset?.accessDetails?.isPurchasable)
    setValidOrderTx(asset?.accessDetails?.validOrderTx)
  }, [asset?.accessDetails, accountId, isUnsupportedPricing])

  useEffect(() => {
    if (!selectedAlgorithmAsset?.accessDetails || !selectedComputeEnv) return
    // 見本の環境はノードに存在しないので、価格の問い合わせをしない
    if (isDemo) return

    setIsRequestingAlgoOrderPrice(true)
    setIsConsumableAlgorithmPrice(
      selectedAlgorithmAsset?.accessDetails?.isPurchasable
    )
    setValidAlgorithmOrderTx(
      selectedAlgorithmAsset?.accessDetails?.validOrderTx
    )
    setAlgoOrderPriceAndFees(null)

    async function initSelectedAlgo() {
      await checkAssetDTBalance(selectedAlgorithmAsset)
      await initPriceAndFees()
      setIsRequestingAlgoOrderPrice(false)
    }

    initSelectedAlgo()
  }, [selectedAlgorithmAsset, accountId, selectedComputeEnv])

  useEffect(() => {
    if (!asset?.accessDetails || isUnsupportedPricing) return

    getAlgorithmsForAsset(asset, newCancelToken()).then((algorithmsAssets) => {
      setDdoAlgorithmList(algorithmsAssets)
      getAlgorithmAssetSelectionList(asset, algorithmsAssets, accountId).then(
        (algorithmSelectionList) => {
          setAlgorithmList(algorithmSelectionList)
        }
      )
    })
  }, [accountId, asset, isUnsupportedPricing])

  const initializeComputeEnvironment = useCallback(async () => {
    if (isDemo) {
      const demoEnvs = getDemoComputeEnvs() as ComputeEnvironment[]
      setComputeEnvs(demoEnvs)
      setSelectedComputeEnv(
        demoEnvs.find((env) => env.id === demoEnvId(demoPick)) || demoEnvs[0]
      )
      return
    }
    const computeEnvs = await getComputeEnvironments(
      asset.services[0].serviceEndpoint,
      asset.chainId
    )
    setComputeEnvs(computeEnvs || [])
  }, [asset, isDemo, demoPick])

  useEffect(() => {
    initializeComputeEnvironment()
  }, [initializeComputeEnvironment])

  const fetchJobs = useCallback(
    async (type: string) => {
      if (!chainIds || chainIds.length === 0 || !accountId) {
        return
      }

      try {
        type === 'init' && setIsLoadingJobs(true)
        const computeJobs = await getComputeJobs(
          [asset?.chainId] || chainIds,
          address,
          asset,
          newCancelToken()
        )
        if (autoWallet) {
          const autoComputeJobs = await getComputeJobs(
            [asset?.chainId] || chainIds,
            autoWallet?.address,
            asset,
            newCancelToken()
          )
          autoComputeJobs.computeJobs.forEach((job) => {
            computeJobs.computeJobs.push(job)
          })
        }
        setJobs(computeJobs.computeJobs)
        setIsLoadingJobs(!computeJobs.isLoaded)
      } catch (error) {
        LoggerInstance.error(error.message)
        setIsLoadingJobs(false)
      }
    },
    [address, accountId, asset, chainIds, autoWallet, newCancelToken]
  )

  useEffect(() => {
    fetchJobs('init')

    // init periodic refresh for jobs
    const balanceInterval = setInterval(
      () => fetchJobs('repeat'),
      refreshInterval
    )

    return () => {
      clearInterval(balanceInterval)
    }
  }, [refetchJobs])

  // Output errors in toast UI
  useEffect(() => {
    const newError = error
    if (!newError) return
    const errorMsg = newError + '. Please retry.'
    toast.error(errorMsg)
  }, [error])

  // [local patch] Paid compute through the Escrow contract (Ocean Node 4.x).
  async function startPaidJob(
    computeAlgorithm: ComputeAlgorithm,
    userCustomParameters: { dataServiceParams?: UserCustomParameters }
  ): Promise<void> {
    const env: any = selectedComputeEnv
    const providerUrl = asset.services[0].serviceEndpoint
    const fee = getPaidFeeTokens(env, asset.chainId)[0]
    const resources = buildPaidResourceRequest(env)
    const maxJobDuration = paidJobDuration(env)
    const algoMeta = selectedAlgorithmAsset?.metadata?.algorithm

    setComputeStatusText(t('compute.paidQuote'))
    const quote = await initializePaidCompute(providerUrl, {
      consumerAddress: accountId,
      environment: env.id,
      chainId: asset.chainId,
      token: fee.feeToken,
      maxJobDuration,
      resources,
      datasets: [{ documentId: asset.id, serviceId: asset.services[0].id }],
      algorithm: {
        documentId: computeAlgorithm.documentId,
        serviceId: computeAlgorithm.serviceId,
        meta: algoMeta
      }
    })
    const { symbol, decimals } = await tokenInfo(signer, fee.feeToken)
    const words = {
      symbol,
      amount: ethers.utils.formatUnits(quote.payment.amount, decimals),
      price: paidPricePerMinute(env, fee, resources),
      minutes: Math.ceil(maxJobDuration / 60)
    }
    LoggerInstance.log('[compute] paid quote', quote.payment)
    toast.info(t('compute.paidCost', words), { autoClose: 15000 })

    await ensureEscrowReady(signer, quote.payment, (step) =>
      setComputeStatusText(
        t(
          step === 'approve'
            ? 'compute.paidApprove'
            : step === 'deposit'
            ? 'compute.paidDeposit'
            : 'compute.paidAuthorize',
          words
        )
      )
    )

    setComputeStatusText(t('compute.paidOrder'))
    const algoTx = await orderAssetForCompute(
      signer,
      selectedAlgorithmAsset,
      quote.algorithm,
      env.consumerAddress
    )
    const datasetTx = await orderAssetForCompute(
      signer,
      asset,
      quote.datasets[0],
      env.consumerAddress
    )

    setComputeStatusText(t('compute.paidStart'))
    const response = await startPaidCompute(signer, providerUrl, {
      environment: env.id,
      chainId: asset.chainId,
      token: fee.feeToken,
      maxJobDuration,
      resources,
      datasets: [
        {
          documentId: asset.id,
          serviceId: asset.services[0].id,
          transferTxId: datasetTx,
          userdata: userCustomParameters?.dataServiceParams
        }
      ],
      algorithm: {
        ...(computeAlgorithm as any),
        transferTxId: algoTx,
        meta: algoMeta
      }
    })
    if (!response) throw new Error('Error starting compute job.')
    LoggerInstance.log('[compute] paid startCompute response:', response)
    rememberJobAlgorithm(response, selectedAlgorithmAsset?.id)
    rememberJobDataset(response, asset?.id)
    setIsOrdered(true)
    setRefetchJobs(!refetchJobs)
  }

  async function startJob(userCustomParameters: {
    dataServiceParams?: UserCustomParameters
    algoServiceParams?: UserCustomParameters
    algoParams?: UserCustomParameters
  }): Promise<void> {
    try {
      setIsOrdering(true)
      setIsOrdered(false)
      setError(undefined)
      const computeService = getServiceByName(asset, 'compute')
      const computeAlgorithm: ComputeAlgorithm = {
        documentId: selectedAlgorithmAsset.id,
        serviceId: selectedAlgorithmAsset.services[0].id,
        algocustomdata: userCustomParameters?.algoParams,
        userdata: userCustomParameters?.algoServiceParams
      }

      const allowed = await isOrderable(
        asset,
        computeService.id,
        computeAlgorithm,
        selectedAlgorithmAsset
      )
      LoggerInstance.log('[compute] Is dataset orderable?', allowed)
      if (!allowed)
        throw new Error(
          'Dataset is not orderable in combination with selected algorithm.'
        )

      // [local patch] Paid environment on Ocean Node 4.x: pay through the Escrow
      // contract (src/@utils/paidCompute.ts). Decided by the environment, not the
      // assets: a paid-only environment has no free section, so freeStartCompute
      // would be refused there.
      if (isPaidComputeEnv(selectedComputeEnv, asset.chainId)) {
        await startPaidJob(computeAlgorithm, userCustomParameters)
        return
      }

      // 【無償資産の経路】
      // データセットとアルゴリズムがどちらも無償（Dispenser）なら、
      // initializeCompute（payment / escrow 必須）を通さず、Ocean Node の
      // freeStartCompute へ直接投げる。注文も支払いも発生せず、認可は
      // 計算環境の free.access（アドレス列挙 / AccessList NFT）で行われる。
      if (
        isFreeAsset(asset) &&
        isFreeAsset(selectedAlgorithmAsset) &&
        selectedComputeEnv?.id
      ) {
        // 選んだ資産がアルゴリズムでない（コンテナ情報を持たない）場合、
        // ノードは "Unable to extract docker image null" で 500 を返す。
        // 何を選び間違えたのか分からないので、手前で止めて理由を出す。
        if (!selectedAlgorithmAsset?.metadata?.algorithm?.container?.image) {
          throw new Error(
            `選択された資産にコンテナ情報がありません（アルゴリズムではない可能性があります）: ${
              selectedAlgorithmAsset?.metadata?.name ||
              selectedAlgorithmAsset?.id
            }`
          )
        }
        LoggerInstance.log(
          '[compute] 無償資産のため freeStartCompute を使います'
        )
        setComputeStatusText(getComputeFeedback()[4])
        const freeResponse = await startFreeCompute(
          signer,
          asset.services[0].serviceEndpoint,
          {
            environment: selectedComputeEnv.id,
            // ノードは DDO を引かず algorithm.meta のコンテナ情報を直接読む
            // （getAlgorithmImage）。DDO の metadata.algorithm をそのまま渡す。
            algorithm: {
              ...(computeAlgorithm as any),
              meta: selectedAlgorithmAsset?.metadata?.algorithm
            },
            datasets: [
              {
                documentId: asset.id,
                serviceId: asset.services[0].id,
                userdata: userCustomParameters?.dataServiceParams
              }
            ],
            // 【重要】resources を渡さないと、その環境が GPU を持っていても
            // ノードは GPU 要求なしと判断し、HostConfig.DeviceRequests を
            // 組み立てない。結果、コンテナに GPU が渡らず、
            // アルゴリズムが nvidia-smi を使えない
            // （成果物が {"error":"nvidia-smi unavailable"} になる。2026-08-12 実測）。
            // 画面に資源量の入力欄が無いので、環境が提供する上限をそのまま要求する。
            resources: buildResourceRequest(selectedComputeEnv)
            // output は渡さない。ノードの validateOutput は「ECIES で暗号化した
            // JSON の hex 文字列」を期待しており（外部ストレージへのアップロード指定）、
            // オブジェクトを渡すと 400 になる。省略すれば成果物はノード内に残り、
            // computeResult から取得できる。
          }
        )
        if (!freeResponse) throw new Error('Error starting compute job.')
        LoggerInstance.log('[compute] freeStartCompute の応答:', freeResponse)
        // ノードはジョブ状態に algoDID を含めないことがある。選択時には判っている
        // ので、ここで控えておき、あとで一覧・詳細の表示に使う（表示の補助であって
        // 証拠ではない。詳細は jobAlgorithmMemory.ts の注記を参照）。
        rememberJobAlgorithm(freeResponse, selectedAlgorithmAsset?.id)
        rememberJobDataset(freeResponse, asset?.id)
        setIsOrdered(true)
        setRefetchJobs(!refetchJobs)
        return
      }

      await initPriceAndFees()

      setComputeStatusText(
        getComputeFeedback(
          selectedAlgorithmAsset.accessDetails.baseToken?.symbol,
          selectedAlgorithmAsset.accessDetails.datatoken?.symbol,
          selectedAlgorithmAsset.metadata.type
        )[selectedAlgorithmAsset.accessDetails?.type === 'fixed' ? 2 : 3]
      )

      const algorithmOrderTx = await handleComputeOrder(
        signer,
        selectedAlgorithmAsset,
        algoOrderPriceAndFees,
        accountId,
        initializedProviderResponse.algorithm,
        hasAlgoAssetDatatoken,
        selectedComputeEnv.consumerAddress
      )
      if (!algorithmOrderTx) throw new Error('Failed to order algorithm.')

      setComputeStatusText(
        getComputeFeedback(
          asset.accessDetails.baseToken?.symbol,
          asset.accessDetails.datatoken?.symbol,
          asset.metadata.type
        )[asset.accessDetails?.type === 'fixed' ? 2 : 3]
      )

      const datasetOrderTx = await handleComputeOrder(
        signer,
        asset,
        datasetOrderPriceAndFees,
        accountId,
        initializedProviderResponse.datasets[0],
        hasDatatoken,
        selectedComputeEnv.consumerAddress
      )
      if (!datasetOrderTx) throw new Error('Failed to order dataset.')

      LoggerInstance.log('[compute] Starting compute job.')
      const computeAsset: ComputeAsset = {
        documentId: asset.id,
        serviceId: asset.services[0].id,
        transferTxId: datasetOrderTx,
        userdata: userCustomParameters?.dataServiceParams
      }
      computeAlgorithm.transferTxId = algorithmOrderTx
      const output: ComputeOutput = {
        publishAlgorithmLog: true,
        publishOutput: true
      }
      setComputeStatusText(getComputeFeedback()[4])
      const response = await ProviderInstance.computeStart(
        asset.services[0].serviceEndpoint,
        signer,
        selectedComputeEnv?.id,
        computeAsset,
        computeAlgorithm,
        newAbortController(),
        null,
        output
      )
      if (!response) throw new Error('Error starting compute job.')

      LoggerInstance.log('[compute] Starting compute job response: ', response)
      rememberJobAlgorithm(response, selectedAlgorithmAsset?.id)
      rememberJobDataset(response, asset?.id)
      setIsOrdered(true)
      setRefetchJobs(!refetchJobs)
      initPriceAndFees()
    } catch (error) {
      const message = safeErrorMessage(error.message)
      LoggerInstance.error('[Compute] Error:', message)
      setError(message)
      setRetry(true)
    } finally {
      setIsOrdering(false)
    }
  }

  const onSubmit = async (values: ComputeDatasetForm) => {
    if (
      !values.algorithm ||
      !values.computeEnv ||
      !values.assetTermsAndConditions ||
      !values.portalTermsAndConditions
    )
      return

    const userCustomParameters = {
      dataServiceParams: parseConsumerParameterValues(
        values?.dataServiceParams,
        asset.services[0].consumerParameters
      ),
      algoServiceParams: parseConsumerParameterValues(
        values?.algoServiceParams,
        selectedAlgorithmAsset?.services[0].consumerParameters
      ),
      algoParams: parseConsumerParameterValues(
        values?.algoParams,
        selectedAlgorithmAsset?.metadata?.algorithm?.consumerParameters
      )
    }

    await startJob(userCustomParameters)
  }

  return (
    <>
      <div
        className={`${styles.info} ${
          isUnsupportedPricing ? styles.warning : null
        }`}
      >
        <FileIcon
          file={file}
          isAccountWhitelisted={isAccountIdWhitelisted}
          isLoading={fileIsLoading}
          small
        />
        {isUnsupportedPricing ? (
          <Alert text={t('asset.noPricingSchema')} state="info" />
        ) : (
          <Price
            price={price}
            orderPriceAndFees={datasetOrderPriceAndFees}
            size="large"
          />
        )}
      </div>

      {isUnsupportedPricing ? null : asset.metadata.type === 'algorithm' ? (
        <>
          {asset.services[0].type === 'compute' && (
            <Alert text={t('asset.privateAlgorithm')} state="info" />
          )}
          <AlgorithmDatasetsListForCompute
            algorithmDid={asset.id}
            asset={asset}
          />
        </>
      ) : (
        <Formik
          initialValues={getInitialValues(
            asset,
            selectedAlgorithmAsset,
            selectedComputeEnv,
            false, // intial assetTermsAndConditions checkbox always false
            false // intial portalTermsAndConditions checkbox always false
          )}
          validateOnMount
          validationSchema={getComputeValidationSchema(
            asset.services[0].consumerParameters,
            selectedAlgorithmAsset?.services[0].consumerParameters,
            selectedAlgorithmAsset?.metadata?.algorithm?.consumerParameters
          )}
          enableReinitialize
          onSubmit={onSubmit}
        >
          <FormStartComputeDataset
            algorithms={algorithmList}
            ddoListAlgorithms={ddoAlgorithmList}
            selectedAlgorithmAsset={selectedAlgorithmAsset}
            setSelectedAlgorithm={setSelectedAlgorithmAsset}
            isLoading={isOrdering || isRequestingAlgoOrderPrice}
            isComputeButtonDisabled={isComputeButtonDisabled}
            hasPreviousOrder={!!validOrderTx}
            hasDatatoken={hasDatatoken}
            dtBalance={dtBalance}
            assetType={asset?.metadata.type}
            assetTimeout={secondsToString(asset?.services[0].timeout)}
            hasPreviousOrderSelectedComputeAsset={!!validAlgorithmOrderTx}
            hasDatatokenSelectedComputeAsset={hasAlgoAssetDatatoken}
            isAccountIdWhitelisted={isAccountIdWhitelisted}
            datasetSymbol={
              asset?.accessDetails?.baseToken?.symbol || defaultTokenSymbol
            }
            algorithmSymbol={
              selectedAlgorithmAsset?.accessDetails?.baseToken?.symbol ||
              defaultTokenSymbol
            }
            providerFeesSymbol={providerFeesSymbol}
            dtSymbolSelectedComputeAsset={
              selectedAlgorithmAsset?.datatokens[0]?.symbol
            }
            dtBalanceSelectedComputeAsset={algorithmDTBalance}
            selectedComputeAssetType="algorithm"
            selectedComputeAssetTimeout={secondsToString(
              selectedAlgorithmAsset?.services[0]?.timeout
            )}
            computeEnvs={computeEnvs}
            setSelectedComputeEnv={setSelectedComputeEnv}
            // lazy comment when removing pricingStepText
            stepText={computeStatusText}
            isConsumable={isConsumablePrice}
            consumableFeedback={consumableFeedback}
            datasetOrderPriceAndFees={datasetOrderPriceAndFees}
            algoOrderPriceAndFees={algoOrderPriceAndFees}
            providerFeeAmount={providerFeeAmount}
            validUntil={computeValidUntil}
            retry={retry}
            license={asset?.metadata?.license}
          />
        </Formik>
      )}

      <footer className={styles.feedback}>
        {isOrdered && (
          <SuccessConfetti success={t('compute.jobStartedSuccess')} />
        )}
      </footer>
      {accountId && (
        <WhitelistIndicator
          accountId={accountId}
          isAccountIdWhitelisted={isAccountIdWhitelisted}
        />
      )}
      {accountId && asset?.accessDetails?.datatoken && (
        <ComputeHistory
          title={t('compute.yourComputeJobs')}
          refetchJobs={() => setRefetchJobs(!refetchJobs)}
        >
          <ComputeJobs
            minimal
            jobs={jobs}
            isLoading={isLoadingJobs}
            refetchJobs={() => setRefetchJobs(!refetchJobs)}
          />
        </ComputeHistory>
      )}
    </>
  )
}
