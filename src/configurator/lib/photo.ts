// ---------------------------------------------------------------------------
// Poza comestibilă, în browser: clientul alege o poză, noi o micșorăm (cel mult 1600 px pe
// latura mare) și o transformăm în JPEG de cel mult PHOTO_MAX_BYTES. Poza rămâne în browser
// (object URL, pentru tortul 3D) până la comandă; abia atunci pleacă, în base64, la funcția
// create-payment, care o verifică din nou și o salvează în bucket-ul privat cake-photos.
// ---------------------------------------------------------------------------

import { PHOTO_MAX_BYTES } from '../../../supabase/functions/_shared/photo.ts'

export { PHOTO_MAX_BYTES }

export interface CakePhoto {
  /** JPEG-ul gata de trimis */
  blob: Blob
  /** Object URL pentru previzualizare (eliberat cu URL.revokeObjectURL) */
  url: string
  width: number
  height: number
}

/** Fișiere mai mari nu le deschidem deloc (o poză de telefon are de obicei 2–8 MB) */
export const PHOTO_SOURCE_MAX_BYTES = 25 * 1024 * 1024
const MAX_SIDE = 1600
const QUALITIES = [0.88, 0.8, 0.7, 0.6, 0.5]

export type PhotoProblem = 'tooLarge' | 'unreadable'

export class PhotoError extends Error {
  constructor(public problem: PhotoProblem) {
    super(problem)
  }
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))

/** Micșorează poza și o face JPEG; aruncă PhotoError dacă nu e o imagine pe care o putem citi. */
export async function preparePhoto(file: File): Promise<CakePhoto> {
  if (file.size > PHOTO_SOURCE_MAX_BYTES) throw new PhotoError('tooLarge')
  if (file.type && !file.type.startsWith('image/')) throw new PhotoError('unreadable')
  let bitmap: ImageBitmap
  try {
    // Poza se întoarce după cum a fost făcută (EXIF), ca pe telefon
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new PhotoError('unreadable')
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new PhotoError('unreadable')
  // Fundal alb sub zonele transparente (PNG): așa se tipărește și foaia de zahăr
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  for (const quality of QUALITIES) {
    const blob = await toJpeg(canvas, quality)
    if (!blob) break
    if (blob.size <= PHOTO_MAX_BYTES) return { blob, url: URL.createObjectURL(blob), width, height }
  }
  throw new PhotoError('unreadable')
}

/** JPEG-ul în base64 (fără prefixul „data:”), cum îl așteaptă funcția de plată */
export function photoToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
