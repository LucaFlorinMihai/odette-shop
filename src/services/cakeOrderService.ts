// ---------------------------------------------------------------------------
// Cake Order Service (src/services/cakeOrderService.ts)
//
// Comenzile din configurator: vorbim cu funcția Supabase create-payment
// (supabase/functions/create-payment/index.ts), prin clientul Supabase al site-ului.
//
// Browserul trimite doar comanda, fără preț: funcția validează, recalculează totalul din
// baza de date, salvează comanda și pornește plata. După plată, clientul revine la
// /configurator-tort?comanda=ID, iar statusul se citește tot de la funcție (adresa nu
// e de încredere: statusul îl decide doar confirmarea procesatorului, în netopia-ipn sau
// stripe-webhook).
// ---------------------------------------------------------------------------

import { supabase } from '../config/supabaseClient'
import { photoMessage, type OrderErrors, type OrderRequest } from '../configurator/lib/order'

const FUNCTION = 'create-payment'

export type PaymentMode = 'test' | 'netopia' | 'stripe'

export interface CreateOrderResult {
  orderId: string
  total: number
  /** Pagina de plată NETOPIA sau Stripe; null în modul de test (plata se simulează în pagină) */
  paymentUrl: string | null
  mode: PaymentMode
}

export class OrderValidationError extends Error {
  constructor(public errors: OrderErrors) {
    super('Comanda conține câmpuri invalide.')
  }
}
/** Plata online nu e pornită în Supabase (PAYMENT_MODE lipsă sau funcția nepublicată). */
export class PaymentsOffError extends Error {}
export class TooManyOrdersError extends Error {}

/** Apelează funcția; un răspuns de eroare (4xx/5xx) se întoarce, doar rețeaua aruncă. */
async function call(body: Record<string, unknown>): Promise<{ status: number; data: any }> {
  const { data, error } = await supabase.functions.invoke(FUNCTION, { body })
  if (!error) return { status: 200, data }
  const response = (error as { context?: unknown }).context
  if (response instanceof Response) {
    return { status: response.status, data: await response.json().catch(() => ({})) }
  }
  throw error
}

/** photo: doar cu poza comestibilă, JPEG-ul în base64 (src/configurator/lib/photo.ts) */
export async function createOrder(
  order: OrderRequest,
  language: 'ro' | 'en' = 'ro',
  photo?: string,
): Promise<CreateOrderResult> {
  const { status, data } = await call({ action: 'create', order, language, ...(photo ? { photo } : {}) })
  if (status === 200) return data as CreateOrderResult
  if (status === 400) throw new OrderValidationError(data.errors ?? {})
  if (status === 413) throw new OrderValidationError({ photo: photoMessage('photoInvalid', language) })
  if (status === 429) throw new TooManyOrdersError()
  // 404: funcția nu e publicată încă în proiectul Supabase
  if (status === 503 || status === 404) throw new PaymentsOffError()
  throw new Error(data.message ?? `create-payment: HTTP ${status}`)
}

/** Doar în modul de test: simulează rezultatul plății (funcția refuză când NETOPIA e pornit). */
export async function simulateTestPayment(orderId: string, result: 'paid' | 'failed'): Promise<void> {
  const { status } = await call({ action: 'test-payment', orderId, result })
  if (status !== 200) throw new Error(`test-payment: HTTP ${status}`)
}

/** cancelled: clientul a renunțat pe pagina de plată (Stripe: „înapoi”, ?anulat=1) */
export type PaymentReturn = { orderId: string; cancelled?: boolean }

/** Adresa la care revine clientul după plată: ?comanda=ID (și &anulat=1 dacă a renunțat) */
export function readPaymentReturn(search: string = window.location.search): PaymentReturn | null {
  const params = new URLSearchParams(search)
  const orderId = params.get('comanda')
  if (!orderId || !/^ODT-[A-Z0-9]{8}$/.test(orderId)) return null
  return params.get('anulat') === '1' ? { orderId, cancelled: true } : { orderId }
}

export type OrderStatus = 'pending' | 'paid' | 'failed' | 'refunded'

export interface OrderStatusResult {
  orderId: string
  status: OrderStatus
  total: number
  /** YYYY-MM-DD */
  date: string
}

/** null = comanda nu există */
export async function fetchOrderStatus(orderId: string): Promise<OrderStatusResult | null> {
  const { status, data } = await call({ action: 'status', orderId })
  if (status === 404) return null
  if (status !== 200) throw new Error(`status: HTTP ${status}`)
  return data as OrderStatusResult
}
