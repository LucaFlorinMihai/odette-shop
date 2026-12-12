import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Lock, Mail, Printer, X } from 'lucide-react'
import { useModal } from '../hooks/useModal'
import {
  FROSTING_COLOR_OPTIONS,
  FROSTING_STYLE_OPTIONS,
  SHAPE_OPTIONS,
  TIER_OPTIONS,
  TOPPING_OPTIONS,
  calculatePrice,
  flavorText,
  formatKg,
  formatLei,
  formatLineValue,
  formatServings,
  getCakeSpecs,
  getEarliestDeliveryLabel,
  getFlavor,
  getSizeOption,
  needsQuote,
  optionLabel,
  sizeDimensions,
  type CakeConfig,
  type Lang,
  type PriceTable,
} from '../types/cake'
import { usePrices } from '../prices'
import QuoteRequestForm from './QuoteRequestForm'
import { useLang, useText } from '../i18n'

const ROWS = {
  ro: {
    shape: 'Formă',
    size: 'Dimensiune',
    tiers: 'Niveluri',
    flavor: 'Aromă',
    allergens: 'Alergeni',
    style: 'Stil îmbrăcare',
    color: 'Culoare cremă',
    noColor: 'Nu se aplică (Naked)',
    extras: 'Decorațiuni extra',
    noExtras: 'Fără decorațiuni extra',
  },
  en: {
    shape: 'Shape',
    size: 'Size',
    tiers: 'Tiers',
    flavor: 'Flavour',
    allergens: 'Allergens',
    style: 'Finish',
    color: 'Cream colour',
    noColor: 'Not applicable (Naked)',
    extras: 'Extra decorations',
    noExtras: 'No extra decorations',
  },
}

const TEXT = {
  ro: {
    title: 'Rezumatul tortului tău',
    close: 'Închide',
    earliest: 'Disponibil cel mai devreme:',
    receipt: 'Bonul tău',
    estimate: 'Preț estimat',
    tiered:
      'Torturile etajate au de obicei niveluri-machetă și se stabilesc împreună cu cofetăria, deci nu se plătesc online. Trimite-ne tortul cu „Cere ofertă” și te sunăm noi.',
    print: 'Printează',
    edit: 'Modifică tortul',
    quote: 'Cere ofertă',
    pay: 'Comandă și plătește online',
  },
  en: {
    title: 'Your cake summary',
    close: 'Close',
    earliest: 'Earliest available:',
    receipt: 'Your receipt',
    estimate: 'Estimated price',
    tiered:
      'Tiered cakes usually have dummy tiers and are arranged with the bakery, so they can’t be paid online. Send us your cake with “Request a quote” and we’ll call you.',
    print: 'Print',
    edit: 'Edit the cake',
    quote: 'Request a quote',
    pay: 'Order and pay online',
  },
}

interface SummaryModalProps {
  open: boolean
  config: CakeConfig
  onClose: () => void
  onCheckout: () => void
  /** Deschide direct formularul „Cere ofertă” (din fereastra pentru torturi etajate) */
  startWithQuote?: boolean
}

/** Rândurile rezumatului, în limba cerută (cererea de ofertă către cofetărie le trimite în română). */
export function buildRows(config: CakeConfig, prices: PriceTable, lang: Lang = 'ro'): { label: string; value: string }[] {
  const t = ROWS[lang]
  const shape = SHAPE_OPTIONS.find((o) => o.id === config.shape)
  const size = getSizeOption(config.size)
  const specs = getCakeSpecs(config)
  const tiers = TIER_OPTIONS.find((o) => o.id === config.tiers)
  const flavor = flavorText(getFlavor(prices, config.flavor), lang)
  const style = FROSTING_STYLE_OPTIONS.find((o) => o.id === config.frostingStyle)
  const color = FROSTING_COLOR_OPTIONS.find((o) => o.id === config.frostingColor)
  const toppings = config.toppings
    .map((id) => {
      const o = TOPPING_OPTIONS.find((x) => x.id === id)
      return o && optionLabel(o, lang)
    })
    .filter((l): l is string => Boolean(l))

  return [
    { label: t.shape, value: shape ? optionLabel(shape, lang) : '' },
    {
      label: t.size,
      value: `${optionLabel(size, lang)} — ${sizeDimensions(config.shape, size.id)} · ${formatServings(specs, lang)} (~${formatKg(specs.weightKg, lang)})`,
    },
    { label: t.tiers, value: tiers ? optionLabel(tiers, lang) : String(config.tiers) },
    { label: t.flavor, value: flavor.label },
    ...(flavor.allergens ? [{ label: t.allergens, value: flavor.allergens }] : []),
    { label: t.style, value: style ? optionLabel(style, lang) : '' },
    {
      label: t.color,
      value: config.frostingStyle === 'naked' ? t.noColor : color ? optionLabel(color, lang) : '',
    },
    { label: t.extras, value: toppings.length ? toppings.join(', ') : t.noExtras },
  ]
}

