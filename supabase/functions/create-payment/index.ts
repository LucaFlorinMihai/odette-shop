// create-payment: comenzile din configuratorul de tort (/configurator-tort) și plata lor.
// Site-ul e static, deci tot ce ține de bani se întâmplă aici, cu service role.
//
// Toate cererile sunt POST cu JSON (site-ul le trimite cu supabase.functions.invoke):
//
//   { action: 'create', order, language, photo? }
//     photo: doar cu poza comestibilă, JPEG în base64 (browserul îl micșorează); se verifică
//     din nou aici și se salvează în bucket-ul privat cake-photos (vezi _shared/photo.ts).
//     Validează comanda, recalculează totalul din prețurile din baza de date (niciodată
//     din ce trimite browserul), o salvează în cake_orders cu status „pending” și pornește
//     plata. → 200 { orderId, total, paymentUrl, mode }
//       paymentUrl: pagina de plată NETOPIA sau Stripe; null în modul de test (plata se simulează
//       în pagină, cu action 'test-payment')
//     → 400 { error: 'invalid', errors: { câmp: mesaj } }
//
//   { action: 'status', orderId }
//     Pentru pagina la care revine clientul: doar afișează statusul, nu îl decide.
//     → 200 { orderId, status, total, date }   (fără date personale)
//
//   { action: 'test-payment', orderId, result: 'paid' | 'failed' }
//     Doar cu PAYMENT_MODE=test, doar pentru comenzile făcute în modul de test.
//
// Secrete (Supabase → Edge Functions → Secrets):
//   PAYMENT_MODE           test (plată simulată, fără bani), netopia sau stripe. Fără el plata
//                          online e oprită: un site nou nu acceptă comenzi neplătite din greșeală.
//   NETOPIA_API_KEY        din contul NETOPIA (sandbox)
//   NETOPIA_POS_SIGNATURE  semnătura punctului de vânzare
//   NETOPIA_BASE_URL       opțional, implicit sandbox-ul
//   NETOPIA_PUBLIC_KEY     pentru netopia-ipn (verificarea semnăturii)
//   STRIPE_SECRET_KEY      cheia secretă Stripe, DOAR de test (sk_test_…); una reală e refuzată
//   STRIPE_WEBHOOK_SECRET  pentru stripe-webhook (whsec_…)
//   RESEND_API_KEY, ENQUIRY_TO, ENQUIRY_FROM   e-mailurile, ca la submit-enquiry
// SUPABASE_URL și SUPABASE_SERVICE_ROLE_KEY sunt puse de Supabase.

import { hasPhoto, photoMessage, todayInRomania, quoteOrder, validateOrder } from '../_shared/order.ts'
import { PHOTO_MAX_BASE64, decodeJpeg, photoPath } from '../_shared/photo.ts'
import {
  allowedOrigin,
  applyPayment,
  cors,
  database,
  envFromDeno,
  getOrder,
  isOrderId,
  loadPrices,
  photoStorage,
  purgeOldPhotos,
  SITE_URL,
  type Deps,
  type OrderRow,
} from '../_shared/payments.ts'
import { NetopiaError, startNetopiaPayment } from '../_shared/netopia.ts'
import { StripeError, isStripeTestKey, startStripePayment } from '../_shared/stripe.ts'

export type { Deps }

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // fără 0/O și 1/I, ușor de dictat la telefon
const MAX_PER_PHONE_HOUR = 5
const MAX_PER_HOUR = 60
const SHOP_PHONE = '0756 157 067'
/** Corpul cererii: comanda (câțiva KB) plus, cel mult, poza în base64 */
const MAX_BODY = 20000 + PHOTO_MAX_BASE64

