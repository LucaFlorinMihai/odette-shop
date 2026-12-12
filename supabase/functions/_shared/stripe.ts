// Plata prin Stripe Checkout (doar în modul de test, pentru prototip): pagina de plată e
// găzduită de Stripe, deci datele cardului nu trec niciodată prin site sau prin funcții.
//
//   create-payment  → startStripePayment(): creează o sesiune Checkout în lei, cu suma
//                     calculată pe server, și trimite clientul pe pagina Stripe.
//   stripe-webhook  → verifyStripeSignature() + stripeResult(): Stripe anunță rezultatul,
//                     iar statusul comenzii se schimbă doar după ce semnătura e verificată.
//
// Nu folosim SDK-ul Stripe: două cereri HTTP și un HMAC, cu fetch și Web Crypto, ca restul
// funcțiilor (și ca testele să ruleze fără rețea).

import type { OrderRow, OrderStatus } from './payments.ts'

export const STRIPE_API = 'https://api.stripe.com'

export class StripeError extends Error {}
export class StripeSignatureError extends Error {}

/** Acceptăm doar chei de test: prototipul nu are voie să încaseze bani reali. */
export function isStripeTestKey(key: string): boolean {
  return /^(sk|rk)_test_/.test(key)
}

/** Corp application/x-www-form-urlencoded cu chei imbricate, cum îl vrea API-ul Stripe. */
export function stripeForm(params: Record<string, string | number>): string {
  return Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')
}

export interface StripeStart {
  sessionId: string
  paymentUrl: string
}

/** Creează sesiunea Stripe Checkout pentru comanda salvată. Suma vine din baza de date. */
export async function startStripePayment(
  fetchFn: typeof fetch,
  secretKey: string,
  order: OrderRow,
  urls: { successUrl: string; cancelUrl: string },
): Promise<StripeStart> {
  if (!isStripeTestKey(secretKey)) throw new StripeError('STRIPE_SECRET_KEY must be a test key (sk_test_…)')
  const amount = Math.round(Number(order.total_lei) * 100) // bani
  if (!Number.isInteger(amount) || amount <= 0) throw new StripeError(`invalid total ${order.total_lei}`)

  const name = order.language === 'en' ? `Custom cake ${order.id}` : `Tort personalizat ${order.id}`
  const body = stripeForm({
    mode: 'payment',
    success_url: urls.successUrl,
    cancel_url: urls.cancelUrl,
    client_reference_id: order.id,
    customer_email: order.customer_email,
    locale: order.language === 'en' ? 'en' : 'ro',
    'line_items[0][quantity]': 1,
    'line_items[0][price_data][currency]': 'ron',
    'line_items[0][price_data][unit_amount]': amount,
    'line_items[0][price_data][product_data][name]': name,
    'metadata[order_id]': order.id,
    'payment_intent_data[metadata][order_id]': order.id,
  })

  const res = await fetchFn(`${STRIPE_API}/v1/checkout/sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': `checkout-${order.id}`,
    },
    body,
  })
  const data = (await res.json().catch(() => ({}))) as { id?: unknown; url?: unknown; error?: { message?: string } }
  if (!res.ok || typeof data.id !== 'string' || typeof data.url !== 'string') {
    throw new StripeError(`Stripe refused the session: HTTP ${res.status} ${data.error?.message ?? ''}`.trim())
  }
  return { sessionId: data.id, paymentUrl: data.url }
}

// ---------------------------------------------------------------------------------------
// Webhook
// ---------------------------------------------------------------------------------------

const TOLERANCE_SECONDS = 300

const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('')

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** Semnătura v1 pentru „t.corp”, ca la Stripe (HMAC-SHA256 cu secretul webhook-ului). */
export async function stripeSignature(secret: string, timestamp: number, rawBody: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${rawBody}`)))
}

/**
 * Verifică antetul Stripe-Signature („t=…,v1=…”) pe corpul exact cum a venit.
 * Respinge semnăturile greșite și pe cele mai vechi de 5 minute (reluări).
 */
export async function verifyStripeSignature(
  header: string | null,
  rawBody: string,
  secret: string,
  nowMs: number,
): Promise<void> {
  if (!header) throw new StripeSignatureError('missing Stripe-Signature')
  let timestamp = NaN
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const [name, value] = part.split('=', 2).map((s) => s.trim())
    if (name === 't') timestamp = Number(value)
    if (name === 'v1' && value) signatures.push(value)
  }
  if (!Number.isFinite(timestamp) || signatures.length === 0) throw new StripeSignatureError('malformed Stripe-Signature')
  if (Math.abs(nowMs / 1000 - timestamp) > TOLERANCE_SECONDS) throw new StripeSignatureError('timestamp outside tolerance')
  const expected = await stripeSignature(secret, timestamp, rawBody)
  if (!signatures.some((s) => sameText(s, expected))) throw new StripeSignatureError('signature mismatch')
}

export interface StripeOutcome {
  orderId: string | null
  status: OrderStatus | null
  /** Suma raportată de Stripe, în lei */
  amount: number | null
  paymentId: string | null
}

type StripeObject = {
  id?: unknown
  object?: unknown
  client_reference_id?: unknown
  metadata?: { order_id?: unknown } | null
  payment_status?: unknown
  amount_total?: unknown
  amount?: unknown
  currency?: unknown
  payment_intent?: unknown
}

const lei = (value: unknown, currency: unknown) =>
  typeof value === 'number' && currency === 'ron' ? value / 100 : null

/**
 * Ce înseamnă un eveniment Stripe pentru comanda noastră.
 * status null = evenimentul nu schimbă nimic (îl păstrăm doar în istoric).
 */
export function stripeResult(event: { type?: unknown; data?: { object?: StripeObject } }): StripeOutcome {
  const obj = event.data?.object ?? {}
  const fromMeta = typeof obj.metadata?.order_id === 'string' ? obj.metadata.order_id : null
  const orderId = fromMeta ?? (typeof obj.client_reference_id === 'string' ? obj.client_reference_id : null)
  const intent = typeof obj.payment_intent === 'string' ? obj.payment_intent : null

  switch (event.type) {
    case 'checkout.session.completed':
      return {
        orderId,
        // Cardul e plătit imediat; metodele întârziate vin cu async_payment_succeeded
        status: obj.payment_status === 'paid' ? 'paid' : null,
        amount: lei(obj.amount_total, obj.currency),
        paymentId: intent,
      }
    case 'checkout.session.async_payment_succeeded':
      return { orderId, status: 'paid', amount: lei(obj.amount_total, obj.currency), paymentId: intent }
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired':
      return { orderId, status: 'failed', amount: null, paymentId: intent }
    case 'payment_intent.payment_failed':
      // Card refuzat. Clientul poate reîncerca pe aceeași pagină: o plată reușită ulterior
      // mută comanda din „failed” în „paid”.
      return { orderId, status: 'failed', amount: null, paymentId: typeof obj.id === 'string' ? obj.id : null }
    default:
      return { orderId, status: null, amount: null, paymentId: null }
  }
}
