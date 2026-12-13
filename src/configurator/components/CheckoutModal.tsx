import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, CreditCard, Loader2, Lock, X } from 'lucide-react'
import { useModal } from '../hooks/useModal'
import {
  OrderValidationError,
  PaymentsOffError,
  TooManyOrdersError,
  createOrder,
  fetchOrderStatus,
  simulateTestPayment,
  type PaymentMode,
  type PaymentReturn,
} from '../../services/cakeOrderService'
import {
  fulfillmentOptions,
  hasPhoto,
  inscriptionMax,
  photoMessage,
  NOTES_MAX,
  earliestOrderDate,
  quoteOrder,
  validateOrder,
  type Fulfillment,
  type OrderErrors,
  type OrderRequest,
} from '../lib/order'
import { formatLei, formatRoDate, type CakeConfig } from '../types/cake'
import { photoToBase64, type CakePhoto } from '../lib/photo'
import { usePrices } from '../prices'
import { useConfiguratorText, useLang } from '../i18n'

interface CheckoutModalProps {
  open: boolean
  config: CakeConfig
  /** Poza comestibilă aleasă în configurator (trimisă doar dacă tortul are decorul „Poză comestibilă”) */
  photo?: CakePhoto | null
  onClose: () => void
  /** Rezultatul plății, când clientul revine de la pagina de plată (Netopia sau Stripe) */
  paymentReturn?: PaymentReturn | null
}

/**
 * payment = plata simulată (doar în modul de test); checking = întrebăm funcția de plată
 * statusul din baza de date; pending = plata încă nu e confirmată
 */
type Step = 'form' | 'payment' | 'checking' | 'pending' | 'success' | 'failed'

const POLL_INTERVAL_MS = 2000
const POLL_ATTEMPTS = 15

interface FormState {
  name: string
  phone: string
  email: string
  fulfillment: Fulfillment
  address: string
  date: string
  inscription: string
  notes: string
  acceptTerms: boolean
  photoRights: boolean
}

const EMPTY_FORM: FormState = {
  name: '',
  phone: '',
  email: '',
  fulfillment: 'pickup',
  address: '',
  date: '',
  inscription: '',
  notes: '',
  acceptTerms: false,
  photoRights: false,
}

const SITE = 'https://www.odette-confiserie.ro'

