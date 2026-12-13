// ---------------------------------------------------------------------------
// Comanda: date client, livrare, validare și totalul de plată.
// Cod pur (fără React), rulează identic în browser și în funcția create-payment.
// Pe server: validateOrder(body, prețuri din baza de date) → dacă ok,
// quoteOrder(order, aceleași prețuri) dă suma de trimis la procesatorul de plăți.
// ---------------------------------------------------------------------------

import {
  SIZE_OPTIONS,
  cakeNote,
  calculatePrice,
  getEarliestDeliveryDate,
  getSizeOption,
  needsQuote,
  parseCakeConfig,
  type CakeConfig,
  type Lang,
  type PriceBreakdown,
  type PriceTable,
} from './cake.ts'

export type Fulfillment = 'pickup' | 'deliveryCluj' | 'deliveryOutside'

export const FULFILLMENT_IDS: readonly Fulfillment[] = ['pickup', 'deliveryCluj', 'deliveryOutside']

export interface FulfillmentOption {
  id: Fulfillment
  label: string
  description: string
}

/** Opțiunile de ridicare / livrare, cu taxele din tabelul de prețuri. */
export function fulfillmentOptions(prices: PriceTable, lang: Lang = 'ro'): FulfillmentOption[] {
  if (lang === 'en') {
    const freeEn = `free over ${prices.delivery.freeOver} lei`
    return [
      { id: 'pickup', label: 'Pick up from our workshop', description: '133 Câmpului Street, Cluj-Napoca' },
      { id: 'deliveryCluj', label: 'Delivery in Cluj-Napoca', description: `${prices.delivery.cluj} lei, ${freeEn}` },
      { id: 'deliveryOutside', label: 'Delivery outside the city', description: `${prices.delivery.outside} lei, ${freeEn}` },
    ]
  }
  const free = `gratuită peste ${prices.delivery.freeOver} lei`
  return [
    { id: 'pickup', label: 'Ridicare din laborator', description: 'Strada Câmpului 133, Cluj-Napoca' },
    { id: 'deliveryCluj', label: 'Livrare în Cluj-Napoca', description: `${prices.delivery.cluj} lei, ${free}` },
    { id: 'deliveryOutside', label: 'Livrare în afara orașului', description: `${prices.delivery.outside} lei, ${free}` },
  ]
}

/** Câte caractere poate avea mesajul scris pe tort: depinde de dimensiune (SIZE_OPTIONS). */
export function inscriptionMax(config: Pick<CakeConfig, 'size'>): number {
  return getSizeOption(config.size).inscriptionMax
}

/** Limita cea mai mare, pentru o comandă fără configurație validă */
const INSCRIPTION_MAX_ANY = Math.max(...SIZE_OPTIONS.map((s) => s.inscriptionMax))

/** „Pentru tortul mic, …” / „On a small cake, …”; fără tort valid, doar limita. */
function inscriptionError(config: CakeConfig | null, lang: Lang): string {
  const max = config ? inscriptionMax(config) : INSCRIPTION_MAX_ANY
  if (lang === 'en') {
    const size = config ? getSizeOption(config.size).labelEn?.toLowerCase() : null
    return size
      ? `On a ${size} cake, the message can have at most ${max} characters.`
      : `The message can have at most ${max} characters.`
  }
  const size = config ? getSizeOption(config.size).label.toLowerCase() : null
  return size
    ? `Pentru tortul ${size}, mesajul poate avea cel mult ${max} de caractere.`
    : `Mesajul poate avea cel mult ${max} de caractere.`
}

export const NOTES_MAX = 500

export interface CustomerDetails {
  name: string
  phone: string
  email: string
}

export interface OrderRequest {
  config: CakeConfig
  customer: CustomerDetails
  fulfillment: Fulfillment
  /** Obligatorie doar la livrare */
  address: string
  /** Data dorită, format YYYY-MM-DD */
  date: string
  /** Mesaj scris pe tort (opțional) */
  inscription: string
  notes: string
  acceptTerms: boolean
  /** Doar cu poza comestibilă: clientul confirmă că are dreptul să folosească poza */
  photoRights?: boolean
}

export type OrderField =
  | 'name'
  | 'phone'
  | 'email'
  | 'address'
  | 'date'
  | 'inscription'
  | 'notes'
  | 'acceptTerms'
  | 'photo'
  | 'config'
export type OrderErrors = Partial<Record<OrderField, string>>

export type ValidationResult = { ok: true; order: OrderRequest } | { ok: false; errors: OrderErrors }

/** Data locală în format YYYY-MM-DD (fără conversie în UTC). */
export function toIsoDate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function earliestOrderDate(today: Date = new Date()): string {
  return toIsoDate(getEarliestDeliveryDate(today))
}

const PHONE_RE = /^(\+40|0040|0)[237]\d{8}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s.\-()]/g, '')
}

/** Ziua de azi în România, ca dată locală (serverul funcțiilor rulează în UTC). */
export function todayInRomania(now: Date = new Date()): Date {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest' }).format(now).split('-').map(Number)
  return new Date(y, m - 1, d)
}

