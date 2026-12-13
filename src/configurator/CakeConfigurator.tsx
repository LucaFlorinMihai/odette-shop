// Configuratorul de tort: scena 3D, pașii de configurare, rezumatul și comanda.
// Pagina e pre-randată ca HTML la build, deci tot ce ține de browser (scena 3D,
// parametrii de revenire de la plată) pornește abia după montare.

import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import ConfiguratorPanel from './components/ConfiguratorPanel'
import SummaryModal, { buildRows } from './components/SummaryModal'
import TieredCakeNotice from './components/TieredCakeNotice'
import CheckoutModal from './components/CheckoutModal'
import { readPaymentReturn, type PaymentReturn } from '../services/cakeOrderService'
import type { CakePhoto } from './lib/photo'
import { PricesProvider, usePrices } from './prices'
import { LangProvider, toLang, useConfiguratorText, useLang } from './i18n'
import { calculatePrice, defaultConfig, formatLei, normalizeConfig, type CakeConfig, type PriceTable } from './types/cake'

// Three.js e mare (~1 MB): scena 3D se încarcă separat, doar în browser.
const CakeCanvas = lazy(() => import('./components/CakeCanvas'))

function CanvasFallback() {
  const t = useConfiguratorText('page')
  return (
    <div className="flex h-full w-full items-center justify-center" role="status">
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-royal/20 border-t-royal" aria-hidden="true" />
      <span className="sr-only">{t.loading}</span>
    </div>
  )
}

/**
 * initialPrices: din Supabase, citite la build de loader-ul rutei (src/routes/configurator.jsx).
 * language: limba aleasă în header ('ro' | 'en').
 */
export default function CakeConfigurator({ initialPrices, language }: { initialPrices: PriceTable; language?: string }) {
  return (
    <LangProvider lang={toLang(language)}>
      <PricesProvider initial={initialPrices}>
        <ConfiguratorPage />
      </PricesProvider>
    </LangProvider>
  )
}

function ConfiguratorPage() {
  const prices = usePrices()
  const lang = useLang()
  const t = useConfiguratorText('page')
  const [config, setConfig] = useState<CakeConfig>(() => defaultConfig(prices))
  const [summaryOpen, setSummaryOpen] = useState(false)
  /** Rezumatul se deschide direct cu formularul „Cere ofertă” */
  const [summaryQuote, setSummaryQuote] = useState(false)
  const [tieredOpen, setTieredOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [paymentReturn, setPaymentReturn] = useState<PaymentReturn | null>(null)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  // Poza comestibilă: doar în browser, până la comandă
  const [photo, setPhoto] = useState<CakePhoto | null>(null)

  // O poză înlocuită (sau pagina închisă) își eliberează memoria
  useEffect(() => {
    if (!photo) return
    return () => URL.revokeObjectURL(photo.url)
  }, [photo])

  // Doar în browser: când clientul revine de la plată (?comanda=…), deschidem rezultatul.
  useEffect(() => {
    setMounted(true)
    const ret = readPaymentReturn()
    if (ret) {
      setPaymentReturn(ret)
      setCheckoutOpen(true)
    }
  }, [])

  // Prețurile se reîmprospătează în browser: dacă tortul ales a dispărut între timp din
  // catalog, trecem la primul tort din listă.
  useEffect(() => {
    if (!prices.flavors.some((f) => f.id === config.flavor)) {
      setConfig((prev) => ({ ...prev, flavor: defaultConfig(prices).flavor }))
    }
  }, [prices, config.flavor])

  // Orice modificare trece prin normalizeConfig: dacă forma nu e „Rotund",
  // numărul de niveluri revine automat la 1.
  // Alegerea a 2–3 niveluri deschide explicația despre torturile etajate (tortul rămâne în 3D).
  const updateConfig = useCallback((patch: Partial<CakeConfig>) => {
    setConfig((prev) => {
      const next = normalizeConfig({ ...prev, ...patch })
      if (patch.tiers !== undefined && next.tiers > 1 && next.tiers !== prev.tiers) setTieredOpen(true)
      return next
    })
  }, [])

  const closeSummary = useCallback(() => {
    setSummaryOpen(false)
    setSummaryQuote(false)
  }, [])
  const closeTiered = useCallback(() => setTieredOpen(false), [])
  const requestQuote = useCallback(() => {
    setTieredOpen(false)
    setSummaryQuote(true)
    setSummaryOpen(true)
  }, [])
  const tieredSummary = [
    ...buildRows(config, prices, lang).map((r) => `• ${r.label}: ${r.value}`),
    `• ${t.estimate}: ${formatLei(calculatePrice(config, prices).total, lang)}`,
  ].join('\n')
  const resetConfig = useCallback(() => {
    setConfig(defaultConfig(prices))
    setPhoto(null)
  }, [prices])
  const openCheckout = useCallback(() => {
    setSummaryOpen(false)
    setCheckoutOpen(true)
  }, [])
  const closeCheckout = useCallback(() => {
    setCheckoutOpen(false)
    // Scoatem parametrii plății din adresă, ca un refresh să nu redeschidă rezultatul.
    if (paymentReturn) {
      window.history.replaceState(null, '', window.location.pathname)
      setPaymentReturn(null)
    }
  }, [paymentReturn])

  return (
    <div className="min-h-screen bg-white pb-16 pt-32 text-ink lg:pt-44">
      <section className="px-4 pb-6 text-center sm:px-6">
        <h1 className="font-serif text-3xl font-bold text-royal sm:text-4xl lg:text-5xl">{t.title}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-slate2 sm:text-base">
          {t.subtitle}
        </p>
      </section>

      <section className="mx-auto grid max-w-[1360px] gap-6 px-4 pb-4 sm:px-6 lg:grid-cols-[56fr_44fr]">
        {/* Stânga: studio 3D lipicios, sub header-ul fix al site-ului */}
        <div className="lg:sticky lg:top-[148px] lg:self-start">
          <div className="h-[440px] overflow-hidden rounded-2xl bg-studio sm:h-[520px] lg:h-[calc(100vh-172px)] lg:max-h-[660px] lg:min-h-[480px]">
            {mounted ? (
              <Suspense fallback={<CanvasFallback />}>
                <CakeCanvas config={config} onChange={updateConfig} photoUrl={photo?.url ?? null} />
              </Suspense>
            ) : (
              <CanvasFallback />
            )}
          </div>
        </div>

        {/* Dreapta: pașii configuratorului */}
        <ConfiguratorPanel
          config={config}
          onChange={updateConfig}
          onOpenSummary={() => setSummaryOpen(true)}
          onReset={resetConfig}
          photo={photo}
          onPhoto={setPhoto}
        />
      </section>

      <SummaryModal
        open={summaryOpen}
        config={config}
        startWithQuote={summaryQuote}
        onClose={closeSummary}
        onCheckout={openCheckout}
      />
      <TieredCakeNotice
        open={tieredOpen}
        tiers={config.tiers}
        summary={tieredSummary}
        onClose={closeTiered}
        onRequestQuote={requestQuote}
      />
      {checkoutOpen && (
        <CheckoutModal open config={config} photo={photo} onClose={closeCheckout} paymentReturn={paymentReturn} />
      )}
    </div>
  )
}
