// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { handle } from '../../supabase/functions/netopia-ipn/index.ts';
import { mapNetopiaStatus, publicKeyFromCertificate } from '../../supabase/functions/_shared/netopia.ts';
import { NOW, POS, fakeServices } from './paymentFakes.js';

const b64 = (bytes) => Buffer.from(bytes).toString('base64');
const b64url = (data) => Buffer.from(data).toString('base64url');
const pem = (label, der) => `-----BEGIN ${label}-----\n${b64(der).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;

// A key pair made for the test, standing in for NETOPIA's
const keys = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-512' },
  true,
  ['sign', 'verify']
);
const publicKeyPem = pem('PUBLIC KEY', new Uint8Array(await crypto.subtle.exportKey('spki', keys.publicKey)));

// The Verification-token NETOPIA sends: a JWT (RS512) over the exact body
async function token(rawBody, claims = {}) {
  const digest = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(rawBody));
  const now = Math.floor(NOW.getTime() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS512', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({ iss: 'NETOPIA Payments', aud: [POS], sub: b64(new Uint8Array(digest)), iat: now, exp: now + 300, ...claims })
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(signature))}`;
}

const ORDER = 'ODT-ABCD2345';
const ipnBody = (status, amount = 479) =>
  JSON.stringify({ order: { orderID: ORDER }, payment: { status, amount, ntpID: 'NTP-7', currency: 'RON' } });

function setup() {
  const services = fakeServices({ env: { paymentMode: 'netopia', netopiaApiKey: 'key', netopiaPublicKey: publicKeyPem } });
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
    payment_provider: 'netopia',
    provider_payment_id: 'NTP-7',
    emailed_at: null,
  });
  const notify = async (rawBody, verification) =>
    handle(
      new Request('https://fn.test/netopia-ipn', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(verification ? { 'Verification-token': verification } : {}) },
        body: rawBody,
      }),
      services.deps
    );
  return { ...services, notify, order: () => services.db.orders.get(ORDER) };
}

describe('netopia-ipn', () => {
  it('a signed "paid" notification marks the order paid and emails the shop', async () => {
    const { notify, order, db, emails } = setup();
    const body = ipnBody(3);
    const res = await notify(body, await token(body));
    expect(await res.json()).toEqual({ errorType: 0, errorCode: null, errorMessage: '' });
    expect(order()).toMatchObject({ status: 'paid', provider_status: 3 });
    expect(db.events).toEqual([expect.objectContaining({ order_id: ORDER, provider: 'netopia', accepted: true, amount: 479 })]);
    expect(emails().map((e) => e.to[0])).toEqual(['shop@test.ro', 'ana@example.com']);
  });

  it('rejects a body changed after NETOPIA signed it', async () => {
    const { notify, order, db } = setup();
    const signed = await token(ipnBody(12));
    const res = await notify(ipnBody(3), signed);
    expect(res.status).toBe(400);
    expect(order().status).toBe('pending');
    expect(db.events).toEqual([expect.objectContaining({ accepted: false, note: expect.stringMatching(/modified/) })]);
  });

  it('rejects a missing token, another point of sale, another issuer and an expired token', async () => {
    const { notify, order } = setup();
    const body = ipnBody(3);
    expect((await notify(body, null)).status).toBe(400);
    expect((await notify(body, await token(body, { aud: ['OTHER-POS'] }))).status).toBe(400);
    expect((await notify(body, await token(body, { iss: 'Someone' }))).status).toBe(400);
    expect((await notify(body, await token(body, { exp: Math.floor(NOW.getTime() / 1000) - 3600 }))).status).toBe(400);
    expect(order().status).toBe('pending');
  });

  it('rejects a token signed with another key', async () => {
    const { notify, order } = setup();
    const other = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-512' },
      true,
      ['sign']
    );
    const body = ipnBody(3);
    const [h, p] = (await token(body)).split('.');
    const forged = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', other.privateKey, new TextEncoder().encode(`${h}.${p}`));
    expect((await notify(body, `${h}.${p}.${b64url(new Uint8Array(forged))}`)).status).toBe(400);
    expect(order().status).toBe('pending');
  });

  it('a paid amount different from the total leaves the order for the shop to check', async () => {
    const { notify, order, db } = setup();
    const body = ipnBody(3, 1);
    const res = await notify(body, await token(body));
    expect(res.status).toBe(200);
    expect(order().status).toBe('pending');
    expect(db.events[0]).toMatchObject({ accepted: false, amount: 1 });
  });

  it('a late "declined" does not undo a payment; a refund does', async () => {
    const { notify, order } = setup();
    for (const status of [3, 12]) {
      const body = ipnBody(status);
      await notify(body, await token(body));
    }
    expect(order().status).toBe('paid');
    const refund = ipnBody(17);
    await notify(refund, await token(refund));
    expect(order().status).toBe('refunded');
  });

  it('maps NETOPIA statuses conservatively', () => {
    expect([3, 5].map(mapNetopiaStatus)).toEqual(['paid', 'paid']);
    expect([4, 11, 12, 23].map(mapNetopiaStatus)).toEqual(['failed', 'failed', 'failed', 'failed']);
    expect([1, 2, 6, 14, 15].map(mapNetopiaStatus)).toEqual([null, null, null, null, null]);
  });

  it('reads the public key from a certificate, as NETOPIA provides it', () => {
    // Self-signed test certificate (openssl req -x509) and its public key
    const der = (text) => Buffer.from(text.replace(/-----[^-]+-----|\s/g, ''), 'base64');
    expect(b64(publicKeyFromCertificate(new Uint8Array(der(TEST_CERTIFICATE))))).toBe(b64(der(TEST_CERTIFICATE_KEY)));
  });
});

