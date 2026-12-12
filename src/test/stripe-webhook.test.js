// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { handle as createPayment } from '../../supabase/functions/create-payment/index.ts';
import { handle } from '../../supabase/functions/stripe-webhook/index.ts';
import { isStripeTestKey, stripeResult, stripeSignature } from '../../supabase/functions/_shared/stripe.ts';
import { NOW, fakeServices, validOrder } from './paymentFakes.js';

const SECRET = 'whsec_test_secret';
const KEY = 'sk_test_fake';
const ORDER = 'ODT-ABCD2345';
const nowSeconds = Math.floor(NOW.getTime() / 1000);

// The Stripe-Signature header Stripe sends: t=<seconds>,v1=<HMAC of "t.body">
const signed = async (rawBody, { secret = SECRET, t = nowSeconds } = {}) =>
  `t=${t},v1=${await stripeSignature(secret, t, rawBody)}`;

const event = (type, object, extra = {}) =>
  JSON.stringify({ id: `evt_${type}`, type, livemode: false, data: { object }, ...extra });

const paidSession = (amountTotal = 47900) => ({
  id: 'cs_test_1',
  object: 'checkout.session',
  client_reference_id: ORDER,
  metadata: { order_id: ORDER },
  payment_status: 'paid',
  amount_total: amountTotal,
  currency: 'ron',
  payment_intent: 'pi_test_1',
});

function setup() {
  const services = fakeServices({ env: { paymentMode: 'stripe', stripeSecretKey: KEY, stripeWebhookSecret: SECRET } });
  services.db.orders.set(ORDER, {
    id: ORDER,
    status: 'pending',
    language: 'ro',
    customer_name: 'Ana Pop',
    customer_phone: '0756123456',
    customer_email: 'ana@example.com',
    fulfillment: 'pickup',
    address: '',
    pickup_date: '2026-12-20',
    inscription: '',
    notes: '',
    quote: { cake: { lines: [], total: 479, weightKg: 2.3 }, delivery: 0, total: 479 },
    total_lei: '479.00',
    payment_provider: 'stripe',
    provider_payment_id: 'cs_test_1',
    emailed_at: null,
  });
  const notify = async (rawBody, signature) =>
    handle(
      new Request('https://fn.test/stripe-webhook', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(signature ? { 'Stripe-Signature': signature } : {}) },
        body: rawBody,
      }),
      services.deps
    );
  return { ...services, notify, order: () => services.db.orders.get(ORDER) };
}

describe('create-payment with PAYMENT_MODE=stripe', () => {
  const create = (deps) =>
    createPayment(
      new Request('https://fn.test/create-payment', {
        method: 'POST',
        headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'create', order: validOrder(), language: 'en' }),
      }),
      deps
    );

  it('opens a Stripe Checkout session in lei for the total computed on the server', async () => {
    const { deps, db, calls } = fakeServices({ env: { paymentMode: 'stripe', stripeSecretKey: KEY } });
    const res = await create(deps);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ mode: 'stripe', paymentUrl: 'https://checkout.stripe.test/c/pay/cs_test_1' });

    const stripeCall = calls.find((c) => c.url === 'https://api.stripe.com/v1/checkout/sessions');
    expect(stripeCall.headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(stripeCall.headers['Idempotency-Key']).toBe(`checkout-${body.orderId}`);
    expect(stripeCall.body).toMatchObject({
      mode: 'payment',
      'line_items[0][price_data][currency]': 'ron',
      'line_items[0][price_data][unit_amount]': String(body.total * 100),
      'metadata[order_id]': body.orderId,
      client_reference_id: body.orderId,
      customer_email: 'ana@example.com',
      locale: 'en',
      success_url: `http://localhost:3000/configurator-tort?comanda=${body.orderId}`,
      cancel_url: `http://localhost:3000/configurator-tort?comanda=${body.orderId}&anulat=1`,
    });
    expect(db.orders.get(body.orderId)).toMatchObject({
      status: 'pending',
      payment_provider: 'stripe',
      provider_payment_id: 'cs_test_1',
    });
  });

  it('refuses to start with a live Stripe key, and saves nothing', async () => {
    expect(isStripeTestKey('sk_live_x')).toBe(false);
    expect(isStripeTestKey('sk_test_x')).toBe(true);
    const { deps, db } = fakeServices({ env: { paymentMode: 'stripe', stripeSecretKey: 'sk_live_real' } });
    const res = await create(deps);
    expect(res.status).toBe(503);
    expect(db.orders.size).toBe(0);
  });

  it('marks the order failed when Stripe refuses the session', async () => {
    const services = fakeServices({
      env: { paymentMode: 'stripe', stripeSecretKey: KEY },
      stripe: () => new Response(JSON.stringify({ error: { message: 'bad' } }), { status: 400 }),
    });
    const res = await create(services.deps);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('payment_refused');
    expect([...services.db.orders.values()][0].status).toBe('failed');
  });
});