// text-base pe telefon: Safari pe iPhone mărește pagina când un câmp are text sub 16px
const inputClass = (hasError: boolean) =>
  `w-full rounded-xl border bg-white px-3.5 py-2.5 text-base sm:text-sm text-ink placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-royal/30 ${
    hasError ? 'border-crimson focus:border-crimson' : 'border-line focus:border-royal'
  }`

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-crimson">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-slate2">{hint}</p>
      ) : null}
    </div>
  )
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export default function CheckoutModal({ open, config, photo = null, onClose, paymentReturn = null }: CheckoutModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const uid = useId()
  const lang = useLang()
  const t = useConfiguratorText('checkout')
  const date = (iso: string) => formatRoDate(parseIsoDate(iso), lang)
  const fid = (name: string) => `${uid}-${name}`

  const [step, setStep] = useState<Step>(paymentReturn ? 'checking' : 'form')
  /** Data comenzii, citită de la backend după revenirea de la plată */
  const [returnedDate, setReturnedDate] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<OrderErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [orderId, setOrderId] = useState<string | null>(paymentReturn?.orderId ?? null)
  const [placedOrder, setPlacedOrder] = useState<OrderRequest | null>(null)
  const [mode, setMode] = useState<PaymentMode | null>(null)
  /** Totalul calculat de server (cel plătit) */
  const [serverTotal, setServerTotal] = useState<number | null>(null)
  const [paying, setPaying] = useState(false)

  useModal(open, onClose, closeRef)

  // După revenirea de la plată: întreabă backend-ul până când plata e confirmată sau respinsă.
  // Confirmarea vine separat (server la server), așa că poate întârzia câteva secunde.
  useEffect(() => {
    if (step !== 'checking' || !orderId) return
    let cancelled = false
    let attempt = 0
    const poll = async () => {
      attempt++
      try {
        const r = await fetchOrderStatus(orderId)
        if (cancelled) return
        if (!r) return setStep('failed')
        setReturnedDate(r.date)
        if (r.status === 'paid') return setStep('success')
        if (r.status === 'failed' || r.status === 'refunded') return setStep('failed')
        // A renunțat pe pagina de plată: nu are rost să așteptăm o confirmare
        if (paymentReturn?.cancelled) return setStep('failed')
      } catch {
        // rețea indisponibilă: mai încercăm
      }
      if (cancelled) return
      if (attempt >= POLL_ATTEMPTS) setStep('pending')
      else timer = setTimeout(poll, POLL_INTERVAL_MS)
    }
    let timer = setTimeout(poll, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [step, orderId, paymentReturn])

  const minDate = useMemo(() => earliestOrderDate(), [])
  const prices = usePrices()
  const quote = quoteOrder({ config, fulfillment: form.fulfillment }, prices)
  // Mesajul pe tort: 25 / 35 / 45 de caractere, după dimensiunea tortului
  const maxInscription = inscriptionMax(config)
  const needsAddress = form.fulfillment !== 'pickup'

  if (!open) return null

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key as keyof OrderErrors]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const toRequest = () => ({
    config,
    customer: { name: form.name, phone: form.phone, email: form.email },
    fulfillment: form.fulfillment,
    address: form.address,
    date: form.date,
    inscription: form.inscription,
    notes: form.notes,
    acceptTerms: form.acceptTerms,
    photoRights: form.photoRights,
  })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setServerError(null)
    const result = validateOrder(toRequest(), prices, new Date(), lang)
    // Poza nu face parte din comandă: o verificăm separat (fișierul e doar în browser)
    const withPhoto = hasPhoto(config)
    const missingPhoto = withPhoto && !photo
    if (!result.ok || missingPhoto) {
      const found: OrderErrors = result.ok ? {} : { ...result.errors }
      if (missingPhoto) found.photo = photoMessage('photo', lang)
      setErrors(found)
      const first = Object.keys(found)[0]
      document.getElementById(fid(first))?.focus()
      return
    }
    setSubmitting(true)
    try {
      const created = await createOrder(result.order, lang, withPhoto && photo ? await photoToBase64(photo.blob) : undefined)
      setOrderId(created.orderId)
      setPlacedOrder(result.order)
      setMode(created.mode)
      setServerTotal(created.total)
      if (created.paymentUrl) {
        window.location.assign(created.paymentUrl)
        return
      }
      setStep('payment')
    } catch (err) {
      if (err instanceof OrderValidationError) setErrors(err.errors)
      else if (err instanceof PaymentsOffError) {
        setServerError(t.paymentsOff)
      } else if (err instanceof TooManyOrdersError) {
        setServerError(t.tooMany)
      } else setServerError(t.network)
    } finally {
      setSubmitting(false)
    }
  }

  // Doar în modul de test: funcția de plată salvează rezultatul, apoi îl citim ca după NETOPIA
  const simulate = async (result: 'paid' | 'failed') => {
    if (!orderId) return
    setPaying(true)
    setServerError(null)
    try {
      await simulateTestPayment(orderId, result)
      setStep('checking')
    } catch {
      setServerError(t.testFailed)
    } finally {
      setPaying(false)
    }
  }

  const title = t.titles[step]

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-start justify-between gap-4 bg-royal px-6 py-5 text-white">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/70">Odette Confiserie</p>
            <h2 id={`${uid}-title`} className="mt-1 font-serif text-2xl font-semibold">
              {title}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label={t.close}
            className="rounded-full p-2 text-white transition-colors hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </header>

        {step === 'form' && (
          <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <Field id={fid('name')} label={t.name} error={errors.name}>
                <input
                  id={fid('name')}
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  aria-invalid={!!errors.name}
                  aria-describedby={errors.name ? `${fid('name')}-error` : undefined}
                  className={inputClass(!!errors.name)}
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field id={fid('phone')} label={t.phone} error={errors.phone}>
                  <input
                    id={fid('phone')}
                    type="tel"
                    autoComplete="tel"
                    placeholder="07xx xxx xxx"
                    value={form.phone}
                    onChange={(e) => set('phone', e.target.value)}
                    aria-invalid={!!errors.phone}
                    aria-describedby={errors.phone ? `${fid('phone')}-error` : undefined}
                    className={inputClass(!!errors.phone)}
                  />
                </Field>
                <Field id={fid('email')} label={t.email} error={errors.email}>
                  <input
                    id={fid('email')}
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => set('email', e.target.value)}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? `${fid('email')}-error` : undefined}
                    className={inputClass(!!errors.email)}
                  />
                </Field>
              </div>

              <fieldset>
                <legend className="mb-1.5 text-sm font-semibold text-ink">{t.fulfillment}</legend>
                <div className="grid gap-2">
                  {fulfillmentOptions(prices, lang).map((o) => {
                    const selected = form.fulfillment === o.id
                    return (
                      <label
                        key={o.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                          selected ? 'border-royal bg-[#EEF2FF]' : 'border-line hover:border-royal/50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={fid('fulfillment')}
                          checked={selected}
                          onChange={() => set('fulfillment', o.id)}
                          className="mt-0.5 accent-royal"
                        />
                        <span>
                          <span className="block font-semibold text-ink">{o.label}</span>
                          <span className="block text-xs text-slate2">{o.description}</span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>

              {needsAddress && (
                <Field id={fid('address')} label={t.address} error={errors.address}>
                  <input
                    id={fid('address')}
                    autoComplete="street-address"
                    value={form.address}
                    onChange={(e) => set('address', e.target.value)}
                    aria-invalid={!!errors.address}
                    aria-describedby={errors.address ? `${fid('address')}-error` : undefined}
                    className={inputClass(!!errors.address)}
                  />
                </Field>
              )}

              <Field
                id={fid('date')}
                label={needsAddress ? t.deliveryDate : t.pickupDate}
                error={errors.date}
                hint={`${t.earliest} ${date(minDate)}`}
              >
                <input
                  id={fid('date')}
                  type="date"
                  min={minDate}
                  value={form.date}
                  onChange={(e) => set('date', e.target.value)}
                  aria-invalid={!!errors.date}
                  aria-describedby={errors.date ? `${fid('date')}-error` : undefined}
                  className={inputClass(!!errors.date)}
                />
              </Field>

              <Field
                id={fid('inscription')}
                label={t.inscription}
                error={errors.inscription}
                hint={`${form.inscription.length}/${maxInscription} ${t.characters}`}
              >
                <input
                  id={fid('inscription')}
                  maxLength={maxInscription}
                  placeholder={t.inscriptionPlaceholder}
                  value={form.inscription}
                  onChange={(e) => set('inscription', e.target.value)}
                  className={inputClass(!!errors.inscription)}
                />
              </Field>

              <Field id={fid('notes')} label={t.notes} error={errors.notes}>
                <textarea
                  id={fid('notes')}
                  rows={3}
                  maxLength={NOTES_MAX}
                  placeholder={t.notesPlaceholder}
                  value={form.notes}
                  onChange={(e) => set('notes', e.target.value)}
                  className={`${inputClass(!!errors.notes)} resize-none`}
                />
              </Field>

              {hasPhoto(config) && (
                <div>
                  <p className="mb-2 text-sm font-semibold text-ink">{t.photoLabel}</p>
                  <div className="flex items-start gap-3">
                    {photo && (
                      <img src={photo.url} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover ring-1 ring-line" />
                    )}
                    <label className="flex items-start gap-2.5 text-sm text-ink">
                      <input
                        id={fid('photo')}
                        type="checkbox"
                        checked={form.photoRights}
                        onChange={(e) => {
                          set('photoRights', e.target.checked)
                          if (errors.photo && photo) setErrors((x) => ({ ...x, photo: undefined }))
                        }}
                        aria-invalid={!!errors.photo}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-royal"
                      />
                      <span>{t.photoRights}</span>
                    </label>
                  </div>
                  <p className="mt-1.5 text-xs text-slate2">{t.photoPrivacy}</p>
                  {errors.photo && <p className="mt-1 text-xs font-medium text-crimson">{errors.photo}</p>}
                </div>
              )}

              <div>
                <label className="flex items-start gap-2.5 text-sm text-ink">
                  <input
                    id={fid('acceptTerms')}
                    type="checkbox"
                    checked={form.acceptTerms}
                    onChange={(e) => set('acceptTerms', e.target.checked)}
                    aria-invalid={!!errors.acceptTerms}
                    className="mt-0.5 h-4 w-4 accent-royal"
                  />
                  <span>
                    {t.accept}{' '}
                    <a href={`${SITE}/terms-and-conditions`} target="_blank" rel="noreferrer" className="font-semibold text-royal underline">
                      {t.terms}
                    </a>{' '}
                    {t.and}{' '}
                    <a href={`${SITE}/privacy-policy`} target="_blank" rel="noreferrer" className="font-semibold text-royal underline">
                      {t.privacy}
                    </a>
                    .
                  </span>
                </label>
                {errors.acceptTerms && <p className="mt-1 text-xs font-medium text-crimson">{errors.acceptTerms}</p>}
              </div>

              {errors.config && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-crimson">
                  {errors.config}
                </p>
              )}
              {serverError && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-crimson">
                  {serverError}
                </p>
              )}

              <div className="rounded-2xl border border-line bg-[#F4F6F9] p-4 text-sm">
                <div className="flex justify-between py-1 text-ink">
                  <span>{t.cake}</span>
                  <span className="tabular-nums">{formatLei(quote.cake.total, lang)}</span>
                </div>
                <div className="flex justify-between py-1 text-ink">
                  <span>{form.fulfillment === 'pickup' ? t.pickup : t.delivery}</span>
                  <span className="tabular-nums">{quote.delivery === 0 ? t.free : formatLei(quote.delivery, lang)}</span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
                  <span className="font-semibold text-ink">{t.total}</span>
                  <span className="font-serif text-2xl font-bold text-royal" aria-live="polite">
                    {formatLei(quote.total, lang)}
                  </span>
                </div>
              </div>
            </div>

            <footer className="flex flex-col gap-2 border-t border-line bg-white px-6 py-4">
              <button
                type="submit"
                disabled={submitting}
                className="flex items-center justify-center gap-2 rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2 disabled:opacity-70"
              >
                {submitting ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
                {submitting ? t.sending : `${t.toPayment} · ${formatLei(quote.total, lang)}`}
              </button>
              <p className="text-center text-[11px] text-slate2">{t.secure}</p>
            </footer>
          </form>
        )}

        {step === 'payment' && (
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-6">
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
              {t.testMode}
            </p>
            <div className="rounded-2xl border border-line p-5 text-center">
              <CreditCard size={32} className="mx-auto text-royal" aria-hidden="true" />
              <p className="mt-3 text-sm text-slate2">{t.order} {orderId}</p>
              <p className="mt-1 font-serif text-3xl font-bold text-royal">{formatLei(serverTotal ?? quote.total, lang)}</p>
              <p className="mt-2 text-xs text-slate2">{t.netopiaNote}</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => simulate('paid')}
                disabled={paying}
                className="rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white hover:bg-royal-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
              >
                {t.simulatePaid}
              </button>
              <button
                type="button"
                onClick={() => simulate('failed')}
                disabled={paying}
                className="rounded-full border border-line px-6 py-3 text-sm font-semibold text-ink hover:border-crimson hover:text-crimson focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
              >
                {t.simulateFailed}
              </button>
            </div>
            {serverError && (
              <p role="alert" className="text-center text-sm font-medium text-crimson">
                {serverError}
              </p>
            )}
          </div>
        )}

        {step === 'checking' && (
          <div className="flex-1 overflow-y-auto px-6 py-10 text-center" role="status">
            <Loader2 size={40} className="mx-auto animate-spin text-royal" aria-hidden="true" />
            <p className="mt-4 font-serif text-xl font-semibold text-ink">{t.checking}</p>
            {orderId && <p className="mt-1 text-sm text-slate2">{t.order} {orderId}</p>}
          </div>
        )}

        {step === 'pending' && (
          <div className="flex-1 overflow-y-auto px-6 py-8 text-center">
            <Loader2 size={40} className="mx-auto text-amber-600" aria-hidden="true" />
            <p className="mt-4 font-serif text-xl font-semibold text-ink">{t.notConfirmed}</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-slate2">
              {t.mayDelay}
              {orderId && <> {t.orderNumber} <span className="font-semibold text-ink">{orderId}</span>.</>}
            </p>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setStep('checking')}
                className="rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white hover:bg-royal-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
              >
                {t.checkAgain}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-line px-6 py-3 text-sm font-semibold text-ink hover:border-royal hover:text-royal focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
              >
                {t.close}
              </button>
            </div>
          </div>
        )}

        {step === 'success' && (
          <div className="flex-1 overflow-y-auto px-6 py-8 text-center">
            <CheckCircle2 size={48} className="mx-auto text-emerald-600" aria-hidden="true" />
            <p className="mt-4 font-serif text-xl font-semibold text-ink">{t.paid}</p>
            {orderId && <p className="mt-1 text-sm text-slate2">{t.orderNo} {orderId}</p>}
            {!placedOrder && returnedDate && (
              <p className="mx-auto mt-4 max-w-sm text-sm text-slate2">
                {t.emailSent} {t.readyOn} {date(returnedDate)}.
              </p>
            )}
            {placedOrder && (
              <p className="mx-auto mt-4 max-w-sm text-sm text-slate2">
                {t.confirmationTo} <span className="font-semibold text-ink">{placedOrder.customer.email}</span>.{' '}
                {t.readyOn} {date(placedOrder.date)}.
              </p>
            )}
            <button
              type="button"
              onClick={onClose}
              className="mt-6 rounded-full bg-royal px-8 py-3 text-sm font-semibold text-white hover:bg-royal-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
            >
              {t.close}
            </button>
          </div>
        )}

        {step === 'failed' && (
          <div className="flex-1 overflow-y-auto px-6 py-8 text-center">
            <AlertCircle size={48} className="mx-auto text-crimson" aria-hidden="true" />
            <p className="mt-4 font-serif text-xl font-semibold text-ink">{t.notFinished}</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-slate2">
              {t.tryOrCall}
            </p>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setStep(placedOrder && mode === 'test' ? 'payment' : 'form')}
                className="rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white hover:bg-royal-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
              >
                {t.tryAgain}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-line px-6 py-3 text-sm font-semibold text-ink hover:border-royal hover:text-royal focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
              >
                {t.close}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
