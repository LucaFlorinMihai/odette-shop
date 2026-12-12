// „Cere ofertă”: trimite tortul configurat la cofetărie prin aceeași funcție ca formularul
// de contact (submit-enquiry, tipul custom_cake). Mesajul ajunge în contact_submissions și pe
// e-mail; cofetăria răspunde la telefon sau pe WhatsApp.

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, Loader2, Send } from 'lucide-react'
import { contactService } from '../../services/utilityServices'
import { earliestOrderDate } from '../lib/order'
import { formatLei, formatLineValue, type Lang, type PriceBreakdown } from '../types/cake'
import { useLang, useText } from '../i18n'

interface QuoteRequestFormProps {
  /** Rândurile rezumatului (formă, dimensiune, aromă…), în română: le citește cofetăria */
  rows: { label: string; value: string }[]
  price: PriceBreakdown
}

const MESSAGE_MAX = 1000

/** Textul primit de cofetărie (în română): tortul, bonul estimativ și mesajul clientului. */
export function quoteMessage(
  rows: QuoteRequestFormProps['rows'],
  price: PriceBreakdown,
  note: string,
  lang: Lang = 'ro',
): string {
  return [
    'Cerere de ofertă din configuratorul de tort (/configurator-tort)',
    ...(lang === 'en' ? ['Clientul a folosit site-ul în engleză: răspundeți-i în engleză.'] : []),
    '',
    ...rows.map((r) => `• ${r.label}: ${r.value}`),
    '',
    'Bon estimativ:',
    ...price.lines.map((l) => `• ${l.label}: ${formatLineValue(l)}`),
    `Preț estimat: ${formatLei(price.total)}`,
    ...(note.trim() ? ['', 'Mesajul clientului:', note.trim()] : []),
  ].join('\n')
}

const TEXT = {
  ro: {
    reasons: {
      invalid: 'Verifică numele, telefonul și data.',
      too_many: 'Ai trimis multe mesaje în ultima oră. Te rugăm să ne suni la 0756 157 067.',
    } as Record<string, string>,
    noName: 'Introdu numele tău.',
    badPhone: 'Introdu un număr de telefon valid (ex.: 0756 123 456).',
    failed: 'Mesajul nu a putut fi trimis. Încearcă din nou sau sună-ne la 0756 157 067.',
    thanks: 'Mulțumim! Am primit cererea ta.',
    callback: 'Te sunăm în curând cu oferta pentru tortul tău.',
    title: 'Cere ofertă',
    intro: 'Trimitem tortul de mai sus cofetăriei; te sunăm noi cu prețul final.',
    name: 'Nume *',
    phone: 'Telefon *',
    date: 'Data dorită',
    note: 'Mesaj (opțional)',
    notePlaceholder: 'Ex.: mesaj pe tort, alergii, idei de decor',
    send: 'Trimite cererea',
  },
  en: {
    reasons: {
      invalid: 'Check your name, phone number and date.',
      too_many: 'You have sent many messages in the last hour. Please call us on +40 756 157 067.',
    } as Record<string, string>,
    noName: 'Enter your name.',
    badPhone: 'Enter a valid phone number (e.g. 0756 123 456).',
    failed: 'The message could not be sent. Try again or call us on +40 756 157 067.',
    thanks: 'Thank you! We have received your request.',
    callback: 'We will call you soon with a quote for your cake.',
    title: 'Request a quote',
    intro: 'We send the cake above to the bakery and call you back with the final price.',
    name: 'Name *',
    phone: 'Phone *',
    date: 'Preferred date',
    note: 'Message (optional)',
    notePlaceholder: 'E.g. message on the cake, allergies, decoration ideas',
    send: 'Send the request',
  },
}

export default function QuoteRequestForm({ rows, price }: QuoteRequestFormProps) {
  const uid = useId()
  const lang = useLang()
  const t = useText(TEXT)
  // Când a apărut formularul: funcția ignoră mesajele trimise în câteva secunde (roboți)
  const shownAt = useRef(Date.now())
  const nameRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({ name: '', phone: '', date: '', note: '', website: '' })
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const minDate = earliestOrderDate()

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (sending) return
    setError(null)
    const digits = form.phone.replace(/\D/g, '')
    if (form.name.trim().length < 2) return setError(t.noName)
    if (!/^\+?[\d\s().\/-]+$/.test(form.phone.trim()) || digits.length < 8 || digits.length > 15) {
      return setError(t.badPhone)
    }
    setSending(true)
    const { error: failed } = await contactService.submitContactForm({
      kind: 'custom_cake',
      name: form.name.trim(),
      phone: form.phone.trim(),
      event_date: form.date,
      message: quoteMessage(rows, price, form.note, lang),
      website: form.website,
      elapsed_ms: Date.now() - shownAt.current,
      language: lang,
    })
    setSending(false)
    if (failed) {
      setError(t.reasons[failed.reason] ?? t.failed)
      return
    }
    setSent(true)
  }

  if (sent) {
    return (
      <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center" role="status">
        <CheckCircle2 size={28} className="mx-auto text-emerald-600" aria-hidden="true" />
        <p className="mt-2 font-semibold text-ink">{t.thanks}</p>
        <p className="mt-1 text-sm text-slate2">{t.callback}</p>
      </div>
    )
  }

  const field =
    'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-base sm:text-sm text-ink focus:border-royal focus:outline-none focus:ring-2 focus:ring-royal/20'
  const label = 'text-xs font-semibold text-slate2'

  return (
    <form onSubmit={submit} noValidate className="mt-5 rounded-2xl border border-line p-4 print:hidden" aria-labelledby={`${uid}-title`}>
      <h3 id={`${uid}-title`} className="font-serif text-lg font-semibold text-ink">
        {t.title}
      </h3>
      <p className="mt-1 text-xs text-slate2">{t.intro}</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className={label} htmlFor={`${uid}-name`}>
          {t.name}
          <input
            ref={nameRef}
            id={`${uid}-name`}
            className={field}
            autoComplete="name"
            maxLength={200}
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            required
          />
        </label>
        <label className={label} htmlFor={`${uid}-phone`}>
          {t.phone}
          <input
            id={`${uid}-phone`}
            className={field}
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            required
          />
        </label>
        <label className={label} htmlFor={`${uid}-date`}>
          {t.date}
          <input
            id={`${uid}-date`}
            className={field}
            type="date"
            min={minDate}
            value={form.date}
            onChange={(e) => set('date', e.target.value)}
          />
        </label>
        <label className={`${label} sm:col-span-2`} htmlFor={`${uid}-note`}>
          {t.note}
          <textarea
            id={`${uid}-note`}
            className={`${field} min-h-[72px]`}
            maxLength={MESSAGE_MAX}
            value={form.note}
            onChange={(e) => set('note', e.target.value)}
            placeholder={t.notePlaceholder}
          />
        </label>
        {/* Capcană pentru roboți: ascunsă oamenilor */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor={`${uid}-website`}>Website</label>
          <input
            id={`${uid}-website`}
            tabIndex={-1}
            autoComplete="off"
            value={form.website}
            onChange={(e) => set('website', e.target.value)}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-crimson">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={sending}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2 disabled:opacity-70"
      >
        {sending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
        {t.send}
      </button>
    </form>
  )
}
