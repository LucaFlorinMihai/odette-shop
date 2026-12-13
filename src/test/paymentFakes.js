// A fake Supabase (REST and Storage, in memory), NETOPIA and Resend for the payment function tests.
// Every call is recorded; nothing leaves the machine.
import { CATALOG_CAKES, seedPriceRows } from '../configurator/test/seedPrices.ts';

export const NOW = new Date('2026-12-12T10:00:00Z');
export const POS = 'TEST-POS-SIGNATURE';

export const baseEnv = {
  supabaseUrl: 'https://db.test',
  serviceKey: 'service',
  paymentMode: 'test',
  netopiaApiKey: '',
  netopiaPosSignature: POS,
  netopiaPublicKey: '',
  netopiaBaseUrl: 'https://netopia.test',
  stripeSecretKey: '',
  stripeWebhookSecret: '',
  resendKey: 'resend',
  shopEmail: 'shop@test.ro',
  from: 'Shop <shop@test.ro>',
};

export const validOrder = () => ({
  config: {
    shape: 'heart',
    size: 'medium',
    tiers: 1,
    flavor: 'tort-carrot-cake',
    frostingStyle: 'smooth',
    frostingColor: 'butter',
    toppings: ['drip'],
    showCutaway: true,
  },
  customer: { name: 'Ana Pop', phone: '0756 123 456', email: 'ana@example.com' },
  fulfillment: 'pickup',
  address: '',
  date: '2026-12-20',
  inscription: 'La mulți ani!',
  notes: '',
  acceptTerms: true,
});

const eqParam = (url, name) => {
  const value = url.searchParams.get(name);
  return value && value.startsWith('eq.') ? decodeURIComponent(value.slice(3)) : null;
};

export function fakeServices({ env = {}, counts = [0, 0], netopia = null, stripe = null } = {}) {
  const db = {
    prices: seedPriceRows(),
    products: CATALOG_CAKES,
    orders: new Map(),
    events: [],
    /** Storage: bucket-ul cake-photos (cale → octeți) */
    photos: new Map(),
  };
  const calls = [];
  const remainingCounts = [...counts];

  const fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method || 'GET';
    const storage = url.pathname.match(/^\/storage\/v1\/object\/cake-photos\/(.+)$/);
    if (url.origin === 'https://db.test' && storage) {
      const path = decodeURIComponent(storage[1]);
      calls.push({ url: url.toString(), method, body: null, headers: init.headers || {} });
      if (method === 'POST') {
        if (db.photos.has(path)) return new Response('{"error":"Duplicate"}', { status: 409 });
        db.photos.set(path, new Uint8Array(init.body));
        return new Response('{}', { status: 200 });
      }
      if (!db.photos.has(path)) return new Response('{"error":"not_found"}', { status: 400 });
      if (method === 'DELETE') {
        db.photos.delete(path);
        return new Response('[]', { status: 200 });
      }
      return new Response(db.photos.get(path), { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }
    const body = url.origin === 'https://api.stripe.com' || !init.body ? null : JSON.parse(init.body);
    calls.push({ url: url.toString(), method, body, headers: init.headers || {} });
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status });

    if (url.origin === 'https://db.test') {
      const table = url.pathname.replace('/rest/v1/', '');
      if (table === 'cake_option_prices') return json(db.prices);
      if (table === 'products') return json(db.products);
      if (table === 'cake_orders') {
        if (method === 'HEAD') {
          return new Response(null, { status: 200, headers: { 'content-range': `*/${remainingCounts.shift() ?? 0}` } });
        }
        if (method === 'POST') {
          db.orders.set(body.id, { emailed_at: null, provider_status: null, ...body });
          return json(null, 201);
        }
        const id = eqParam(url, 'id');
        if (method === 'PATCH') {
          db.orders.set(id, { ...db.orders.get(id), ...body });
          return new Response(null, { status: 204 });
        }
        // Pozele vechi: photo_path=not.is.null&pickup_date=lt.YYYY-MM-DD
        const before = url.searchParams.get('pickup_date');
        if (url.searchParams.get('photo_path') === 'not.is.null' && before?.startsWith('lt.')) {
          return json(
            [...db.orders.values()]
              .filter((o) => o.photo_path && o.pickup_date < before.slice(3))
              .map((o) => ({ id: o.id, photo_path: o.photo_path }))
          );
        }
        return json(db.orders.has(id) ? [db.orders.get(id)] : []);
      }
      if (table === 'cake_payment_events' && method === 'POST') {
        db.events.push(body);
        return json(null, 201);
      }
      return json({ message: `unexpected ${method} ${table}` }, 500);
    }
    if (url.origin === 'https://netopia.test') {
      return netopia ? netopia(body) : json({ payment: { ntpID: 'NTP-1', paymentURL: 'https://netopia.test/pay/1' } });
    }
    if (url.origin === 'https://api.stripe.com') {
      const form = Object.fromEntries(new URLSearchParams(String(init.body || '')));
      calls[calls.length - 1].body = form;
      return stripe
        ? stripe(form, init.headers || {})
        : json({ id: 'cs_test_1', url: 'https://checkout.stripe.test/c/pay/cs_test_1' });
    }
    if (url.origin === 'https://api.resend.com') return json({ id: 'email-1' });
    return json({ message: 'unexpected host' }, 500);
  };

  return {
    db,
    calls,
    deps: { env: { ...baseEnv, ...env }, fetch, now: () => NOW },
    emails: () => calls.filter((c) => c.url.startsWith('https://api.resend.com')).map((c) => c.body),
  };
}

/** Un JPEG mic (începe cu FF D8 FF, se termină cu FF D9), în base64, ca de la browser */
export const tinyJpeg = (size = 400) => {
  const bytes = new Uint8Array(size).fill(0x42);
  bytes.set([0xff, 0xd8, 0xff, 0xe0], 0);
  bytes.set([0xff, 0xd9], size - 2);
  return Buffer.from(bytes).toString('base64');
};

export const photoOrder = () => {
  const order = validOrder();
  return { ...order, config: { ...order.config, toppings: ['drip', 'photo'] }, photoRights: true };
};
