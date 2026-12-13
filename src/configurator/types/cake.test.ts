import { describe, expect, it } from 'vitest'
import { CATALOG_CAKES, seedPriceRows, seedPrices } from '../test/seedPrices'
import {
  DEFAULT_CONFIG,
  calculatePrice,
  defaultConfig,
  flavorLabel,
  firstSentence,
  getCakeSpecs,
  normalizeConfig,
  parseCakeConfig,
  flavorText,
  formatLineValue,
  formatServings,
  RECTANGLE_HALF_DEPTH,
  RECTANGLE_HALF_WIDTH,
  sizeDimensions,
  priceTableFromRows,
  tierWeightFactor,
  type CakeConfig,
} from './cake'

const PRICES = seedPrices()
const cfg = (patch: Partial<CakeConfig> = {}): CakeConfig => normalizeConfig({ ...defaultConfig(PRICES), ...patch })
const perKg = (id: string) => PRICES.flavors.find((f) => f.id === id)!.pricePerKg

describe('getCakeSpecs', () => {
  it('un nivel are greutatea dimensiunii alese', () => {
    expect(getCakeSpecs(cfg({ size: 'small' })).weightKg).toBe(1.5)
    expect(getCakeSpecs(cfg({ size: 'medium' })).weightKg).toBe(2.3)
    expect(getCakeSpecs(cfg({ size: 'large' })).weightKg).toBe(3.2)
  })

  it('greutatea și porțiile cresc cu fiecare nivel', () => {
    const one = getCakeSpecs(cfg({ tiers: 1 }))
    const two = getCakeSpecs(cfg({ tiers: 2 }))
    const three = getCakeSpecs(cfg({ tiers: 3 }))
    expect(two.weightKg).toBeGreaterThan(one.weightKg)
    expect(three.weightKg).toBeGreaterThan(two.weightKg)
    expect(three.servingsMax).toBeGreaterThan(one.servingsMax)
    // 2.3 × (1 + 0.76²×0.9) ≈ 3.5 kg
    expect(two.weightKg).toBe(3.5)
  })

  it('nivelul de jos are factorul 1, cele de sus sunt mai mici', () => {
    expect(tierWeightFactor(0)).toBe(1)
    expect(tierWeightFactor(1)).toBeCloseTo(0.76 * 0.76 * 0.9)
    expect(tierWeightFactor(2)).toBeLessThan(tierWeightFactor(1))
  })
})

describe('calculatePrice', () => {
  it('configurația implicită = greutate × preț/kg (fără suplimente)', () => {
    const p = calculatePrice(cfg(), PRICES)
    expect(p.weightKg).toBe(2.3)
    expect(p.total).toBe(Math.round(2.3 * perKg('tort-carrot-cake')))
  })

  it('totalul este suma rândurilor', () => {
    const p = calculatePrice(cfg({ shape: 'heart', frostingStyle: 'textured', toppings: ['drip', 'cherries'] }), PRICES)
    expect(p.total).toBe(p.lines.reduce((s, l) => s + l.value, 0))
  })

  it('adaugă suplimentele pentru formă, decor și toppinguri', () => {
    const base = calculatePrice(cfg(), PRICES).total
    const p = calculatePrice(cfg({ shape: 'heart', frostingStyle: 'textured', toppings: ['drip', 'sprinkles'] }), PRICES)
    expect(p.total).toBe(
      base + PRICES.shape.heart + PRICES.frostingStyle.textured + PRICES.topping.drip + PRICES.topping.sprinkles,
    )
  })

  it('prețul aromei depinde de greutate', () => {
    const p = calculatePrice(cfg({ flavor: 'tort-cu-fistic-si-zmeura', size: 'large' }), PRICES)
    const aroma = p.lines.find((l) => l.group === 'Aromă')!
    expect(aroma.value).toBe(Math.round(3.2 * 200))
  })

  it('culoarea nu apare pe bon la stilul naked', () => {
    const p = calculatePrice(cfg({ frostingStyle: 'naked' }), PRICES)
    expect(p.lines.some((l) => l.group === 'Culoare cremă')).toBe(false)
  })

  it('suplimentul de etaje se aplică doar la tortul rotund', () => {
    const round = calculatePrice(cfg({ tiers: 3 }), PRICES)
    expect(round.lines.find((l) => l.group === 'Niveluri')!.value).toBe(PRICES.tiers[3])
    // forma pătrată forțează 1 nivel
    const rectangle = calculatePrice(cfg({ shape: 'rectangle', tiers: 3 }), PRICES)
    expect(rectangle.lines.find((l) => l.group === 'Niveluri')!.detail).toBe('1 Nivel')
  })

  it('tortul dreptunghiular are dimensiunile lui și aceeași greutate ca cel rotund', () => {
    expect(sizeDimensions('round', 'medium')).toBe('Ø 22 cm')
    expect(sizeDimensions('rectangle', 'medium')).toBe('23 × 16 cm')
    expect(4 * RECTANGLE_HALF_WIDTH * RECTANGLE_HALF_DEPTH).toBeCloseTo(Math.PI, 2)
    const rectangle = calculatePrice(cfg({ shape: 'rectangle' }), PRICES)
    expect(rectangle.weightKg).toBe(calculatePrice(cfg(), PRICES).weightKg)
    expect(rectangle.lines.find((l) => l.group === 'Dimensiune')!.detail).toBe('Mediu (23 × 16 cm)')
  })
})

