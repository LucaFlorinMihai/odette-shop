// NETOPIA Payments, API v2: pornirea plății și verificarea notificării (IPN).
//
// Surse: specificația OpenAPI (https://secure.sandbox.netopia-payments.com/spec), SDK-ul
// oficial Go (github.com/netopiapayments/go-sdk, ipn.go) și aplicația exemplu oficială JS
// (github.com/netopiapayments/sample-app-js).
//
//  1. POST {base}/payment/card/start, antet Authorization: <API key> → payment.paymentURL
//  2. Clientul plătește pe pagina NETOPIA și revine la redirectUrl.
//  3. NETOPIA trimite rezultatul la notifyUrl: corp JSON + antetul „Verification-token”,
//     un JWT RS512 semnat de NETOPIA. Verificăm semnătura, iss = „NETOPIA Payments”,
//     aud = POS signature și sub = SHA-512 (base64) al corpului exact primit.
//
// Doar Web Crypto (fără node:crypto), ca să ruleze la fel în Supabase (Deno) și în Vitest.

import type { OrderRow, OrderStatus } from './payments.ts'

/** Codurile de status NETOPIA (din SDK-urile oficiale) */
export const NETOPIA_STATUS = {
  NEW: 1,
  OPENED: 2,
  PAID: 3,
  CANCELED: 4,
  CONFIRMED: 5,
  PENDING: 6,
  CREDIT: 8,
  ERROR: 11,
  DECLINED: 12,
  FRAUD: 13,
  PENDING_AUTH: 14,
  AUTH_3D: 15,
  REVERSED: 17,
  EXPIRED: 23,
} as const

/**
 * Statusul NETOPIA → statusul comenzii. Conservator: doar 3 (plătit) și 5 (confirmat)
 * înseamnă „plătit”; statusurile intermediare (în verificare, 3-D Secure) nu schimbă nimic.
 */
export function mapNetopiaStatus(status: number): OrderStatus | null {
  switch (status) {
    case NETOPIA_STATUS.PAID:
    case NETOPIA_STATUS.CONFIRMED:
      return 'paid'
    case NETOPIA_STATUS.CANCELED:
    case NETOPIA_STATUS.ERROR:
    case NETOPIA_STATUS.DECLINED:
    case NETOPIA_STATUS.EXPIRED:
      return 'failed'
    case NETOPIA_STATUS.CREDIT:
    case NETOPIA_STATUS.REVERSED:
      return 'refunded'
    default:
      return null
  }
}

// ---------------------------------------------------------------------------------------
// Pornirea plății
// ---------------------------------------------------------------------------------------

function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/)
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] }
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1] }
}

function toE164(phone: string): string {
  if (phone.startsWith('+')) return phone
  if (phone.startsWith('0040')) return `+${phone.slice(2)}`
  if (phone.startsWith('0')) return `+4${phone}`
  return phone
}

export interface PaymentUrls {
  /** Unde trimite NETOPIA rezultatul (funcția netopia-ipn) */
  notifyUrl: string
  /** Unde revine clientul (pagina configuratorului) */
  returnUrl: string
}

/** Corpul cererii /payment/card/start */
export function buildStartRequest(order: OrderRow, posSignature: string, urls: PaymentUrls, now: Date) {
  const { firstName, lastName } = splitName(order.customer_name)
  const party = {
    email: order.customer_email,
    phone: toE164(order.customer_phone),
    firstName,
    lastName,
    city: 'Cluj-Napoca',
    country: 642,
    countryName: 'Romania',
    state: 'Cluj',
    postalCode: '',
    details: order.fulfillment === 'pickup' ? 'Ridicare din laborator' : order.address,
  }
  return {
    config: {
      emailTemplate: '',
      emailSubject: '',
      notifyUrl: urls.notifyUrl,
      redirectUrl: urls.returnUrl,
      language: order.language,
    },
    payment: {
      options: { installments: 0, bonus: 0 },
      // Câmpuri de card goale = clientul introduce cardul pe pagina NETOPIA
      // (ca în aplicația exemplu oficială)
      instrument: { type: 'card', account: '', expMonth: 12, expYear: 2022, secretCode: '', token: '' },
      data: {},
    },
    order: {
      ntpID: null,
      posSignature,
      dateTime: now.toISOString(),
      description: `Tort personalizat Odette Confiserie, comanda ${order.id}`,
      orderID: order.id,
      amount: Number(order.total_lei),
      currency: 'RON',
      billing: party,
      shipping: party,
      installments: { selected: 0, available: [0] },
      data: {},
    },
  }
}

export class NetopiaError extends Error {}