export default function SummaryModal({ open, config, onClose, onCheckout, startWithQuote = false }: SummaryModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  const prices = usePrices()
  const lang = useLang()
  const t = useText(TEXT)
  const [quoteOpen, setQuoteOpen] = useState(false)

  useModal(open, onClose, closeRef)

  // La redeschidere, rezumatul apare fără formularul de ofertă (sau direct cu el, la cerere)
  useEffect(() => {
    setQuoteOpen(open && startWithQuote)
  }, [open, startWithQuote])

  if (!open) return null

  const rows = buildRows(config, prices, lang)
  // Torturile etajate nu se plătesc online: doar „Cere ofertă”
  const quoteOnly = needsQuote(config)
  const price = calculatePrice(config, prices, lang)
  const delivery = getEarliestDeliveryLabel(new Date(), lang)

  return (
    <div
      id="summary-print"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="summary-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-start justify-between gap-4 bg-royal px-6 py-5 text-white">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/70">Odette Confiserie</p>
            <h2 id="summary-title" className="mt-1 font-serif text-2xl font-semibold">
              {t.title}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="rounded-full p-2 text-white transition-colors hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X size={20} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <p className="mb-3 flex items-center gap-2 rounded-xl bg-[#EEF2FF] px-4 py-2.5 text-sm font-medium text-royal">
            <CalendarDays size={16} aria-hidden="true" />
            {t.earliest} {delivery}
          </p>

          <dl className="divide-y divide-line">
            {rows.map((r) => (
              <div key={r.label} className="grid grid-cols-[120px_1fr] gap-4 py-3 text-sm sm:grid-cols-[150px_1fr]">
                <dt className="font-semibold text-slate2">{r.label}</dt>
                <dd className="font-medium text-ink">{r.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 rounded-2xl border border-line bg-[#F4F6F9] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-slate2">{t.receipt}</h3>
            <ul className="divide-y divide-dashed divide-slate-300 text-sm">
              {price.lines.map((l) => (
                <li key={l.label} className="flex items-center justify-between gap-3 py-1.5 text-ink">
                  <span>{l.label}</span>
                  <span className="shrink-0 text-slate2">{formatLineValue(l, lang)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
              <span className="text-sm font-semibold text-ink">{t.estimate}</span>
              <span className="font-serif text-2xl font-bold text-royal">{formatLei(price.total, lang)}</span>
            </div>
          </div>

          {quoteOnly && (
            <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              {t.tiered}
            </p>
          )}

          {/* Cofetăria primește cererea în română, oricare ar fi limba site-ului */}
          {quoteOpen && (
            <QuoteRequestForm rows={buildRows(config, prices, 'ro')} price={calculatePrice(config, prices, 'ro')} />
          )}
        </div>

        <footer className="flex flex-col-reverse gap-3 border-t border-line bg-white px-6 py-4 sm:flex-row sm:flex-wrap sm:justify-end print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center justify-center gap-2 rounded-full border border-line bg-white px-6 py-3 text-sm font-semibold text-ink transition-colors hover:border-royal hover:text-royal focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2 print:hidden"
          >
            <Printer size={16} />
            {t.print}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-full border border-line bg-white px-6 py-3 text-sm font-semibold text-ink transition-colors hover:border-royal hover:text-royal focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
          >
            {t.edit}
          </button>
          <button
            type="button"
            onClick={() => setQuoteOpen(true)}
            aria-expanded={quoteOpen}
            className="flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line bg-white px-6 py-3 text-sm font-semibold text-ink transition-colors hover:border-royal hover:text-royal focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
          >
            <Mail size={16} />
            {t.quote}
          </button>
          {!quoteOnly && (
          <button
            type="button"
            onClick={onCheckout}
            className="flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
          >
            <Lock size={16} />
            {t.pay}
          </button>
          )}
        </footer>
      </div>
    </div>
  )
}