const TEST_CERTIFICATE = `-----BEGIN CERTIFICATE-----
MIIDLTCCAhWgAwIBAgIUDFx7q3HME8iVT65PewsgJ2HeXD4wDQYJKoZIhvcNAQEL
BQAwJTEjMCEGA1UEAwwaVGVzdCBORVRPUElBIElQTiAoZml4dHVyZSkwIBcNMjYx
MjEyMTUxMDA0WhgPMjEyNjExMTgxNTEwMDRaMCUxIzAhBgNVBAMMGlRlc3QgTkVU
T1BJQSBJUE4gKGZpeHR1cmUpMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKC
AQEA1Fhk5LoJODpKG+OmrfDBd2ERUfLzvgXuhh0BsG+lClJg6SXmXoAfjKenk1Pk
YhD7jQ24T51JwLvUaDwX/MbgTKqBGpeeMmPwG4NJa1zPW77esfAVwO5oH3HBCVc1
tS1Fu5CYQvjOxrDGyc8rLAVTTp3cvCLUjvVRxUNZHHYUDVNxKP6dy4lm0MWmkrxK
+xP/XiBBP2Qr1mTNc1YshsJOaOu8W4I8WHpjuoNacsIusrPmN9BjJNnoHc07uisC
ZfQs4K9Ym4qXVK2wkNFBo6EQu5be+LZqozV5jphmrjM91Nx37ql8WZfyEvJ2XFgJ
vCWjnmHPi6IwHmRWnaeypjJGSQIDAQABo1MwUTAdBgNVHQ4EFgQU+G7H/Dx+DSQH
8UA+Poyhqmp8iOYwHwYDVR0jBBgwFoAU+G7H/Dx+DSQH8UA+Poyhqmp8iOYwDwYD
VR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAQEAEcXqF35Q23q3w/Jbli/m
DY0RN1anAWZzqAD8QP30AVhJqMMH9JzoDDfBizfj5zttwEK6vbf3rSg1WUHYMnMr
nnVX50axzQ1kcMZZyUZ0AAv8kTdFWKzT+4yNWGL2+k7tNI8lw0KQLQKoBMsHUdWQ
hEd9Hx/lDsUUP1EiZsQq/ZWB4cLNWFy0iE/lzclRFc1r8MBBidCTgpienDUlmbUJ
lMhArWaA+kK7K6HkyiUysmloryh37hAhNbhhU1yz6jT5TDkJT/4Z+fxNwj321/F8
2ss1qWwlbZPTs2br/fuzJ0wk+Ejry+PQTyHpKOJqwBAd2BbrU38b5MpHtarERDQR
JA==
-----END CERTIFICATE-----`;

const TEST_CERTIFICATE_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA1Fhk5LoJODpKG+OmrfDB
d2ERUfLzvgXuhh0BsG+lClJg6SXmXoAfjKenk1PkYhD7jQ24T51JwLvUaDwX/Mbg
TKqBGpeeMmPwG4NJa1zPW77esfAVwO5oH3HBCVc1tS1Fu5CYQvjOxrDGyc8rLAVT
Tp3cvCLUjvVRxUNZHHYUDVNxKP6dy4lm0MWmkrxK+xP/XiBBP2Qr1mTNc1YshsJO
aOu8W4I8WHpjuoNacsIusrPmN9BjJNnoHc07uisCZfQs4K9Ym4qXVK2wkNFBo6EQ
u5be+LZqozV5jphmrjM91Nx37ql8WZfyEvJ2XFgJvCWjnmHPi6IwHmRWnaeypjJG
SQIDAQAB
-----END PUBLIC KEY-----`;
