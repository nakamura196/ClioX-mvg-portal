import { ReactElement, useEffect, useMemo, useState } from 'react'
import styles from './FormComputeDataset.module.css'
import { Field, Form, FormikContextType, useFormikContext } from 'formik'
import Input from '@shared/FormInput'
import { AssetSelectionAsset } from '@shared/FormInput/InputElement/AssetSelection'
import { compareAsBN } from '@utils/numbers'
import ButtonBuy from '../ButtonBuy'
import PriceOutput from './PriceOutput'
import { useAsset } from '@context/Asset'
import contentEn from '../../../../../content/pages/startComputeDataset.json'
import contentJa from '../../../../../content/pages/startComputeDataset.ja.json'
import { useArchivistContent } from '@experiment/archivist/context' // [prototype]
import { Asset, ComputeEnvironment, ZERO_ADDRESS } from '@oceanprotocol/lib'
import { getAccessDetails } from '@utils/accessDetailsAndPricing'
import { getApprovedTokenBalanceFromSymbol } from '@utils/wallet'
import { MAX_DECIMALS } from '@utils/constants'
import Decimal from 'decimal.js'
import { useAccount } from 'wagmi'
import useBalance from '@hooks/useBalance'
import useNetworkMetadata from '@hooks/useNetworkMetadata'
import ConsumerParameters from '../ConsumerParameters'
import { ComputeDatasetForm } from './_constants'
import { useAutomation } from '../../../../@context/Automation/AutomationProvider'
import TermsAndConditionsCheckbox from '../TermsAndConditionsCheckbox'
import { useMarketMetadata } from '@context/MarketMetadata'
import { useDemoSelected } from '@experiment/footprint/demoEnvs' // [prototype]
import { addToTotals, paidJobCost } from '@utils/paidCompute' // [local patch]
import { useTranslation } from 'react-i18next'