describe('priceTableFromRows', () => {
  it('03_configurator.sql are un preț pentru fiecare opțiune', () => {
    expect(priceTableFromRows(seedPriceRows(), CATALOG_CAKES).ok).toBe(true)
  })

  it('aromele sunt torturile din catalog vândute la kg, cu prețul lor', () => {
    expect(PRICES.flavors).toEqual([
      {
        id: 'tort-carrot-cake',
        label: 'Carrot Cake',
        description: 'Utilizăm cei mai proaspeți morcovi de pe piață pentru a conferi textura moale.',
        allergens: 'Gluten din grâu, ou, lapte și produse derivate, nuci.',
        labelEn: 'Carrot Cake',
        descriptionEn: 'We use the freshest carrots on the market.',
        allergensEn: 'Gluten from wheat, egg, milk and dairy products, nuts.',
        pricePerKg: 180,
      },
      {
        id: 'tort-cu-fistic-si-zmeura',
        label: 'Fistic și zmeură',
        description: 'Mousselinul de fistic și zmeura merg foarte bine împreună.',
        allergens: '',
        labelEn: '',
        descriptionEn: '',
        allergensEn: '',
        pricePerKg: 200,
      },
    ])
  })

  it('în engleză: textele din catalog, cu româna când lipsește traducerea', () => {
    const [carrot, fistic] = PRICES.flavors
    expect(flavorText(carrot, 'en').description).toBe('We use the freshest carrots on the market.')
    expect(flavorText(fistic, 'en')).toEqual(flavorText(fistic, 'ro'))
    const en = calculatePrice(cfg({ flavor: carrot.id, shape: 'heart' }), PRICES, 'en')
    expect(en.lines.map((l) => l.group)).toContain('Flavour')
    expect(en.lines.find((l) => l.group === 'Shape')!.detail).toBe('Heart')
    expect(en.total).toBe(calculatePrice(cfg({ flavor: carrot.id, shape: 'heart' }), PRICES).total)
    expect(formatServings({ weightKg: 1, servingsMin: 10, servingsMax: 12 }, 'en')).toBe('10–12 servings')
    expect(formatLineValue(en.lines.find((l) => l.included)!, 'en')).toBe('included')
  })

  it('numele și descrierea scurtă', () => {
    expect(flavorLabel('Tort cu mousse de afine')).toBe('Mousse de afine')
    expect(flavorLabel('Mousse de iaurt și fructe de pădure întregi')).toBe('Mousse de iaurt și fructe de pădure întregi')
    expect(firstSentence('Prima. A doua.')).toBe('Prima.')
    expect(firstSentence('x'.repeat(200))).toHaveLength(158)
  })

  it('numeric din Postgres poate veni ca text', () => {
    const rows = seedPriceRows().map((r) => ({ ...r, price: String(r.price) }))
    const result = priceTableFromRows(rows, CATALOG_CAKES)
    expect(result.ok && result.prices.shape.heart).toBe(PRICES.shape.heart)
  })

  it('nu ghicește prețurile lipsă sau invalide', () => {
    const rows = seedPriceRows().filter((r) => !(r.category === 'topping' && r.option_id === 'drip'))
    rows.push({ category: 'shape', option_id: 'heart', price: -5 })
    const result = priceTableFromRows(
      rows.filter((r) => !(r.category === 'shape' && r.option_id === 'heart' && r.price !== -5)),
      CATALOG_CAKES,
    )
    expect(result).toEqual({ ok: false, missing: ['shape.heart', 'topping.drip'] })
  })

  it('fără niciun tort la kg în catalog nu există configurator', () => {
    const result = priceTableFromRows(seedPriceRows(), [CATALOG_CAKES[2]])
    expect(result.ok).toBe(false)
  })
})