/** Cere plata la NETOPIA; întoarce pagina de plată și id-ul plății. */
export async function startNetopiaPayment(
  fetchImpl: typeof fetch,
  cfg: { baseUrl: string; apiKey: string; posSignature: string },
  order: OrderRow,
  urls: PaymentUrls,
  now: Date,
): Promise<{ paymentUrl: string; ntpId: string | null }> {
  const res = await fetchImpl(`${cfg.baseUrl}/payment/card/start`, {
    method: 'POST',
    headers: { Authorization: cfg.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(buildStartRequest(order, cfg.posSignature, urls, now)),
  })
  const data = (await res.json().catch(() => ({}))) as {
    payment?: { ntpID?: string; paymentURL?: string }
    error?: { code?: string; message?: string }
  }
  const paymentUrl = data.payment?.paymentURL
  if (!res.ok || !paymentUrl) {
    throw new NetopiaError(
      `NETOPIA refused the payment (HTTP ${res.status}, code ${data.error?.code ?? '?'}: ${data.error?.message ?? 'no message'})`,
    )
  }
  return { paymentUrl, ntpId: data.payment?.ntpID ?? null }
}

// ---------------------------------------------------------------------------------------
// Verificarea notificării (IPN)
// ---------------------------------------------------------------------------------------

export class VerificationError extends Error {}

const JWT_HASH: Record<string, string> = { RS256: 'SHA-256', RS384: 'SHA-384', RS512: 'SHA-512' }
const CLOCK_SKEW_S = 60

const base64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
const base64UrlToBytes = (b64url: string) => {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/')
  return base64ToBytes(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
}
const bytesToBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
/** O copie cu propriul ArrayBuffer, cum o vrea Web Crypto */
const own = (bytes: Uint8Array): ArrayBuffer => bytes.slice().buffer as ArrayBuffer

function decodeJson(part: string): Record<string, unknown> {
  try {
    return JSON.parse(new TextDecoder().decode(base64UrlToBytes(part)))
  } catch {
    throw new VerificationError('unreadable IPN token')
  }
}

// Un element DER: eticheta și unde încep / se termină conținutul
function readDer(der: Uint8Array, offset: number) {
  let length = der[offset + 1]
  let header = 2
  if (length & 0x80) {
    const bytes = length & 0x7f
    length = 0
    for (let i = 0; i < bytes; i++) length = length * 256 + der[offset + 2 + i]
    header += bytes
  }
  return { tag: der[offset], start: offset, content: offset + header, end: offset + header + length }
}
function derChildren(der: Uint8Array, parent: ReturnType<typeof readDer>) {
  const out = []
  for (let p = parent.content; p < parent.end; ) {
    const child = readDer(der, p)
    out.push(child)
    p = child.end
  }
  return out
}

/** Cheia publică (SubjectPublicKeyInfo) dintr-un certificat X.509, cum îl dă NETOPIA. */
export function publicKeyFromCertificate(der: Uint8Array): Uint8Array {
  const [tbs] = derChildren(der, readDer(der, 0))
  const fields = derChildren(der, tbs)
  // tbsCertificate: [0] version (opțional), serial, algoritm, emitent, validitate, subiect, cheia
  const spki = fields[fields[0].tag === 0xa0 ? 6 : 5]
  return der.slice(spki.start, spki.end)
}

/** PEM („CERTIFICATE” sau „PUBLIC KEY”) → cheie pentru verificare */
async function importPublicKey(pem: string, hash: string): Promise<CryptoKey> {
  const body = pem.replace(/-----(BEGIN|END) [A-Z ]+-----/g, '').replace(/\s+/g, '')
  const der = base64ToBytes(body)
  const spki = pem.includes('BEGIN CERTIFICATE') ? publicKeyFromCertificate(der) : der
  return crypto.subtle.importKey('spki', own(spki), { name: 'RSASSA-PKCS1-v1_5', hash }, false, ['verify'])
}

/** Verifică antetul Verification-token pentru corpul exact primit. Întoarce claim-urile. */
export async function verifyNetopiaToken(
  token: string | null,
  rawBody: string,
  publicKeyPem: string,
  posSignature: string,
  nowMs: number,
): Promise<Record<string, unknown>> {
  if (!token) throw new VerificationError('missing Verification-token header')
  const parts = token.split('.')
  if (parts.length !== 3) throw new VerificationError('malformed IPN token')
  const [h, p, s] = parts

  const header = decodeJson(h)
  const hash = JWT_HASH[String(header.alg)]
  if (!hash) throw new VerificationError(`unsupported JWT algorithm: ${String(header.alg)}`)

  let key: CryptoKey
  try {
    key = await importPublicKey(publicKeyPem, hash)
  } catch {
    throw new VerificationError('NETOPIA public key cannot be read (NETOPIA_PUBLIC_KEY)')
  }
  const signed = new TextEncoder().encode(`${h}.${p}`)
  let signature: Uint8Array
  try {
    signature = base64UrlToBytes(s)
  } catch {
    throw new VerificationError('malformed IPN signature')
  }
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, own(signature), signed))) {
    throw new VerificationError('invalid IPN signature')
  }

  const claims = decodeJson(p)
  const now = nowMs / 1000
  if (typeof claims.exp === 'number' && now > claims.exp + CLOCK_SKEW_S) throw new VerificationError('IPN token expired')
  if (typeof claims.nbf === 'number' && now < claims.nbf - CLOCK_SKEW_S) throw new VerificationError('IPN token not valid yet')
  if (claims.iss !== 'NETOPIA Payments') throw new VerificationError('unknown IPN issuer')
  const aud = Array.isArray(claims.aud) ? claims.aud[0] : claims.aud
  if (aud !== posSignature) throw new VerificationError('IPN meant for another point of sale')

  const bodyHash = bytesToBase64(new Uint8Array(await crypto.subtle.digest('SHA-512', new TextEncoder().encode(rawBody))))
  if (claims.sub !== bodyHash) throw new VerificationError('IPN body was modified')
  return claims
}

/** Răspunsul așteptat de NETOPIA (bibliotecile oficiale): errorType 0 = în regulă. */
export function ipnReply(ok: boolean, message = ''): Response {
  return new Response(
    JSON.stringify(
      ok
        ? { errorType: 0, errorCode: null, errorMessage: '' }
        : { errorType: 2, errorCode: 0x10000101, errorMessage: message || 'verification failed' },
    ),
    { status: ok ? 200 : 400, headers: { 'Content-Type': 'application/json' } },
  )
}
