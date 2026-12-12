// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { handle, newOrderId } from '../../supabase/functions/create-payment/index.ts';
import { quoteOrder, validateOrder } from '../../supabase/functions/_shared/order.ts';
import { seedPrices } from '../configurator/test/seedPrices.ts';
import { NOW, fakeServices, validOrder } from './paymentFakes.js';

const send = (deps, body, { method = 'POST', origin = 'http://localhost:3000' } = {}) =>
  handle(
    new Request('https://fn.test/create-payment', {
      method,
      headers: { origin, 'content-type': 'application/json' },
      body: method === 'POST' ? JSON.stringify(body) : undefined,
    }),
    deps
  );

// What the shop should charge for validOrder(), computed with the prices in the database
const expectedTotal = () => {
  const result = validateOrder(validOrder(), seedPrices(), NOW);
  return quoteOrder(result.order, seedPrices()).total;
};

describe('create-payment', () => {
  it('answers the browser preflight for the website', async () => {
    const res = await send(fakeServices().deps, null, { method: 'OPTIONS', origin: 'https://www.odette-confiserie.ro' });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://www.odette-confiserie.ro');
  });

  it('makes short order numbers that are easy to read out on the phone', () => {
    expect(newOrderId()).toMatch(/^ODT-[A-HJ-NP-Z2-9]{8}$/);
  });

  it('refuses orders while PAYMENT_MODE is not set, and saves nothing', async () => {
    const { deps, db } = fakeServices({ env: { paymentMode: 'off' } });
    const res = await send(deps, { action: 'create', order: validOrder() });
    expect(res.status).toBe(503);
    expect(db.orders.size).toBe(0);
  });

  it('saves the order with the total computed from the database, never the browser', async () => {
    const { deps, db } = fakeServices();
    const res = await send(deps, { action: 'create', order: { ...validOrder(), total: 1 }, total: 1 });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ total: expectedTotal(), paymentUrl: null, mode: 'test' });
    // Carrot Cake 2.3 kg × 180 + heart 30 + drip 35, as in 03_configurator.sql
    expect(body.total).toBe(Math.round(2.3 * 180) + 30 + 35);

    const row = db.orders.get(body.orderId);
    expect(row).toMatchObject({
      status: 'pending',
      payment_provider: 'test',
      customer_phone: '0756123456',
      pickup_date: '2026-12-20',
      total_lei: body.total,
      config: validOrder().config,
    });
    expect(row.quote.cake.lines[0].detail).toContain('Carrot Cake');
  });

  it('follows a price changed in Supabase', async () => {
    const { deps, db } = fakeServices();
    db.prices = db.prices.map((r) => (r.category === 'topping' && r.option_id === 'drip' ? { ...r, price: 50 } : r));
    const body = await (await send(deps, { action: 'create', order: validOrder() })).json();
    expect(body.total).toBe(expectedTotal() + 15);
  });

  it('explains what is wrong, field by field', async () => {
    const { deps, db } = fakeServices();
    const order = { ...validOrder(), customer: { name: 'A', phone: '12', email: 'x' } };
    const res = await send(deps, { action: 'create', order });
    expect(res.status).toBe(400);
    expect(Object.keys((await res.json()).errors).sort()).toEqual(['email', 'name', 'phone']);
    expect(db.orders.size).toBe(0);
  });

  it('refuses a cake that is not sold by the kg in the catalogue', async () => {
    const { deps } = fakeServices();
    const order = validOrder();
    order.config.flavor = 'tort-dobos';
    const res = await send(deps, { action: 'create', order });
    expect(res.status).toBe(400);
    expect((await res.json()).errors.config).toBeTruthy();
  });

  it('limits orders per phone number', async () => {
    const { deps, db } = fakeServices({ counts: [5, 5] });
    const res = await send(deps, { action: 'create', order: validOrder() });
    expect(res.status).toBe(429);
    expect(db.orders.size).toBe(0);
  });

  it('tells the return page the status, without personal data', async () => {
    const { deps } = fakeServices();
    const { orderId } = await (await send(deps, { action: 'create', order: validOrder() })).json();
    const res = await send(deps, { action: 'status', orderId });
    expect(await res.json()).toEqual({ orderId, status: 'pending', total: expectedTotal(), date: '2026-12-20' });
    expect((await send(deps, { action: 'status', orderId: 'ODT-NOPE2345' })).status).toBe(404);
    expect((await send(deps, { action: 'status', orderId: "x' or 1=1" })).status).toBe(404);
  });

  it('test payment: marks the order paid, keeps the event and emails the shop and the customer', async () => {
    const { deps, db, emails } = fakeServices();
    const { orderId } = await (await send(deps, { action: 'create', order: validOrder() })).json();
    const res = await send(deps, { action: 'test-payment', orderId, result: 'paid' });
    expect(await res.json()).toEqual({ orderId, status: 'paid' });

    const row = db.orders.get(orderId);
    expect(row.status).toBe('paid');
    expect(row.emailed_at).toBe(NOW.toISOString());
    expect(db.events).toEqual([expect.objectContaining({ order_id: orderId, provider: 'test', accepted: true })]);

    const [shop, customer] = emails();
    expect(shop.to).toEqual(['shop@test.ro']);
    expect(shop.subject).toMatch(/^\[Comanda Site\] Tort plătit ODT-/);
    expect(shop.text).toContain('Telefon: 0756123456');
    expect(shop.text).toContain('Mesaj pe tort: „La mulți ani!”');
    expect(customer.to).toEqual(['ana@example.com']);
    expect(customer.text).toContain('20 decembrie 2026');
  });

  it('a paid order stays paid', async () => {
    const { deps, db } = fakeServices();
    const { orderId } = await (await send(deps, { action: 'create', order: validOrder() })).json();
    await send(deps, { action: 'test-payment', orderId, result: 'paid' });
    await send(deps, { action: 'test-payment', orderId, result: 'failed' });
    expect(db.orders.get(orderId).status).toBe('paid');
  });

  it('without RESEND_API_KEY the payment is saved and no email is sent', async () => {
    const { deps, db, emails } = fakeServices({ env: { resendKey: '' } });
    const { orderId } = await (await send(deps, { action: 'create', order: validOrder() })).json();
    await send(deps, { action: 'test-payment', orderId, result: 'paid' });
    expect(db.orders.get(orderId).status).toBe('paid');
    expect(emails()).toEqual([]);
  });

  it('test payments are impossible once NETOPIA is on', async () => {
    const { deps, db } = fakeServices({ env: { paymentMode: 'netopia', netopiaApiKey: 'key' } });
    db.orders.set('ODT-TEST2345', { id: 'ODT-TEST2345', status: 'pending', payment_provider: 'test', total_lei: 100 });
    const res = await send(deps, { action: 'test-payment', orderId: 'ODT-TEST2345', result: 'paid' });
    expect(res.status).toBe(403);
    expect(db.orders.get('ODT-TEST2345').status).toBe('pending');
  });

  it('NETOPIA: asks for the recomputed amount and sends the customer to the payment page', async () => {
    const { deps, db, calls } = fakeServices({ env: { paymentMode: 'netopia', netopiaApiKey: 'key' } });
    const body = await (await send(deps, { action: 'create', order: validOrder() })).json();
    expect(body).toMatchObject({ paymentUrl: 'https://netopia.test/pay/1', mode: 'netopia' });

    const start = calls.find((c) => c.url === 'https://netopia.test/payment/card/start');
    expect(start.headers.Authorization).toBe('key');
    expect(start.body.order).toMatchObject({ orderID: body.orderId, amount: expectedTotal(), currency: 'RON' });
    expect(start.body.config).toMatchObject({
      notifyUrl: 'https://db.test/functions/v1/netopia-ipn',
      redirectUrl: `http://localhost:3000/configurator-tort?comanda=${body.orderId}`,
    });
    expect(db.orders.get(body.orderId)).toMatchObject({ provider_payment_id: 'NTP-1', payment_provider: 'netopia' });
  });

  it('NETOPIA: an unknown site gets the shop address as the return page', async () => {
    const { deps, calls } = fakeServices({ env: { paymentMode: 'netopia', netopiaApiKey: 'key' } });
    await send(deps, { action: 'create', order: validOrder() }, { origin: 'https://evil.example' });
    const start = calls.find((c) => c.url.endsWith('/payment/card/start'));
    expect(start.body.config.redirectUrl).toMatch(/^https:\/\/www\.odette-confiserie\.ro\/configurator-tort\?comanda=/);
  });

  it('NETOPIA: a refused payment marks the order failed and says what to do', async () => {
    const netopia = () => new Response(JSON.stringify({ error: { code: '99', message: 'bad' } }), { status: 400 });
    const { deps, db } = fakeServices({ env: { paymentMode: 'netopia', netopiaApiKey: 'key' }, netopia });
    const res = await send(deps, { action: 'create', order: validOrder() });
    expect(res.status).toBe(502);
    expect((await res.json()).message).toContain('0756 157 067');
    expect([...db.orders.values()][0].status).toBe('failed');
  });
});