describe('parseCakeConfig', () => {
  it('acceptă o configurație validă', () => {
    const valid = { ...DEFAULT_CONFIG, flavor: 'tort-carrot-cake', toppings: ['drip'] }
    expect(parseCakeConfig(valid)).toEqual(valid)
  })

  it('respinge valori necunoscute', () => {
    expect(parseCakeConfig(null)).toBeNull()
    expect(parseCakeConfig({ ...DEFAULT_CONFIG, flavor: '<script>' })).toBeNull()
    expect(parseCakeConfig({ ...DEFAULT_CONFIG, flavor: 42 })).toBeNull()
    expect(parseCakeConfig({ ...DEFAULT_CONFIG, tiers: 4 })).toBeNull()
    expect(parseCakeConfig({ ...DEFAULT_CONFIG, toppings: ['gold'] })).toBeNull()
  })

  it('elimină toppingurile duplicate și aplică regulile', () => {
    const c = parseCakeConfig({ ...DEFAULT_CONFIG, flavor: 'tort-exotic', shape: 'heart', tiers: 2, toppings: ['drip', 'drip'] })
    expect(c?.toppings).toEqual(['drip'])
    expect(c?.tiers).toBe(1)
  })

  it('păstrează o singură glazură prelinsă: cea aleasă ultima', () => {
    const c = parseCakeConfig({ ...DEFAULT_CONFIG, flavor: 'tort-exotic', toppings: ['drip', 'macarons', 'caramelDrip'] })
    expect(c?.toppings).toEqual(['macarons', 'caramelDrip'])
    expect(cfg({ toppings: ['caramelDrip', 'figurine', 'drip'] }).toppings).toEqual(['figurine', 'drip'])
  })

  it('acceptă decorurile din galeria Odette și le adună la preț', () => {
    const all = ['freshFruit', 'macarons', 'ladyfingers', 'caramelDrip', 'figurine'] as const
    const c = parseCakeConfig({ ...DEFAULT_CONFIG, flavor: 'tort-exotic', toppings: [...all] })
    expect(c?.toppings).toEqual([...all])
    const extra = all.reduce((sum, id) => sum + PRICES.topping[id], 0)
    expect(PRICES.topping.figurine).toBe(200)
    expect(calculatePrice(cfg({ toppings: [...all] }), PRICES).total).toBe(calculatePrice(cfg(), PRICES).total + extra)
  })

  it('poza comestibilă și figurina nu stau împreună: rămâne cea aleasă ultima', () => {
    expect(cfg({ toppings: ['figurine', 'cherries', 'photo'] }).toppings).toEqual(['cherries', 'photo'])
    expect(cfg({ toppings: ['photo', 'figurine'] }).toppings).toEqual(['figurine'])
    // Cu glazurile, fiecare regulă își vede de grupul ei
    expect(cfg({ toppings: ['drip', 'photo', 'caramelDrip', 'macarons'] }).toppings).toEqual(['photo', 'caramelDrip', 'macarons'])
  })

  it('poza comestibilă are preț (provizoriu, 50 lei)', () => {
    expect(PRICES.topping.photo).toBe(50)
    expect(calculatePrice(cfg({ toppings: ['photo'] }), PRICES).total).toBe(calculatePrice(cfg(), PRICES).total + 50)
  })
})