/** Id scurt și greu de ghicit, ex.: ODT-7KQ2M9XH */
export function newOrderId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return `ODT-${Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('')}`
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const origin = req.headers.get('origin')
  const headers = cors(origin)
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } })
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST') return reply(405, { error: 'method' })

  let body: Record<string, unknown>
  try {
    const raw = await req.text()
    if (raw.length > MAX_BODY) return reply(413, { error: 'too_large' })
    body = JSON.parse(raw)
    if (!body || typeof body !== 'object') throw new Error('not an object')
  } catch {
    return reply(400, { error: 'invalid', errors: {} })
  }

  const { env } = deps
  const db = database(deps)
  const now = deps.now()

  try {
    if (body.action === 'status') {
      const order = isOrderId(body.orderId) ? await getOrder(db, body.orderId) : null
      if (!order) return reply(404, { error: 'not_found' })
      return reply(200, { orderId: order.id, status: order.status, total: Number(order.total_lei), date: order.pickup_date })
    }

    if (body.action === 'test-payment') {
      if (env.paymentMode !== 'test') return reply(403, { error: 'test_mode_off' })
      const order = isOrderId(body.orderId) ? await getOrder(db, body.orderId) : null
      if (!order || order.payment_provider !== 'test') return reply(404, { error: 'not_found' })
      const paid = body.result === 'paid'
      const status = await applyPayment(deps, db, order, {
        status: paid ? 'paid' : 'failed',
        provider: 'test',
        providerStatus: paid ? 3 : 12,
        providerPaymentId: null,
        amount: Number(order.total_lei),
        payload: { simulated: paid ? 'paid' : 'failed' },
      })
      return reply(200, { orderId: order.id, status })
    }

    if (body.action !== 'create') return reply(400, { error: 'invalid', errors: {} })
    if (env.paymentMode === 'off') return reply(503, { error: 'payments_off' })
    if (env.paymentMode === 'netopia' && (!env.netopiaApiKey || !env.netopiaPosSignature)) {
      console.error('PAYMENT_MODE=netopia needs NETOPIA_API_KEY and NETOPIA_POS_SIGNATURE')
      return reply(503, { error: 'payments_off' })
    }
    if (env.paymentMode === 'stripe' && !isStripeTestKey(env.stripeSecretKey)) {
      console.error('PAYMENT_MODE=stripe needs a test STRIPE_SECRET_KEY (sk_test_…)')
      return reply(503, { error: 'payments_off' })
    }

    // Prețurile de acum, din baza de date; orice preț trimis de browser e ignorat
    const prices = await loadPrices(db)
    const lang = body.language === 'en' ? 'en' : 'ro'
    const result = validateOrder(body.order, prices, todayInRomania(now), lang)
    if (!result.ok) return reply(400, { error: 'invalid', errors: result.errors })
    const { order } = result

    // Poza comestibilă: un JPEG întreg și mic, verificat după conținut. Fără topping, o ignorăm.
    const photo = hasPhoto(order.config) ? decodeJpeg(body.photo) : null
    if (hasPhoto(order.config) && !photo) {
      return reply(400, { error: 'invalid', errors: { photo: photoMessage(body.photo ? 'photoInvalid' : 'photo', lang) } })
    }

    // Limite, ca un robot să nu umple tabelul de comenzi
    const countSince = async (filter: string) => {
      const since = new Date(now.getTime() - 3600 * 1000).toISOString()
      const res = await db(`cake_orders?select=id&created_at=gte.${encodeURIComponent(since)}${filter}`, {
        method: 'HEAD',
        headers: { Prefer: 'count=exact' },
      })
      if (!res.ok) throw new Error(`count failed: HTTP ${res.status}`)
      return Number((res.headers.get('content-range') || '').split('/')[1]) || 0
    }
    if (
      (await countSince(`&customer_phone=eq.${encodeURIComponent(order.customer.phone)}`)) >= MAX_PER_PHONE_HOUR ||
      (await countSince('')) >= MAX_PER_HOUR
    ) {
      return reply(429, { error: 'too_many' })
    }

    await purgeOldPhotos(deps, db, todayInRomania(now))

    const quote = quoteOrder(order, prices)
    const id = newOrderId()
    if (photo) {
      const saved = await photoStorage(deps)(photoPath(id), {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' },
        body: photo,
      })
      if (!saved.ok) throw new Error(`photo upload failed: HTTP ${saved.status} ${await saved.text()}`)
    }
    const row: OrderRow = {
      id,
      status: 'pending',
      language: body.language === 'en' ? 'en' : 'ro',
      customer_name: order.customer.name,
      customer_phone: order.customer.phone,
      customer_email: order.customer.email,
      fulfillment: order.fulfillment,
      address: order.address,
      pickup_date: order.date,
      inscription: order.inscription,
      notes: order.notes,
      quote,
      total_lei: quote.total,
      payment_provider: env.paymentMode,
      provider_payment_id: null,
      emailed_at: null,
    }
    const saved = await db('cake_orders', {
      method: 'POST',
      // photo_path doar când există: comenzile fără poză merg și pe o bază fără coloana nouă
      body: JSON.stringify({
        ...row,
        config: order.config,
        emailed_at: undefined,
        ...(photo ? { photo_path: photoPath(id) } : {}),
      }),
    })
    if (!saved.ok) throw new Error(`insert failed: HTTP ${saved.status} ${await saved.text()}`)

    if (env.paymentMode === 'test') {
      return reply(200, { orderId: row.id, total: quote.total, paymentUrl: null, mode: 'test' })
    }

    // Clientul revine pe site-ul de pe care a comandat (inclusiv localhost și preview-urile Vercel)
    const site = allowedOrigin(origin) ?? SITE_URL
    const returnUrl = `${site}/configurator-tort?comanda=${encodeURIComponent(row.id)}`
    try {
      if (env.paymentMode === 'stripe') {
        const started = await startStripePayment(deps.fetch, env.stripeSecretKey, row, {
          successUrl: returnUrl,
          cancelUrl: `${returnUrl}&anulat=1`,
        })
        await db(`cake_orders?id=eq.${encodeURIComponent(row.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ provider_payment_id: started.sessionId }),
        })
        return reply(200, { orderId: row.id, total: quote.total, paymentUrl: started.paymentUrl, mode: 'stripe' })
      }

      const started = await startNetopiaPayment(
        deps.fetch,
        { baseUrl: env.netopiaBaseUrl, apiKey: env.netopiaApiKey, posSignature: env.netopiaPosSignature },
        row,
        {
          notifyUrl: `${env.supabaseUrl}/functions/v1/netopia-ipn`,
          returnUrl,
        },
        now,
      )
      if (started.ntpId) {
        await db(`cake_orders?id=eq.${encodeURIComponent(row.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ provider_payment_id: started.ntpId }),
        })
      }
      return reply(200, { orderId: row.id, total: quote.total, paymentUrl: started.paymentUrl, mode: 'netopia' })
    } catch (error) {
      console.error(`${row.id}: payment did not start`, error)
      await db(`cake_orders?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'failed' }),
      })
      return reply(502, {
        error: error instanceof NetopiaError || error instanceof StripeError ? 'payment_refused' : 'server',
        message: `Plata nu a putut fi inițiată. Încearcă din nou sau sună-ne la ${SHOP_PHONE}.`,
        // Pe localhost (dezvoltare) arătăm și motivul dat de procesator, ca să se poată depana
        ...(origin?.startsWith('http://localhost:') && error instanceof Error ? { detail: error.message } : {}),
      })
    }
  } catch (error) {
    console.error(error)
    return reply(500, { error: 'server' })
  }
}

const deno = (globalThis as any).Deno
if (deno) {
  deno.serve((req: Request) =>
    handle(req, { env: envFromDeno((name) => deno.env.get(name)), fetch, now: () => new Date() }),
  )
}
