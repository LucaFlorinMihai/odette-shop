// Ce au în comun create-payment, netopia-ipn și stripe-webhook: accesul la baza de date (service role),
// CORS, prețurile, aplicarea unui rezultat de plată pe comandă și e-mailurile de confirmare.
// Totul primește fetch și ora din afară (Deps), ca testele să ruleze fără rețea
// (src/test/create-payment.test.js, src/test/netopia-ipn.test.js, src/test/stripe-webhook.test.js).

import {
  FLAVOR_PRODUCTS_REST_QUERY,
  PRICE_ROW_SELECT,
  formatLei,
  priceTableFromRows,
  type PriceTable,
} from './cake.ts'
import type { OrderQuote } from './order.ts'
import { PHOTO_BUCKET, PHOTO_KEEP_DAYS, bytesToBase64 } from './photo.ts'

export type PaymentMode = 'test' | 'netopia' | 'stripe' | 'off'

export type Env = {
  supabaseUrl: string
  serviceKey: string
  /** PAYMENT_MODE: „test” (plată simulată), „netopia” sau „stripe”. Altceva = plata online e oprită. */
  paymentMode: PaymentMode
  netopiaApiKey: string
  netopiaPosSignature: string
  /** Cheia publică NETOPIA (PEM: certificat sau „PUBLIC KEY”), pentru semnătura IPN */
  netopiaPublicKey: string
  netopiaBaseUrl: string
  /** Cheia secretă Stripe; acceptăm doar chei de test (sk_test_…) */
  stripeSecretKey: string
  /** Secretul webhook-ului Stripe (whsec_…), pentru semnătura notificărilor */
  stripeWebhookSecret: string
  resendKey: string
  /** Unde merge e-mailul cu comanda plătită (ca la submit-enquiry: ENQUIRY_TO) */
  shopEmail: string
  from: string
}

export type Deps = { env: Env; fetch: typeof fetch; now: () => Date }

export const NETOPIA_SANDBOX = 'https://secure.sandbox.netopia-payments.com'
export const SITE_URL = 'https://www.odette-confiserie.ro'
const SUBJECT_PREFIX = '[Comanda Site]' // ca la submit-enquiry: începutul fiecărui subiect trimis de site
const SHOP_PHONE = '0756 157 067'