describe('stripe-webhook', () => {
  it('a signed checkout.session.completed marks the order paid and emails the shop', async () => {
    const { notify, order, db, emails } = setup();
    const body = event('checkout.session.completed', paidSession());
    const res = await notify(body, await signed(body));
    expect(res.status).toBe(200);
    expect(order()).toMatchObject({ status: 'paid', provider_payment_id: 'pi_test_1' });
    expect(db.events.at(-1)).toMatchObject({ order_id: ORDER, provider: 'stripe', amount: 479, accepted: true });
    expect(emails().map((e) => e.to[0])).toEqual(['shop@test.ro', 'ana@example.com']);
  });

  it('a declined card marks the order failed; paying afterwards still confirms it', async () => {
    const { notify, order } = setup();
    const declined = event('payment_intent.payment_failed', { id: 'pi_test_1', metadata: { order_id: ORDER } });
    await notify(declined, await signed(declined));
    expect(order().status).toBe('failed');

    const paid = event('checkout.session.completed', paidSession());
    await notify(paid, await signed(paid));
    expect(order().status).toBe('paid');
  });

  it('a late failure never undoes a confirmed payment', async () => {
    const { notify, order } = setup();
    const paid = event('checkout.session.completed', paidSession());
    await notify(paid, await signed(paid));
    const expired = event('checkout.session.expired', { ...paidSession(), payment_status: 'unpaid' });
    await notify(expired, await signed(expired));
    expect(order().status).toBe('paid');
  });

  it('a different amount does not confirm the order', async () => {
    const { notify, order, db } = setup();
    const body = event('checkout.session.completed', paidSession(100));
    await notify(body, await signed(body));
    expect(order().status).toBe('pending');
    expect(db.events.at(-1)).toMatchObject({ accepted: false });
  });

  it('rejects a missing, forged, old or live notification and changes nothing', async () => {
    const { notify, order, db } = setup();
    const body = event('checkout.session.completed', paidSession());
    const live = event('checkout.session.completed', paidSession(), { livemode: true });
    const responses = [
      await notify(body, null),
      await notify(body, await signed(body, { secret: 'whsec_wrong' })),
      await notify(body, await signed(body, { t: nowSeconds - 3600 })),
      await notify(body.replace('47900', '100'), await signed(body)),
      await notify(live, await signed(live)),
    ];
    expect(responses.map((r) => r.status)).toEqual([400, 400, 400, 400, 400]);
    expect(order().status).toBe('pending');
    expect(db.events.every((e) => e.accepted === false)).toBe(true);
  });

  it('acknowledges events that are not about one of our orders', async () => {
    const { notify, order } = setup();
    const body = event('customer.created', { id: 'cus_1' });
    const res = await notify(body, await signed(body));
    expect(res.status).toBe(200);
    expect(order().status).toBe('pending');
  });

  it('is switched off without STRIPE_WEBHOOK_SECRET', async () => {
    const { deps } = fakeServices({ env: { paymentMode: 'stripe' } });
    const res = await handle(new Request('https://fn.test/stripe-webhook', { method: 'POST', body: '{}' }), deps);
    expect(res.status).toBe(503);
  });

  it('reads an unpaid completed session as "no change yet"', () => {
    expect(stripeResult({ type: 'checkout.session.completed', data: { object: { ...paidSession(), payment_status: 'unpaid' } } }))
      .toMatchObject({ orderId: ORDER, status: null });
  });
});
