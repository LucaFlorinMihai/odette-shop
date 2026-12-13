import { describe, expect, it } from 'vitest'
import { seedPrices } from '../test/seedPrices'
import { defaultConfig } from '../types/cake'
import { deliveryFee, hasPhoto, inscriptionMax, photoMessage, quoteOrder, toIsoDate, validateOrder } from './order'

const PRICES = seedPrices()
const TODAY = new Date(2026, 11, 12) // 12 dec. 2026

const CONFIG = defaultConfig(PRICES)
const validInput = () => ({
  config: CONFIG,
  customer: { name: 'Ana Pop', phone: '0756 123 456', email: 'ana@example.com' },
  fulfillment: 'deliveryCluj',
  address: 'Str. Memorandumului 10, Cluj-Napoca',
  date: '2026-12-15',
  inscription: 'La mulți ani!',
  notes: '',
  acceptTerms: true,
})

describe('validateOrder', () => {
  it('acceptă o comandă completă și normalizează telefonul', () => {
    const r = validateOrder(validInput(), PRICES, TODAY)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.order.customer.phone).toBe('0756123456')
  })

  it('raportează câmpurile lipsă', () => {
    const r = validateOrder({ config: CONFIG }, PRICES, TODAY)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(['acceptTerms', 'date', 'email', 'name', 'phone'])
    }
  })

  it('cere adresa doar la livrare', () => {
    const pickup = validateOrder({ ...validInput(), fulfillment: 'pickup', address: '' }, PRICES, TODAY)
    expect(pickup.ok).toBe(true)
    const delivery = validateOrder({ ...validInput(), address: '' }, PRICES, TODAY)
    expect(delivery.ok).toBe(false)
  })

  it('respinge o dată mai devreme de azi + 2 zile', () => {
    expect(validateOrder({ ...validInput(), date: '2026-12-13' }, PRICES, TODAY).ok).toBe(false)
    expect(validateOrder({ ...validInput(), date: '2026-12-14' }, PRICES, TODAY).ok).toBe(true)
  })

  it('respinge o configurație modificată manual', () => {
    const r = validateOrder({ ...validInput(), config: { ...CONFIG, size: 'huge' } }, PRICES, TODAY)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.config).toBeDefined()
  })

  it('respinge un tort care nu (mai) e în catalog', () => {
    const r = validateOrder({ ...validInput(), config: { ...CONFIG, flavor: 'tort-dobos' } }, PRICES, TODAY)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.config).toMatch(/nu mai este disponibil/)
  })

  it('mesajul pe tort are limita dimensiunii: 25 / 35 / 45 de caractere', () => {
    expect([inscriptionMax({ size: 'small' }), inscriptionMax({ size: 'medium' }), inscriptionMax({ size: 'large' })]).toEqual([
      25, 35, 45,
    ])
    const text = (n: number) => 'x'.repeat(n)
    const order = (size: 'small' | 'medium' | 'large', n: number) =>
      validateOrder({ ...validInput(), config: { ...CONFIG, size }, inscription: text(n) }, PRICES, TODAY)
    expect(order('small', 25).ok).toBe(true)
    expect(order('large', 45).ok).toBe(true)
    const tooLong = order('small', 26)
    expect(tooLong.ok).toBe(false)
    if (!tooLong.ok) {
      expect(tooLong.errors.inscription).toBe('Pentru tortul mic, mesajul poate avea cel mult 25 de caractere.')
    }
    const en = validateOrder({ ...validInput(), config: { ...CONFIG, size: 'medium' }, inscription: text(36) }, PRICES, TODAY, 'en')
    if (!en.ok) expect(en.errors.inscription).toBe('On a medium cake, the message can have at most 35 characters.')
    expect(en.ok).toBe(false)
  })

  it('fără tort valid, mesajul pe tort are limita cea mai mare', () => {
    const r = validateOrder({ ...validInput(), config: null, inscription: 'x'.repeat(46) }, PRICES, TODAY)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.inscription).toBe('Mesajul poate avea cel mult 45 de caractere.')
  })

  it('mesajele de eroare pot fi în engleză', () => {
    const r = validateOrder({ ...validInput(), customer: { name: '', phone: '1', email: 'x' } }, PRICES, TODAY, 'en')
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.name).toBe('Enter your full name.')
      expect(r.errors.email).toBe('Enter a valid email address.')
    }
  })

  it('torturile etajate nu se plătesc online (doar ofertă)', () => {
    const r = validateOrder({ ...validInput(), config: { ...CONFIG, tiers: 2 } }, PRICES, TODAY)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.config).toMatch(/ofertă/)
  })

  it('ignoră orice preț trimis de client', () => {
    const r = validateOrder({ ...validInput(), total: 1 }, PRICES, TODAY)
    expect(r.ok).toBe(true)
    if (r.ok) expect(quoteOrder(r.order, PRICES).total).toBeGreaterThan(1)
  })
})

describe('livrare', () => {
  it('ridicarea este gratuită', () => {
    expect(deliveryFee('pickup', 100, PRICES)).toBe(0)
  })

  it('livrarea e gratuită peste prag', () => {
    expect(deliveryFee('deliveryCluj', PRICES.delivery.freeOver + 1, PRICES)).toBe(0)
    expect(deliveryFee('deliveryCluj', PRICES.delivery.freeOver, PRICES)).toBe(PRICES.delivery.cluj)
    expect(deliveryFee('deliveryOutside', 100, PRICES)).toBe(PRICES.delivery.outside)
  })

  it('totalul include livrarea', () => {
    const q = quoteOrder({ config: CONFIG, fulfillment: 'pickup' }, PRICES)
    expect(q.total).toBe(q.cake.total + q.delivery)
  })
})

describe('toIsoDate', () => {
  it('folosește data locală', () => {
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('poza comestibilă', () => {
  const withPhoto = { ...CONFIG, toppings: ['photo' as const] }

  it('cere confirmarea dreptului de a folosi poza', () => {
    const r = validateOrder({ ...validInput(), config: withPhoto }, PRICES, TODAY)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.photo).toBe('Confirmă că ai dreptul să folosești această poză.')
    const en = validateOrder({ ...validInput(), config: withPhoto }, PRICES, TODAY, 'en')
    if (!en.ok) expect(en.errors.photo).toBe('Please confirm that you have the right to use this photo.')
  })

  it('cu confirmarea, comanda trece și o păstrează', () => {
    const r = validateOrder({ ...validInput(), config: withPhoto, photoRights: true }, PRICES, TODAY)
    expect(r.ok && r.order.photoRights).toBe(true)
  })

  it('fără poză, confirmarea nu contează', () => {
    const r = validateOrder({ ...validInput(), photoRights: true }, PRICES, TODAY)
    expect(r.ok && r.order.photoRights).toBeUndefined()
  })

  it('mesajele pentru poză lipsă sau greșită', () => {
    expect(photoMessage('photo')).toBe('Alege poza pentru tort.')
    expect(photoMessage('photoInvalid', 'en')).toMatch(/could not be read/)
    expect(hasPhoto(withPhoto)).toBe(true)
    expect(hasPhoto(CONFIG)).toBe(false)
  })
})