/** Citește variabilele funcției (Supabase → Edge Functions → Secrets). */
export function envFromDeno(get: (name: string) => string | undefined): Env {
  const env = (name: string, fallback = '') => get(name) || fallback
  const mode = env('PAYMENT_MODE').trim().toLowerCase()
  return {
    supabaseUrl: env('SUPABASE_URL'),
    serviceKey: env('SUPABASE_SERVICE_ROLE_KEY'),
    paymentMode: mode === 'test' || mode === 'netopia' || mode === 'stripe' ? mode : 'off',
    netopiaApiKey: env('NETOPIA_API_KEY'),
    netopiaPosSignature: env('NETOPIA_POS_SIGNATURE'),
    netopiaPublicKey: env('NETOPIA_PUBLIC_KEY').replace(/\\n/g, '\n'),
    netopiaBaseUrl: env('NETOPIA_BASE_URL', NETOPIA_SANDBOX).replace(/\/+$/, ''),
    stripeSecretKey: env('STRIPE_SECRET_KEY').trim(),
    stripeWebhookSecret: env('STRIPE_WEBHOOK_SECRET').trim(),
    resendKey: env('RESEND_API_KEY'),
    // Fără spații, ghilimele sau rânduri noi lipite din greșeală în Dashboard
    shopEmail: env('ENQUIRY_TO', 'odette.confiserie@gmail.com').trim().replace(/^["']+|["']+$/g, ''),
    from: env('ENQUIRY_FROM', 'Odette Confiserie <onboarding@resend.dev>'),
  }
}

// ---------------------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------------------

const ORIGINS = [
  /^https:\/\/(www\.)?odette-confiserie\.ro$/,
  /^https:\/\/odette-shop-[a-z0-9-]+-sehiges-projects\.vercel\.app$/,
  /^http:\/\/localhost:\d+$/,
]

/** Originea site-ului care a trimis cererea, dacă e una de-a noastră. */
export function allowedOrigin(origin: string | null): string | null {
  return origin && ORIGINS.some((re) => re.test(origin)) ? origin : null
}

export const cors = (origin: string | null): Record<string, string> => ({
  'Access-Control-Allow-Origin': allowedOrigin(origin) ?? SITE_URL,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
})

/** Cereri REST către Supabase cu service role (ocolește RLS; nu ajunge niciodată în browser). */
export function database(deps: Deps) {
  const { supabaseUrl, serviceKey } = deps.env
  return (path: string, init: RequestInit = {}) =>
    deps.fetch(`${supabaseUrl}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    })
}
export type Db = ReturnType<typeof database>

/** Fișierele din bucket-ul privat al pozelor comestibile, cu service role. */
export function photoStorage(deps: Deps) {
  const { supabaseUrl, serviceKey } = deps.env
  return (path: string, init: RequestInit = {}) =>
    deps.fetch(`${supabaseUrl}/storage/v1/object/${PHOTO_BUCKET}/${path}`, {
      ...init,
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, ...init.headers },
    })
}

async function rows<T>(db: Db, path: string): Promise<T[]> {
  const res = await db(path)
  if (!res.ok) throw new Error(`GET ${path.split('?')[0]} failed: HTTP ${res.status} ${await res.text()}`)
  return (await res.json()) as T[]
}

/** Prețurile de acum, din baza de date: exact ce vede și site-ul. */
export async function loadPrices(db: Db): Promise<PriceTable> {
  const [priceRows, flavorRows] = await Promise.all([
    rows<never>(db, `cake_option_prices?select=${PRICE_ROW_SELECT}`),
    rows<never>(db, FLAVOR_PRODUCTS_REST_QUERY),
  ])
  const result = priceTableFromRows(priceRows, flavorRows)
  if (!result.ok) throw new Error(`missing prices: ${result.missing.join(', ')}`)
  return result.prices
}

// ---------------------------------------------------------------------------------------
// Comenzi
// ---------------------------------------------------------------------------------------

export type OrderStatus = 'pending' | 'paid' | 'failed' | 'refunded'

/** Rândul din cake_orders, cât ne trebuie aici */
export interface OrderRow {
  id: string
  status: OrderStatus
  language: 'ro' | 'en'
  customer_name: string
  customer_phone: string
  customer_email: string
  fulfillment: string
  address: string
  pickup_date: string
  inscription: string
  notes: string
  quote: OrderQuote
  total_lei: number | string
  payment_provider: string
  provider_payment_id: string | null
  emailed_at: string | null
  /** Poza comestibilă, în bucket-ul cake-photos (null = fără poză sau deja ștearsă) */
  photo_path?: string | null
}

const ORDER_ID = /^ODT-[A-Z0-9]{8}$/
export const isOrderId = (value: unknown): value is string => typeof value === 'string' && ORDER_ID.test(value)

export async function getOrder(db: Db, id: string): Promise<OrderRow | null> {
  if (!isOrderId(id)) return null
  const [order] = await rows<OrderRow>(db, `cake_orders?id=eq.${encodeURIComponent(id)}&select=*`)
  return order ?? null
}

/** O plată confirmată nu mai poate deveni „eșuată” din cauza unei notificări întârziate. */
export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false
  if (from === 'paid') return to === 'refunded'
  if (from === 'refunded') return false
  return true
}

export interface PaymentResult {
  status: OrderStatus | null
  provider: string
  providerStatus: number | null
  providerPaymentId: string | null
  /** Suma raportată de procesator, în lei */
  amount: number | null
  payload: unknown
}

/**
 * Aplică un rezultat de plată pe comandă și îl păstrează în cake_payment_events.
 * O sumă diferită de total nu confirmă comanda: rămâne în așteptare, cofetăria verifică.
 * Când comanda devine plătită pleacă e-mailurile (cofetăria și clientul).
 */
export async function applyPayment(deps: Deps, db: Db, order: OrderRow, result: PaymentResult): Promise<OrderStatus> {
  const now = deps.now().toISOString()
  const total = Number(order.total_lei)
  let status = result.status
  let note: string | null = null
  if (status === 'paid' && result.amount !== null && Math.abs(result.amount - total) > 0.009) {
    note = `suma plătită ${result.amount} ≠ total ${total}: comanda rămâne în așteptare`
    console.warn(`${order.id}: ${note}`)
    status = null
  }

  const event = await db('cake_payment_events', {
    method: 'POST',
    body: JSON.stringify({
      order_id: order.id,
      provider: result.provider,
      provider_status: result.providerStatus,
      amount: result.amount,
      accepted: note === null,
      note,
      payload: result.payload ?? null,
    }),
  })
  if (!event.ok) console.error(`${order.id}: payment event not saved: HTTP ${event.status} ${await event.text()}`)

  const changes: Record<string, unknown> = {
    provider_status: result.providerStatus,
    provider_payment_id: result.providerPaymentId ?? order.provider_payment_id,
    payment_updated_at: now,
  }
  const moves = status !== null && canTransition(order.status, status)
  if (moves) changes.status = status
  const saved = await db(`cake_orders?id=eq.${encodeURIComponent(order.id)}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  })
  if (!saved.ok) throw new Error(`order update failed: HTTP ${saved.status} ${await saved.text()}`)
  if (!moves) return order.status

  console.info(`${order.id}: ${order.status} → ${status}`)
  if (status === 'paid' && !order.emailed_at) await sendPaidEmails(deps, db, order)
  return status as OrderStatus
}

// ---------------------------------------------------------------------------------------
// E-mailuri (Resend, ca submit-enquiry). Fără RESEND_API_KEY comanda e salvată, fără e-mail.
// ---------------------------------------------------------------------------------------

const dayRo = (iso: string) =>
  new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  )

