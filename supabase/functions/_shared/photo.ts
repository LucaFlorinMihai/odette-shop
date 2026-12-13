// Poza comestibilă: ce primește funcția de plată de la browser și cum o păstrează.
//
// Browserul micșorează poza (cel mult 1600 px) și o trimite ca JPEG, în base64, lângă comandă.
// Aici verificăm din nou tot, după conținut (nu după nume sau tip declarat): un JPEG întreg,
// de cel mult PHOTO_MAX_BYTES. Poza se salvează în bucket-ul PRIVAT cake-photos
// (supabase/hackathon/03_configurator.sql), pe care îl citește doar service role.

/** Cât poate avea poza, în octeți (la fel ca file_size_limit al bucket-ului) */
export const PHOTO_MAX_BYTES = 1_600_000
/** Aceeași limită, în caractere base64 */
export const PHOTO_MAX_BASE64 = Math.ceil(PHOTO_MAX_BYTES / 3) * 4

export const PHOTO_BUCKET = 'cake-photos'

/** Pozele se șterg la atâtea zile după data tortului */
export const PHOTO_KEEP_DAYS = 30

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

/** Base64 → octeți, doar dacă e un JPEG întreg de cel mult PHOTO_MAX_BYTES; altfel null. */
export function decodeJpeg(value: unknown): Uint8Array | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > PHOTO_MAX_BASE64) return null
  if (value.length % 4 !== 0 || !BASE64.test(value)) return null
  let binary: string
  try {
    binary = atob(value)
  } catch {
    return null
  }
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  if (bytes.length < 128 || bytes.length > PHOTO_MAX_BYTES) return null
  // JPEG: începe cu FF D8 FF și se termină cu FF D9
  const n = bytes.length
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null
  if (bytes[n - 2] !== 0xff || bytes[n - 1] !== 0xd9) return null
  return bytes
}

/** Octeți → base64 (pentru atașamentul din e-mail), pe bucăți, ca să nu depășim stiva. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

/** Numele fișierului din bucket pentru o comandă */
export const photoPath = (orderId: string) => `${orderId}.jpg`