const MESSAGES = {
  ro: {
    config: 'Configurația tortului nu este validă.',
    flavor: 'Tortul ales nu mai este disponibil. Alege altă aromă.',
    name: 'Introdu numele complet.',
    phone: 'Introdu un număr de telefon valid (ex.: 0756 123 456).',
    email: 'Introdu o adresă de e-mail validă.',
    address: 'Introdu adresa completă de livrare.',
    date: 'Alege data dorită.',
    dateEarly: 'Data aleasă este prea devreme pentru un tort personalizat.',
    notes: `Observațiile pot avea cel mult ${NOTES_MAX} de caractere.`,
    acceptTerms: 'Trebuie să accepți termenii și politica de confidențialitate.',
    photo: 'Alege poza pentru tort.',
    photoInvalid: 'Poza nu a putut fi citită. Încearcă altă poză (JPEG, PNG sau WebP).',
    photoRights: 'Confirmă că ai dreptul să folosești această poză.',
  },
  en: {
    config: 'The cake configuration is not valid.',
    flavor: 'The chosen cake is no longer available. Please pick another flavour.',
    name: 'Enter your full name.',
    phone: 'Enter a valid Romanian phone number (e.g. 0756 123 456).',
    email: 'Enter a valid email address.',
    address: 'Enter the full delivery address.',
    date: 'Choose the date you want.',
    dateEarly: 'The chosen date is too soon for a custom cake.',
    notes: `The notes can have at most ${NOTES_MAX} characters.`,
    acceptTerms: 'You need to accept the terms and the privacy policy.',
    photo: 'Choose the photo for the cake.',
    photoInvalid: 'The photo could not be read. Please try another one (JPEG, PNG or WebP).',
    photoRights: 'Please confirm that you have the right to use this photo.',
  },
}

/** Mesajele pentru poza comestibilă: lipsește („photo”) sau nu e o imagine bună („photoInvalid”). */
export function photoMessage(key: 'photo' | 'photoInvalid', lang: Lang = 'ro'): string {
  return MESSAGES[lang][key]
}

/** Comanda are poză comestibilă (fișierul se trimite separat de comandă). */
export function hasPhoto(config: Pick<CakeConfig, 'toppings'>): boolean {
  return config.toppings.includes('photo')
}

/**
 * Validează o comandă venită din formular sau din corpul unei cereri HTTP.
 * prices: aroma aleasă trebuie să fie un tort care există (încă) în catalog.
 * Mesajele de eroare sunt în limba cerută (implicit română), gata de afișat lângă câmpuri.
 */
export function validateOrder(
  input: unknown,
  prices: PriceTable,
  today: Date = new Date(),
  lang: Lang = 'ro',
): ValidationResult {
  const m = MESSAGES[lang]
  const o = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const c = (typeof o.customer === 'object' && o.customer !== null ? o.customer : {}) as Record<string, unknown>
  const errors: OrderErrors = {}

  const config = parseCakeConfig(o.config)
  if (!config) errors.config = m.config
  else if (!prices.flavors.some((f) => f.id === config.flavor)) {
    errors.config = m.flavor
  } else if (needsQuote(config)) errors.config = cakeNote('tieredQuote', lang)

  const name = str(c.name)
  if (name.length < 3) errors.name = m.name

  const phone = normalizePhone(str(c.phone))
  if (!PHONE_RE.test(phone)) errors.phone = m.phone

  const email = str(c.email)
  if (!EMAIL_RE.test(email)) errors.email = m.email

  const fulfillment: Fulfillment = FULFILLMENT_IDS.includes(o.fulfillment as Fulfillment)
    ? (o.fulfillment as Fulfillment)
    : 'pickup'

  const address = fulfillment === 'pickup' ? '' : str(o.address)
  if (fulfillment !== 'pickup' && address.length < 8) errors.address = m.address

  const date = str(o.date)
  const earliest = earliestOrderDate(today)
  if (!DATE_RE.test(date)) errors.date = m.date
  else if (date < earliest) errors.date = m.dateEarly

  const inscription = str(o.inscription)
  if (inscription.length > (config ? inscriptionMax(config) : INSCRIPTION_MAX_ANY)) {
    errors.inscription = inscriptionError(config, lang)
  }

  const notes = str(o.notes)
  if (notes.length > NOTES_MAX) errors.notes = m.notes

  if (o.acceptTerms !== true) errors.acceptTerms = m.acceptTerms

  const photo = config !== null && hasPhoto(config)
  if (photo && o.photoRights !== true) errors.photo = m.photoRights

  if (Object.keys(errors).length > 0 || !config) return { ok: false, errors }

  return {
    ok: true,
    order: {
      config,
      customer: { name, phone, email },
      fulfillment,
      address,
      date,
      inscription,
      notes,
      acceptTerms: true,
      ...(photo ? { photoRights: true } : {}),
    },
  }
}

export function deliveryFee(fulfillment: Fulfillment, cakeTotal: number, prices: PriceTable): number {
  if (fulfillment === 'pickup' || cakeTotal > prices.delivery.freeOver) return 0
  return fulfillment === 'deliveryCluj' ? prices.delivery.cluj : prices.delivery.outside
}

export interface OrderQuote {
  cake: PriceBreakdown
  delivery: number
  /** Suma de plată, în lei */
  total: number
}

/**
 * Totalul de plată. Pe server se apelează DOAR cu o comandă trecută prin validateOrder
 * și cu prețurile citite din baza de date.
 */
export function quoteOrder(order: Pick<OrderRequest, 'config' | 'fulfillment'>, prices: PriceTable): OrderQuote {
  const cake = calculatePrice(order.config, prices)
  const delivery = deliveryFee(order.fulfillment, cake.total, prices)
  return { cake, delivery, total: cake.total + delivery }
}