const FULFILLMENT_LABELS: Record<string, string> = {
  pickup: 'Ridicare din laborator (Strada Câmpului 133, Cluj-Napoca)',
  deliveryCluj: 'Livrare în Cluj-Napoca',
  deliveryOutside: 'Livrare în afara orașului',
}

function orderLines(order: OrderRow): string[] {
  const quote = order.quote
  return [
    ...quote.cake.lines.map((l) => `• ${l.label}${l.included ? '' : `: ${formatLei(l.value)}`}`),
    `• Livrare: ${quote.delivery ? formatLei(quote.delivery) : 'gratuită'}`,
    `Total plătit: ${formatLei(Number(order.total_lei))}`,
  ]
}

/** E-mailul pentru cofetărie: tot ce trebuie ca să facă tortul. */
export function shopEmailFor(order: OrderRow) {
  const when = dayRo(order.pickup_date)
  return {
    subject: `Tort plătit ${order.id}: ${order.customer_name}, ${when}`,
    text: [
      `Comanda ${order.id} a fost plătită online.`,
      '',
      `Client: ${order.customer_name}`,
      `Telefon: ${order.customer_phone}`,
      `E-mail: ${order.customer_email}`,
      `Data: ${when}`,
      `${FULFILLMENT_LABELS[order.fulfillment] ?? order.fulfillment}${order.address ? `: ${order.address}` : ''}`,
      order.inscription ? `Mesaj pe tort: „${order.inscription}”` : null,
      order.photo_path
        ? `Poză comestibilă: atașată la acest e-mail (și în Supabase → Storage → ${PHOTO_BUCKET}/${order.photo_path}).`
        : null,
      order.notes ? `Observații: ${order.notes}` : null,
      '',
      'Tortul:',
      ...orderLines(order),
      '',
      '—',
      'Toate comenzile: Supabase → Table Editor → cake_orders.',
    ].filter((l): l is string => l !== null),
  }
}

