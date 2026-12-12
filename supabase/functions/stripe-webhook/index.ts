// stripe-webhook: Stripe trimite aici rezultatul plăților (server la server), ca netopia-ipn.
// Statusul comenzii se schimbă doar după ce semnătura Stripe e verificată cu
// STRIPE_WEBHOOK_SECRET; pagina la care revine clientul doar afișează statusul.
//
// Stripe apelează funcția fără token Supabase, deci se publică fără verificarea JWT:
//   npx supabase functions deploy stripe-webhook --no-verify-jwt
// (setat și în supabase/config.toml). Securitatea vine din semnătura Stripe.
//
// În Stripe (Sandbox) → Developers → Webhooks → Add endpoint:
//   URL: https://<proiect>.supabase.co/functions/v1/stripe-webhook
//   Evenimente: checkout.session.completed, checkout.session.expired,
//     checkout.session.async_payment_succeeded, checkout.session.async_payment_failed,
//     payment_intent.payment_failed
// Secretul afișat acolo (whsec_…) devine secretul funcției STRIPE_WEBHOOK_SECRET.

import { applyPayment, database, envFromDeno, getOrder, isOrderId, type Deps } from '../_shared/payments.ts'
import { StripeSignatureError, stripeResult, verifyStripeSignature } from '../_shared/stripe.ts'

export type { Deps }

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405 })
  const { env } = deps
  if (!env.stripeWebhookSecret) {
    console.error('stripe-webhook needs STRIPE_WEBHOOK_SECRET')
    return json(503, { error: 'not configured' })
  }

  // Corpul se citește EXACT cum a venit: semnătura e calculată pe octeții originali
  const rawBody = await req.text()
  const db = database(deps)
  try {
    await verifyStripeSignature(
      req.headers.get('Stripe-Signature'),
      rawBody,
      env.stripeWebhookSecret,
      deps.now().getTime(),
    )
    const event = JSON.parse(rawBody) as { id?: unknown; type?: unknown; livemode?: unknown; data?: { object?: never } }
    if (event.livemode === true) throw new StripeSignatureError('live event refused: only test mode is allowed')

    const outcome = stripeResult(event)
    // Evenimente care nu țin de o comandă de-a noastră: confirmăm primirea, ca Stripe să nu reîncerce
    if (!isOrderId(outcome.orderId)) return json(200, { received: true, ignored: true })

    const order = await getOrder(db, outcome.orderId)
    if (!order) {
      console.warn(`Stripe event for unknown order ${outcome.orderId}`)
      return json(200, { received: true, ignored: true })
    }
    await applyPayment(deps, db, order, {
      status: outcome.status,
      provider: 'stripe',
      providerStatus: null,
      providerPaymentId: outcome.paymentId,
      amount: outcome.amount,
      payload: { id: event.id, type: event.type, object: event.data?.object ?? null },
    })
    return json(200, { received: true })
  } catch (error) {
    if (error instanceof StripeSignatureError || error instanceof SyntaxError) {
      // Păstrăm și notificările respinse: ajută la depanare
      console.warn(`Stripe webhook rejected: ${error.message}`)
      await db('cake_payment_events', {
        method: 'POST',
        body: JSON.stringify({
          provider: 'stripe',
          accepted: false,
          note: `rejected: ${error.message}`,
          payload: { body: rawBody.slice(0, 5000) },
        }),
      }).catch(() => undefined)
      return json(400, { error: error.message })
    }
    // Eroare la noi: 500, ca Stripe să reîncerce mai târziu
    console.error(error)
    return json(500, { error: 'server error' })
  }
}

const deno = (globalThis as any).Deno
if (deno) {
  deno.serve((req: Request) =>
    handle(req, { env: envFromDeno((name) => deno.env.get(name)), fetch, now: () => new Date() }),
  )
}
