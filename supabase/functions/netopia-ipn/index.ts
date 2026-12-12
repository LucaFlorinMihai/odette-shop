// netopia-ipn: NETOPIA trimite aici rezultatul fiecărei plăți (server la server).
// Abia după ce semnătura e verificată cu cheia publică NETOPIA se schimbă statusul comenzii;
// pagina la care revine clientul doar afișează statusul din baza de date.
//
// NETOPIA apelează funcția fără token Supabase, deci se publică fără verificarea JWT:
//   npx supabase functions deploy netopia-ipn --no-verify-jwt
// (setat și în supabase/config.toml). Securitatea vine din semnătura NETOPIA.
//
// Secrete: NETOPIA_PUBLIC_KEY (certificatul sau cheia publică din contul NETOPIA, PEM),
// NETOPIA_POS_SIGNATURE, plus cele pentru e-mail (vezi create-payment).

import { applyPayment, database, envFromDeno, getOrder, isOrderId, type Deps } from '../_shared/payments.ts'
import { VerificationError, ipnReply, mapNetopiaStatus, verifyNetopiaToken } from '../_shared/netopia.ts'

export type { Deps }

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405 })
  const { env } = deps
  if (!env.netopiaPublicKey || !env.netopiaPosSignature) {
    console.error('netopia-ipn needs NETOPIA_PUBLIC_KEY and NETOPIA_POS_SIGNATURE')
    return ipnReply(false, 'not configured')
  }

  // Corpul se citește EXACT cum a venit: hash-ul din token e calculat pe octeții originali
  const rawBody = await req.text()
  const db = database(deps)
  try {
    await verifyNetopiaToken(
      req.headers.get('Verification-token'),
      rawBody,
      env.netopiaPublicKey,
      env.netopiaPosSignature,
      deps.now().getTime(),
    )
    const body = JSON.parse(rawBody) as {
      order?: { orderID?: unknown }
      payment?: { status?: unknown; ntpID?: unknown; amount?: unknown }
    }
    const orderId = body.order?.orderID
    const status = body.payment?.status
    if (!isOrderId(orderId) || typeof status !== 'number') throw new VerificationError('IPN without orderID or status')

    const order = await getOrder(db, orderId)
    if (!order) {
      console.warn(`IPN for unknown order ${orderId}`)
      return ipnReply(false, 'unknown order')
    }
    await applyPayment(deps, db, order, {
      status: mapNetopiaStatus(status),
      provider: 'netopia',
      providerStatus: status,
      providerPaymentId: typeof body.payment?.ntpID === 'string' ? body.payment.ntpID : null,
      amount: typeof body.payment?.amount === 'number' ? body.payment.amount : null,
      payload: body,
    })
    return ipnReply(true)
  } catch (error) {
    if (error instanceof VerificationError || error instanceof SyntaxError) {
      // Păstrăm și notificările respinse: ajută la reclamații și la depanare
      console.warn(`IPN rejected: ${error.message}`)
      await db('cake_payment_events', {
        method: 'POST',
        body: JSON.stringify({
          provider: 'netopia',
          accepted: false,
          note: `rejected: ${error.message}`,
          payload: { body: rawBody.slice(0, 5000) },
        }),
      }).catch(() => undefined)
      return ipnReply(false, error.message)
    }
    console.error(error)
    return ipnReply(false, 'server error')
  }
}

const deno = (globalThis as any).Deno
if (deno) {
  deno.serve((req: Request) =>
    handle(req, { env: envFromDeno((name) => deno.env.get(name)), fetch, now: () => new Date() }),
  )
}