export default function FormStartCompute({
  algorithms,
  ddoListAlgorithms,
  selectedAlgorithmAsset,
  setSelectedAlgorithm,
  isLoading,
  isComputeButtonDisabled,
  hasPreviousOrder,
  hasDatatoken,
  dtBalance,
  assetType,
  assetTimeout,
  hasPreviousOrderSelectedComputeAsset,
  hasDatatokenSelectedComputeAsset,
  isAccountIdWhitelisted,
  datasetSymbol,
  algorithmSymbol,
  providerFeesSymbol,
  dtSymbolSelectedComputeAsset,
  dtBalanceSelectedComputeAsset,
  selectedComputeAssetType,
  selectedComputeAssetTimeout,
  computeEnvs,
  setSelectedComputeEnv,
  stepText,
  isConsumable,
  consumableFeedback,
  datasetOrderPriceAndFees,
  algoOrderPriceAndFees,
  providerFeeAmount,
  validUntil,
  retry,
  license
}: {
  algorithms: AssetSelectionAsset[]
  ddoListAlgorithms: Asset[]
  selectedAlgorithmAsset: AssetExtended
  setSelectedAlgorithm: React.Dispatch<React.SetStateAction<AssetExtended>>
  isLoading: boolean
  isComputeButtonDisabled: boolean
  hasPreviousOrder: boolean
  hasDatatoken: boolean
  dtBalance: string
  assetType: string
  assetTimeout: string
  hasPreviousOrderSelectedComputeAsset?: boolean
  hasDatatokenSelectedComputeAsset?: boolean
  isAccountIdWhitelisted?: boolean
  datasetSymbol?: string
  algorithmSymbol?: string
  providerFeesSymbol?: string
  dtSymbolSelectedComputeAsset?: string
  dtBalanceSelectedComputeAsset?: string
  selectedComputeAssetType?: string
  selectedComputeAssetTimeout?: string
  computeEnvs: ComputeEnvironment[]
  setSelectedComputeEnv: React.Dispatch<
    React.SetStateAction<ComputeEnvironment>
  >
  stepText: string
  isConsumable: boolean
  consumableFeedback: string
  datasetOrderPriceAndFees?: OrderPriceAndFees
  algoOrderPriceAndFees?: OrderPriceAndFees
  providerFeeAmount?: string
  validUntil?: string
  retry: boolean
  license: string
}): ReactElement {
  const content = useArchivistContent(
    contentEn,
    contentJa,
    'startComputeDataset'
  )
  const { address: accountId, isConnected } = useAccount()
  const { balance } = useBalance()
  const {
    isAutomationEnabled,
    autoWallet,
    balance: automationBalance
  } = useAutomation()
  const { isSupportedOceanNetwork } = useNetworkMetadata()
  const {
    isValid,
    setFieldValue,
    values
  }: FormikContextType<ComputeDatasetForm> = useFormikContext()
  const { asset, isAssetNetwork } = useAsset()

  const { appConfig, approvedBaseTokens } = useMarketMetadata()
  const { t } = useTranslation('common')

  // [local patch] price line for a paid environment (Ocean Node 4.x `fees`)
  const selectedEnv: any = computeEnvs?.find(
    (env) => env.id === values.computeEnv
  )
  const paidCost = paidJobCost(selectedEnv)
  const paidSymbol = paidCost
    ? approvedBaseTokens?.find(
        (token) =>
          token.address?.toLowerCase() === paidCost.fee.feeToken.toLowerCase()
      )?.symbol || 'token'
    : undefined
  const paidEnvSummary = paidCost
    ? t('compute.paidSummary', {
        price: paidCost.pricePerMinute,
        minutes: paidCost.minutes,
        amount: paidCost.maxAmount,
        symbol: paidSymbol
      })
    : undefined

  const [datasetOrderPrice, setDatasetOrderPrice] = useState(
    asset?.accessDetails?.price
  )
  const [algoOrderPrice, setAlgoOrderPrice] = useState(
    selectedAlgorithmAsset?.accessDetails?.price
  )
  const [totalPrices, setTotalPrices] = useState([])
  const [isBalanceSufficient, setIsBalanceSufficient] = useState<boolean>(true)

  function getAlgorithmAsset(algorithmId: string): Asset {
    let assetDdo = null
    ddoListAlgorithms.forEach((ddo: Asset) => {
      if (ddo.id === algorithmId) assetDdo = ddo
    })
    return assetDdo
  }

  // Pre-select computeEnv and/or algo if there is only one available option
  useEffect(() => {
    if (computeEnvs?.length === 1 && !values.computeEnv) {
      const { id } = computeEnvs[0]
      setFieldValue('computeEnv', id, true)
    }
    if (
      algorithms?.length === 1 &&
      !values.algorithm &&
      algorithms?.[0]?.isAccountIdWhitelisted
    ) {
      const { did } = algorithms[0]
      setFieldValue('algorithm', did, true)
    }
  }, [
    algorithms,
    computeEnvs,
    setFieldValue,
    setSelectedComputeEnv,
    values.algorithm,
    values.computeEnv
  ])

  useEffect(() => {
    if (!values.algorithm || !isConsumable) return

    async function fetchAlgorithmAssetExtended() {
      const algorithmAsset = getAlgorithmAsset(values.algorithm)
      const accessDetails = await getAccessDetails(
        algorithmAsset.chainId,
        algorithmAsset.services[0].datatokenAddress,
        algorithmAsset.services[0].timeout,
        accountId || ZERO_ADDRESS // if user is not connected, use ZERO_ADDRESS as accountId
      )
      const extendedAlgoAsset: AssetExtended = {
        ...algorithmAsset,
        accessDetails
      }
      setSelectedAlgorithm(extendedAlgoAsset)
    }
    fetchAlgorithmAssetExtended()
  }, [values.algorithm, accountId, isConsumable])

  // [prototype] 情報カードの下の比較表（?demo=1）で行を選んだら、この欄の選択も替える
  // 表の側が変わったときだけ動かす（右の欄で選び直したときに表の古い値で戻さない）
  const demoSelected = useDemoSelected()
  useEffect(() => {
    if (!demoSelected) return
    if (!computeEnvs?.some((env) => env.id === demoSelected)) return
    setFieldValue('computeEnv', demoSelected, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoSelected])

  useEffect(() => {
    if (!values.computeEnv) return
    setSelectedComputeEnv(
      computeEnvs.find((env) => env.id === values.computeEnv)
    )
  }, [computeEnvs, setSelectedComputeEnv, values.computeEnv])

  //
  // Set price for calculation output
  //
  useEffect(() => {
    if (!asset?.accessDetails || !selectedAlgorithmAsset?.accessDetails) return

    setDatasetOrderPrice(
      datasetOrderPriceAndFees?.price || asset.accessDetails.price
    )
    setAlgoOrderPrice(
      algoOrderPriceAndFees?.price ||
        selectedAlgorithmAsset?.accessDetails.price
    )
    const totalPrices: totalPriceMap[] = []
    const priceDataset =
      !datasetOrderPrice || hasPreviousOrder || hasDatatoken
        ? new Decimal(0)
        : new Decimal(datasetOrderPrice).toDecimalPlaces(MAX_DECIMALS)
    const priceAlgo =
      !algoOrderPrice ||
      hasPreviousOrderSelectedComputeAsset ||
      hasDatatokenSelectedComputeAsset
        ? new Decimal(0)
        : new Decimal(algoOrderPrice).toDecimalPlaces(MAX_DECIMALS)
    const providerFees = providerFeeAmount
      ? new Decimal(providerFeeAmount).toDecimalPlaces(MAX_DECIMALS)
      : new Decimal(0)

    if (algorithmSymbol === providerFeesSymbol) {
      let sum = providerFees.add(priceAlgo)
      totalPrices.push({
        value: sum.toDecimalPlaces(MAX_DECIMALS).toString(),
        symbol: algorithmSymbol
      })
      if (algorithmSymbol === datasetSymbol) {
        sum = sum.add(priceDataset)
        totalPrices[0].value = sum.toDecimalPlaces(MAX_DECIMALS).toString()
      } else {
        totalPrices.push({
          value: priceDataset.toDecimalPlaces(MAX_DECIMALS).toString(),
          symbol: datasetSymbol
        })
      }
    } else {
      if (datasetSymbol === providerFeesSymbol) {
        const sum = providerFees.add(priceDataset)
        totalPrices.push({
          value: sum.toDecimalPlaces(MAX_DECIMALS).toString(),
          symbol: datasetSymbol
        })
        totalPrices.push({
          value: priceAlgo.toDecimalPlaces(MAX_DECIMALS).toString(),
          symbol: algorithmSymbol
        })
      } else if (datasetSymbol === algorithmSymbol) {
        const sum = priceAlgo.add(priceDataset)
        totalPrices.push({
          value: sum.toDecimalPlaces(MAX_DECIMALS).toString(),
          symbol: algorithmSymbol
        })
        totalPrices.push({
          value: providerFees.toDecimalPlaces(MAX_DECIMALS).toString(),
          symbol: providerFeesSymbol
        })
      } else {
        totalPrices.push({
          value: priceDataset.toDecimalPlaces(MAX_DECIMALS).toString(),
          symbol: datasetSymbol
        })
        totalPrices.push({
          value: providerFees.toDecimalPlaces(MAX_DECIMALS).toString(),
          symbol: providerFeesSymbol
        })
        totalPrices.push({
          value: priceAlgo.toDecimalPlaces(MAX_DECIMALS).toString(),
          symbol: algorithmSymbol
        })
      }
    }
    setTotalPrices(totalPrices)
  }, [
    asset,
    hasPreviousOrder,
    hasDatatoken,
    hasPreviousOrderSelectedComputeAsset,
    hasDatatokenSelectedComputeAsset,
    datasetOrderPriceAndFees,
    algoOrderPriceAndFees,
    providerFeeAmount,
    isAssetNetwork,
    selectedAlgorithmAsset?.accessDetails,
    datasetOrderPrice,
    algoOrderPrice,
    algorithmSymbol,
    datasetSymbol,
    providerFeesSymbol
  ])

  // [local patch] On a paid environment the wallet needs the asset prices (to their
  // publishers) and the escrow upper bound (to the node). The balance check uses both.
  const totalsToPay = useMemo(
    () =>
      paidCost
        ? addToTotals(totalPrices, paidCost.maxAmount, paidSymbol)
        : totalPrices,
    [totalPrices, paidCost?.maxAmount, paidSymbol]
  )
  const paidAssetPrices = paidCost
    ? totalPrices.find((p) => p.symbol === paidSymbol)?.value
    : undefined
  const paidTotalLine =
    paidCost && Number(paidAssetPrices) > 0
      ? t('compute.paidTotal', {
          prices: paidAssetPrices,
          escrow: paidCost.maxAmount,
          total: totalsToPay.find((p) => p.symbol === paidSymbol)?.value,
          symbol: paidSymbol
        })
      : undefined

  useEffect(() => {
    const balanceToUse = isAutomationEnabled ? automationBalance : balance
    // [local patch] every line must be covered; before, the last line alone decided.
    setIsBalanceSufficient(
      totalsToPay.every((price) => {
        if (!(Number(price.value) > 0)) return true
        const baseTokenBalance = getApprovedTokenBalanceFromSymbol(
          balanceToUse,
          price.symbol
        )
        return (
          !!baseTokenBalance && compareAsBN(baseTokenBalance, `${price.value}`)
        )
      })
    )
  }, [
    balance,
    dtBalance,
    datasetSymbol,
    algorithmSymbol,
    totalsToPay,
    isAutomationEnabled,
    automationBalance
  ])

  return (
    <Form className={styles.form}>
      {content.form.data.map((field: FormFieldContent) => (
        <Field
          key={field.name}
          {...field}
          component={Input}
          disabled={isLoading || isComputeButtonDisabled}
          options={
            field.name === 'algorithm'
              ? algorithms
              : field.name === 'computeEnv'
              ? computeEnvs
              : field?.options
          }
          accountId={isAutomationEnabled ? autoWallet?.address : accountId}
          selected={
            field.name === 'algorithm'
              ? values.algorithm
              : field.name === 'computeEnv'
              ? values.computeEnv
              : undefined
          }
        />
      ))}
      {asset && selectedAlgorithmAsset && (
        <ConsumerParameters
          asset={asset}
          selectedAlgorithmAsset={selectedAlgorithmAsset}
          isLoading={isLoading}
        />
      )}
      {/* [local patch] a paid environment's price is in paidEnvSummary; this box would say "free" */}
      {!paidEnvSummary && (
        <PriceOutput
          hasPreviousOrder={hasPreviousOrder}
          assetTimeout={assetTimeout}
          hasPreviousOrderSelectedComputeAsset={
            hasPreviousOrderSelectedComputeAsset
          }
          hasDatatoken={hasDatatoken}
          selectedComputeAssetTimeout={selectedComputeAssetTimeout}
          hasDatatokenSelectedComputeAsset={hasDatatokenSelectedComputeAsset}
          algorithmConsumeDetails={selectedAlgorithmAsset?.accessDetails}
          symbol={datasetSymbol}
          algorithmSymbol={algorithmSymbol}
          datasetOrderPrice={datasetOrderPrice}
          algoOrderPrice={algoOrderPrice}
          providerFeeAmount={providerFeeAmount}
          providerFeesSymbol={providerFeesSymbol}
          validUntil={validUntil}
          totalPrices={totalPrices}
        />
      )}

      {/* [local patch] paid environment (Ocean Node 4.x fees, paid through the Escrow) */}
      {paidEnvSummary && <p className={styles.paidSummary}>{paidEnvSummary}</p>}
      {paidTotalLine && <p className={styles.paidSummary}>{paidTotalLine}</p>}

      <ButtonBuy
        action="compute"
        disabled={
          isComputeButtonDisabled ||
          !isValid ||
          !isBalanceSufficient ||
          !isAssetNetwork ||
          !selectedAlgorithmAsset?.accessDetails?.isPurchasable ||
          !isAccountIdWhitelisted
        }
        hasPreviousOrder={hasPreviousOrder}
        hasDatatoken={hasDatatoken}
        btSymbol={asset?.accessDetails?.baseToken?.symbol}
        dtSymbol={asset?.datatokens[0]?.symbol}
        dtBalance={dtBalance}
        assetTimeout={assetTimeout}
        assetType={assetType}
        hasPreviousOrderSelectedComputeAsset={
          hasPreviousOrderSelectedComputeAsset
        }
        hasDatatokenSelectedComputeAsset={hasDatatokenSelectedComputeAsset}
        dtSymbolSelectedComputeAsset={dtSymbolSelectedComputeAsset}
        dtBalanceSelectedComputeAsset={dtBalanceSelectedComputeAsset}
        selectedComputeAssetType={selectedComputeAssetType}
        stepText={stepText}
        isLoading={isLoading}
        type="submit"
        priceType={asset?.accessDetails?.type}
        algorithmPriceType={selectedAlgorithmAsset?.accessDetails?.type}
        isBalanceSufficient={isBalanceSufficient}
        isConsumable={isConsumable}
        consumableFeedback={consumableFeedback}
        isAlgorithmConsumable={
          selectedAlgorithmAsset?.accessDetails?.isPurchasable
        }
        isSupportedOceanNetwork={isSupportedOceanNetwork}
        hasProviderFee={
          (providerFeeAmount && providerFeeAmount !== '0') || !!paidEnvSummary
        }
        retry={retry}
        isAccountConnected={isConnected}
      />
      <TermsAndConditionsCheckbox
        {...content.form.portalTermsAndConditions}
        licenses={[appConfig.defaultTermsAndConditionsUrl]}
        disabled={isLoading}
      />
      <TermsAndConditionsCheckbox
        {...content.form.assetTermsAndConditions}
        licenses={[license]}
        disabled={isLoading}
      />
    </Form>
  )
}