/** Confirmarea pentru client. */
export function customerEmailFor(order: OrderRow) {
  return {
    subject: `Confirmare comandă ${order.id}`,
    text: [
      `Bună, ${order.customer_name}!`,
      '',
      `Am primit plata pentru comanda ${order.id}. Tortul tău va fi gata pe ${dayRo(order.pickup_date)}.`,
      FULFILLMENT_LABELS[order.fulfillment] ?? '',
      '',
      ...orderLines(order),
      '',
      `Pentru orice întrebare, sună-ne la ${SHOP_PHONE}.`,
      'Odette Confiserie',
    ],
  }
}

async function sendPaidEmails(deps: Deps, db: Db, order: OrderRow) {
  const { resendKey, shopEmail, from } = deps.env
  if (!resendKey) {
    console.warn('RESEND_API_KEY is not set: order paid, no email sent')
    return
  }
  type Attachment = { filename: string; content: string }
  const send = (to: string, message: { subject: string; text: string[] | string }, attachments: Attachment[] = []) =>
    deps.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `${SUBJECT_PREFIX} ${message.subject}`,
        text: Array.isArray(message.text) ? message.text.join('\n') : message.text,
        ...(attachments.length ? { attachments } : {}),
      }),
    })
  try {
    // Poza comestibilă merge doar la cofetărie, ca atașament
    const attachments: Attachment[] = []
    if (order.photo_path) {
      const photo = await photoStorage(deps)(order.photo_path)
      if (photo.ok) {
        attachments.push({ filename: order.photo_path, content: bytesToBase64(new Uint8Array(await photo.arrayBuffer())) })
      } else console.error(`${order.id}: photo not attached: HTTP ${photo.status}`)
    }
    const [shop, customer] = await Promise.all([
      send(shopEmail, shopEmailFor(order), attachments),
      send(order.customer_email, customerEmailFor(order)),
    ])
    if (!shop.ok) console.error(`${order.id}: shop email failed: HTTP ${shop.status} ${await shop.text()}`)
    if (!customer.ok) console.error(`${order.id}: customer email failed: HTTP ${customer.status} ${await customer.text()}`)
    // emailed_at = cofetăria a aflat de comandă
    if (shop.ok) {
      await db(`cake_orders?id=eq.${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ emailed_at: deps.now().toISOString() }),
      })
    }
  } catch (error) {
    // Plata e deja salvată: un e-mail eșuat nu trebuie să o anuleze
    console.error(`${order.id}: emails failed`, error)
  }
}

// ---------------------------------------------------------------------------------------
// Pozele comestibile se șterg la PHOTO_KEEP_DAYS zile după data tortului (date personale).
// Rulează la fiecare comandă nouă, câte puțin, și nu oprește niciodată comanda.
// ---------------------------------------------------------------------------------------

export async function purgeOldPhotos(deps: Deps, db: Db, today: Date, limit = 20): Promise<number> {
  const cutoff = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - PHOTO_KEEP_DAYS))
    .toISOString()
    .slice(0, 10)
  try {
    const res = await db(`cake_orders?select=id,photo_path&photo_path=not.is.null&pickup_date=lt.${cutoff}&limit=${limit}`)
    if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text()}`)
    const old = (await res.json()) as { id: string; photo_path: string }[]
    const files = photoStorage(deps)
    let removed = 0
    for (const { id, photo_path } of old) {
      const gone = await files(photo_path, { method: 'DELETE' })
      // 404 / 400 „not found”: fișierul nu mai e acolo, doar ștergem referința
      if (!gone.ok && gone.status !== 404 && gone.status !== 400) {
        console.error(`${id}: photo not deleted: HTTP ${gone.status}`)
        continue
      }
      await db(`cake_orders?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ photo_path: null }),
      })
      removed++
    }
    if (removed) console.info(`deleted ${removed} old cake photo(s)`)
    return removed
  } catch (error) {
    console.error('old photos not purged', error)
    return 0
  }
}
