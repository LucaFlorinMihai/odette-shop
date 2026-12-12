import { describe, expect, it } from 'vitest'
import { seedPrices } from '../test/seedPrices'
import { defaultConfig } from '../types/cake'
import { deliveryFee, quoteOrder, toIsoDate, validateOrder } from './order'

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
