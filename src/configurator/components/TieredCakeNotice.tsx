// Apare când clientul alege 2 sau 3 niveluri. Tortul rămâne în 3D, dar torturile etajate
// au de obicei structură de susținere și niveluri-machetă, deci prețul se stabilește cu
// cofetăria: nu se plătesc online (vezi needsQuote în supabase/functions/_shared/cake.ts).

import { useRef } from 'react'
import { Layers, Mail, MessageCircle, Phone, Send, X } from 'lucide-react'
import { siteConfig } from '../../data/siteConfig'
import { useModal } from '../hooks/useModal'
import { useConfiguratorText } from '../i18n'

interface TieredCakeNoticeProps {
  open: boolean
  tiers: number
  /** Rândurile rezumatului, ca mesajul pe WhatsApp / e-mail să descrie tortul */
  summary: string
  onClose: () => void
  /** Deschide rezumatul cu formularul „Cere ofertă” */
  onRequestQuote: () => void
}

const { phone, whatsapp, email } = siteConfig.contact

export default function TieredCakeNotice({ open, tiers, summary, onClose, onRequestQuote }: TieredCakeNoticeProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const t = useConfiguratorText('tiered')
  useModal(open, onClose, closeRef)
  if (!open) return null

  const message = `${t.message(tiers)}\n\n${summary}`
  const links = [
    { href: `tel:${phone.replace(/\s/g, '')}`, icon: Phone, label: t.call, detail: phone },
    {
      href: `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`,
      icon: MessageCircle,
      label: 'WhatsApp',
      detail: t.whatsappDetail,
    },
    {
      href: `mailto:${email}?subject=${encodeURIComponent(t.subject(tiers))}&body=${encodeURIComponent(message)}`,
      icon: Mail,
      label: t.email,
      detail: email,
    },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tiered-title"
        className="w-full max-w-lg overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-start justify-between gap-4 bg-royal px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <Layers size={26} aria-hidden="true" />
            <h2 id="tiered-title" className="font-serif text-xl font-semibold leading-snug">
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

        <div className="space-y-3 px-6 py-5 text-sm leading-relaxed text-ink">
          <p>
            {t.p1a(tiers)}
            <strong>{t.p1b}</strong>
            {t.p1c}
          </p>
          <p className="text-slate2">
            {t.p2}
          </p>

          <div className="grid gap-2 pt-1 sm:grid-cols-3">
            {links.map(({ href, icon: Icon, label, detail }) => (
              <a
                key={label}
                href={href}
                target={href.startsWith('https:') ? '_blank' : undefined}
                rel={href.startsWith('https:') ? 'noopener noreferrer' : undefined}
                className="flex flex-col items-center gap-1 rounded-2xl border border-line px-3 py-3 text-center transition-colors hover:border-royal hover:text-royal focus:outline-none focus-visible:ring-2 focus-visible:ring-royal"
              >
                <Icon size={20} aria-hidden="true" />
                <span className="text-sm font-semibold">{label}</span>
                <span className="break-all text-[11px] leading-tight text-slate2">{detail}</span>
              </a>
            ))}
          </div>
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-line px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-line px-6 py-3 text-sm font-semibold text-ink transition-colors hover:border-royal hover:text-royal focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
          >
            {t.keepGoing}
          </button>
          <button
            type="button"
            onClick={onRequestQuote}
            className="flex items-center justify-center gap-2 rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
          >
            <Send size={16} aria-hidden="true" />
            {t.quote}
          </button>
        </footer>
      </div>
    </div>
  )
}
