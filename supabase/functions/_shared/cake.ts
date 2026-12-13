// ---------------------------------------------------------------------------
// Tipuri, opțiuni și calculul prețului pentru configuratorul de tort (/configurator-tort).
//
// Folosit în două locuri, de aceea stă în supabase/functions/_shared:
//   * site-ul (src/configurator/types/cake.ts doar re-exportă acest fișier);
//   * funcția de plată create-payment, care recalculează totalul înainte de plată.
// Deci: fără React, fără Three.js, fără importuri.
//
// Prețurile NU sunt aici. Vin din Supabase și se transmit funcțiilor ca PriceTable:
//   * aromele = torturile din catalog (products, categoria „torturi”, vândute la kg),
//     cu prețul lor pe kg;
//   * suplimentele și livrarea = tabelul cake_option_prices
//     (supabase/hackathon/03_configurator.sql).
// ---------------------------------------------------------------------------

export type CakeShape = 'round' | 'rectangle' | 'heart'
export type CakeSize = 'small' | 'medium' | 'large'
export type TierCount = 1 | 2 | 3
/** Slug-ul tortului din catalog, ex.: „tort-carrot-cake” */
export type FlavorId = string
export type FrostingStyle = 'naked' | 'smooth' | 'textured'
export type FrostingColorId = 'butter' | 'pink' | 'blue' | 'sage' | 'chocolate' | 'lavender'
export type ToppingId =
  | 'drip'
  | 'sprinkles'
  | 'cherries'
  | 'chocolateShards'
  | 'freshFruit'
  | 'macarons'
  | 'ladyfingers'
  | 'caramelDrip'
  | 'figurine'
  | 'photo'

export interface CakeConfig {
  shape: CakeShape
  size: CakeSize
  tiers: TierCount
  flavor: FlavorId
  frostingStyle: FrostingStyle
  frostingColor: FrostingColorId
  toppings: ToppingId[]
  /** true = felie lipsă (secțiune prin interior), false = tort întreg */
  showCutaway: boolean
}

/** Limba textelor afișate. Serverul folosește româna (e-mailurile către cofetărie). */
export type Lang = 'ro' | 'en'

export interface Option<T extends string | number> {
  id: T
  label: string
  description?: string
  /** Textele în engleză (pentru site-ul în engleză) */
  labelEn?: string
  descriptionEn?: string
}

/** Eticheta unei opțiuni în limba cerută (româna dacă lipsește traducerea). */
export function optionLabel(option: Option<string | number>, lang: Lang = 'ro'): string {
  return lang === 'en' && option.labelEn ? option.labelEn : option.label
}

export function optionDescription(option: Option<string | number>, lang: Lang = 'ro'): string {
  return (lang === 'en' && option.descriptionEn ? option.descriptionEn : option.description) ?? ''
}

export interface SizeOption extends Option<CakeSize> {
  diameterCm: number
  servings: string
  weight: string
  /** Greutatea unui tort cu 1 nivel, în kg (baza calculului de preț) */
  weightKg: number
  servingsMin: number
  servingsMax: number
  /** Raza în unități 3D pentru nivelul de jos */
  radius: number
  /**
   * Câte caractere încap în mesajul scris pe tort. Literele au cam aceeași mărime pe orice
   * tort, deci contează locul de deasupra. Provizoriu: de confirmat cu cofetăria.
   */
  inscriptionMax: number
}

/** O aromă = un tort din catalog, vândut la kg. */
export interface CakeFlavor {
  /** Slug-ul produsului, ex.: „tort-carrot-cake” */
  id: FlavorId
  /** Numele scurt, ex.: „Carrot Cake” (din „Tort Carrot Cake”) */
  label: string
  /** Prima frază din descrierea produsului */
  description: string
  /** Alergenii, exact ca în catalog (poate fi gol) */
  allergens: string
  /** Aceleași texte din catalog, în engleză (goale dacă lipsesc) */
  labelEn: string
  descriptionEn: string
  allergensEn: string
  pricePerKg: number
}

/** Numele, descrierea și alergenii unui tort în limba cerută (româna dacă lipsește traducerea). */
export function flavorText(flavor: CakeFlavor, lang: Lang = 'ro'): { label: string; description: string; allergens: string } {
  if (lang !== 'en') return { label: flavor.label, description: flavor.description, allergens: flavor.allergens }
  return {
    label: flavor.labelEn || flavor.label,
    description: flavor.descriptionEn || flavor.description,
    allergens: flavor.allergensEn || flavor.allergens,
  }
}

export interface ColorOption extends Option<FrostingColorId> {
  hex: string
}

// ---------------------------------------------------------------------------
// Opțiuni
// ---------------------------------------------------------------------------

export const SHAPE_OPTIONS: Option<CakeShape>[] = [
  { id: 'round', label: 'Rotund', labelEn: 'Round' },
  { id: 'rectangle', label: 'Dreptunghiular', labelEn: 'Rectangular' },
  { id: 'heart', label: 'Inimă', labelEn: 'Heart' },
]

export const SIZE_OPTIONS: SizeOption[] = [
  {
    id: 'small',
    label: 'Mic',
    labelEn: 'Small',
    description: 'Ø 18 cm · 10–12 porții (~1.5 kg)',
    diameterCm: 18,
    servings: '10–12 porții',
    weight: '~1.5 kg',
    weightKg: 1.5,
    servingsMin: 10,
    servingsMax: 12,
    radius: 0.9,
    inscriptionMax: 25,
  },
  {
    id: 'medium',
    label: 'Mediu',
    labelEn: 'Medium',
    description: 'Ø 22 cm · 16–20 porții (~2.3 kg)',
    diameterCm: 22,
    servings: '16–20 porții',
    weight: '~2.3 kg',
    weightKg: 2.3,
    servingsMin: 16,
    servingsMax: 20,
    radius: 1.1,
    inscriptionMax: 35,
  },
  {
    id: 'large',
    label: 'Mare',
    labelEn: 'Large',
    description: 'Ø 26 cm · 25–30 porții (~3.2 kg)',
    diameterCm: 26,
    servings: '25–30 porții',
    weight: '~3.2 kg',
    weightKg: 3.2,
    servingsMin: 25,
    servingsMax: 30,
    radius: 1.3,
    inscriptionMax: 45,
  },
]

export const TIER_OPTIONS: Option<TierCount>[] = [
  { id: 1, label: '1 Nivel', labelEn: '1 Tier' },
  { id: 2, label: '2 Niveluri', labelEn: '2 Tiers' },
  { id: 3, label: '3 Niveluri', labelEn: '3 Tiers' },
]

export const FROSTING_STYLE_OPTIONS: Option<FrostingStyle>[] = [
  {
    id: 'naked',
    label: 'Naked',
    description: 'Blaturi și straturi de cremă vizibile la exterior',
    descriptionEn: 'Sponge layers and cream visible on the outside',
  },
  {
    id: 'smooth',
    label: 'Simplu / Neted',
    description: 'Finisaj neted din cremă de unt',
    labelEn: 'Classic / Smooth',
    descriptionEn: 'Smooth buttercream finish',
  },
  {
    id: 'textured',
    label: 'Cu aveline / Texturat',
    description: 'Cremă netedă + aveline 3D poșate pe margini',
    labelEn: 'Piped / Textured',
    descriptionEn: 'Smooth cream with 3D piped rosettes around the edge',
  },
]

export const FROSTING_COLOR_OPTIONS: ColorOption[] = [
  { id: 'butter', label: 'Alb unt', labelEn: 'Butter white', hex: '#FAF7F2' },
  { id: 'pink', label: 'Roz pudrat', labelEn: 'Dusty pink', hex: '#F4C2C2' },
  { id: 'blue', label: 'Bleu pastel', labelEn: 'Pastel blue', hex: '#BCD4E6' },
  { id: 'sage', label: 'Verde salvie', labelEn: 'Sage green', hex: '#B2C9AB' },
  { id: 'chocolate', label: 'Ciocolată', labelEn: 'Chocolate', hex: '#5C3A21' },
  { id: 'lavender', label: 'Lavandă', labelEn: 'Lavender', hex: '#D1C4E9' },
]

export const TOPPING_OPTIONS: Option<ToppingId>[] = [
  {
    id: 'drip',
    label: 'Chocolate Drip',
    description: 'Glazură lucioasă de ciocolată neagră prelinsă pe margini',
    descriptionEn: 'Glossy dark chocolate glaze dripping down the sides',
  },
  {
    id: 'sprinkles',
    label: 'Sprinkles',
    description: 'Confetti fine aurii și colorate presărate deasupra',
    descriptionEn: 'Fine gold and coloured confetti sprinkled on top',
  },
  {
    id: 'cherries',
    label: 'Cireșe confiate',
    description: 'Cireșe roșii lucioase cu codiță dispuse simetric',
    labelEn: 'Candied cherries',
    descriptionEn: 'Glossy red cherries with stems, arranged evenly',
  },
  {
    id: 'chocolateShards',
    label: 'Bucăți / Tablete de ciocolată',
    description: 'Fragmente artizanale de ciocolată așezate vertical',
    labelEn: 'Chocolate shards',
    descriptionEn: 'Artisan chocolate pieces set upright',
  },
  // Decorurile de mai jos sunt cele din galeria „Modele decor” și din oferta de evenimente
  // a cofetăriei (odette-confiserie.ro/torturi). Figurina are prețul din ofertă (200 lei).
  {
    id: 'freshFruit',
    label: 'Fructe proaspete',
    description: 'Căpșuni, zmeură și afine proaspete, așezate în semilună pe tort',
    labelEn: 'Fresh fruit',
    descriptionEn: 'Fresh strawberries, raspberries and blueberries arranged in a crescent',
  },
  {
    id: 'macarons',
    label: 'Macarons',
    description: '6 macarons colorate, făcute de noi, pe marginea tortului',
    descriptionEn: 'Six of our own coloured macarons around the edge',
  },
  {
    id: 'ladyfingers',
    label: 'Pișcoturi cu fundă',
    description: 'Pișcoturi de jur împrejur, legate cu o panglică de satin',
    labelEn: 'Ladyfingers with a bow',
    descriptionEn: 'Ladyfingers all around the cake, tied with a satin ribbon',
  },
  {
    id: 'caramelDrip',
    label: 'Caramel Drip',
    description: 'Caramel sărat prelins pe margini, în locul glazurii de ciocolată',
    descriptionEn: 'Salted caramel dripping down the sides, instead of the chocolate glaze',
  },
  {
    id: 'figurine',
    label: 'Figurină personalizată',
    description: 'Model printat 3D și pictat manual după poza ta (ex.: animalul tău); detaliile le stabilim la telefon',
    labelEn: 'Personalised figurine',
    descriptionEn: 'A 3D-printed, hand-painted model from your photo (e.g. your pet); we agree the details by phone',
  },
  {
    id: 'photo',
    label: 'Poză comestibilă',
    description: 'Poza ta tipărită pe o foaie de zahăr, deasupra tortului',
    labelEn: 'Edible photo',
    descriptionEn: 'Your photo printed on a sugar sheet, on top of the cake',
  },
]

/** Glazurile prelinse: un tort are cel mult una, cea aleasă ultima. */
export const DRIP_TOPPINGS: readonly ToppingId[] = ['drip', 'caramelDrip']

/** Poza și figurina stau amândouă în centrul tortului: un tort are cel mult una, cea aleasă ultima. */
export const CENTER_TOPPINGS: readonly ToppingId[] = ['figurine', 'photo']

/** Toppingurile care se exclud între ele: din fiecare grup rămâne doar ultimul ales. */
const EXCLUSIVE_TOPPINGS: readonly (readonly ToppingId[])[] = [DRIP_TOPPINGS, CENTER_TOPPINGS]

/** Glazura prelinsă a tortului (ciocolată sau caramel), dacă are una. */
export function dripTopping(toppings: readonly ToppingId[]): ToppingId | null {
  return toppings.find((t) => DRIP_TOPPINGS.includes(t)) ?? null
}

// ---------------------------------------------------------------------------
// Stare inițială și reguli
// ---------------------------------------------------------------------------

export const DEFAULT_CONFIG: CakeConfig = {
  shape: 'round',
  size: 'medium',
  tiers: 1,
  /** Gol: aroma implicită e primul tort din catalog (defaultConfig) */
  flavor: '',
  frostingStyle: 'smooth',
  frostingColor: 'butter',
  toppings: [],
  showCutaway: true,
}

export const MULTI_TIER_NOTE =
  'Torturile etajate sunt disponibile exclusiv pentru forma rotundă.'

export const NAKED_COLOR_NOTE =
  'Culoarea cremei este disponibilă doar pentru stilurile „Simplu / Neted” și „Cu aveline / Texturat”.'

const NOTES_EN = {
  multiTier: 'Tiered cakes are only available in the round shape.',
  nakedColor: 'The cream colour is only available for the “Classic / Smooth” and “Piped / Textured” styles.',
  tieredQuote: 'Tiered cakes are arranged with the bakery: request a quote or call us on +40 756 157 067.',
}

/** Notele de mai sus, în limba cerută. */
export function cakeNote(key: keyof typeof NOTES_EN, lang: Lang = 'ro'): string {
  if (lang === 'en') return NOTES_EN[key]
  return key === 'multiTier' ? MULTI_TIER_NOTE : key === 'nakedColor' ? NAKED_COLOR_NOTE : TIERED_QUOTE_NOTE
}

/** Configurația de pornire: primul tort din catalog. */
export function defaultConfig(prices: PriceTable): CakeConfig {
  return { ...DEFAULT_CONFIG, flavor: prices.flavors[0]?.id ?? '' }
}

/** true dacă tortul este exact configurația inițială (butonul de resetare nu are ce face). */
export function isDefaultConfig(config: CakeConfig, prices: PriceTable): boolean {
  return (
    config.shape === DEFAULT_CONFIG.shape &&
    config.size === DEFAULT_CONFIG.size &&
    config.tiers === DEFAULT_CONFIG.tiers &&
    config.flavor === defaultConfig(prices).flavor &&
    config.frostingStyle === DEFAULT_CONFIG.frostingStyle &&
    config.frostingColor === DEFAULT_CONFIG.frostingColor &&
    config.toppings.length === 0
  )
}

/**
 * Tortul dreptunghiular are aceeași suprafață ca cel rotund de aceeași mărime (deci aceeași
 * greutate și același preț), cu laturile în raport 7:5. Jumătățile laturilor, ca fracție din
 * raza tortului rotund: 4 × 1.048 × 0.749 ≈ π, deci aria rămâne π r².
 */
export const RECTANGLE_HALF_WIDTH = 1.048
export const RECTANGLE_HALF_DEPTH = 0.749

/** „Ø 22 cm” sau, la dreptunghi, „23 × 16 cm” */
export function sizeDimensions(shape: CakeShape, size: CakeSize): string {
  const d = getSizeOption(size).diameterCm
  if (shape !== 'rectangle') return `Ø ${d} cm`
  return `${Math.round(d * RECTANGLE_HALF_WIDTH)} × ${Math.round(d * RECTANGLE_HALF_DEPTH)} cm`
}

/**
 * Torturile cu 2–3 niveluri au de obicei structură de susținere și niveluri-machetă:
 * prețul se stabilește cu cofetăria, deci nu se plătesc online (doar „Cere ofertă”).
 */
export function needsQuote(config: CakeConfig): boolean {
  return config.tiers > 1
}

export const TIERED_QUOTE_NOTE =
  'Torturile etajate se stabilesc împreună cu cofetăria: cere o ofertă sau sună-ne la 0756 157 067.'

export function multiTierAllowed(shape: CakeShape): boolean {
  return shape === 'round'
}

/**
 * Aplică regulile de validare: niveluri multiple doar pentru rotund; o singură glazură
 * prelinsă (dacă sunt două, rămâne cea aleasă ultima, adică ultima din listă).
 */
export function normalizeConfig(config: CakeConfig): CakeConfig {
  let next = config
  if (!multiTierAllowed(next.shape) && next.tiers !== 1) {
    next = { ...next, tiers: 1 }
  }
  for (const group of EXCLUSIVE_TOPPINGS) {
    const chosen = next.toppings.filter((t) => group.includes(t))
    if (chosen.length > 1) {
      const keep = chosen[chosen.length - 1]
      next = { ...next, toppings: next.toppings.filter((t) => !group.includes(t) || t === keep) }
    }
  }
  return next
}

// ---------------------------------------------------------------------------
// Prețuri (din Supabase: torturile din catalog + tabelul cake_option_prices)
// ---------------------------------------------------------------------------

/** Toate prețurile configuratorului, în lei. Se construiește cu priceTableFromRows. */
export interface PriceTable {
  /** Aromele: torturile din catalog vândute la kg, în ordinea din catalog */
  flavors: CakeFlavor[]
  /** Suplimente fixe (0 = inclus) */
  shape: Record<CakeShape, number>
  tiers: Record<TierCount, number>
  frostingStyle: Record<FrostingStyle, number>
  frostingColor: Record<FrostingColorId, number>
  topping: Record<ToppingId, number>
  /** Livrare: gratuită peste freeOver, altfel cluj / outside */
  delivery: { freeOver: number; cluj: number; outside: number }
}

/** Un rând din cake_option_prices, cum îl întoarce API-ul Supabase. */
export interface PriceRow {
  category: string
  option_id: string
  /** Postgres numeric poate veni ca text */
  price: number | string
}

/** Coloanele de citit din cake_option_prices. */
export const PRICE_ROW_SELECT = 'category,option_id,price'

/** Un tort din catalog (tabelul products), cum îl întoarce API-ul Supabase. */
export interface FlavorProductRow {
  slug: string
  name_ro: string | null
  price: number | string | null
  price_unit: string | null
  description_ro: string | null
  allergens_ro: string | null
  name_en?: string | null
  description_en?: string | null
  allergens_en?: string | null
}

/**
 * Ce torturi devin arome: produsele active din categoria „torturi” vândute la kg
 * (Doboșul, vândut la bucată de 1,5 kg, nu intră). Aceeași cerere în browser și pe server.
 */
export const FLAVOR_CATEGORY_SLUG = 'torturi'
export const FLAVOR_PRICE_UNIT = 'kg'
export const FLAVOR_PRODUCT_SELECT = 'slug,name_ro,name_en,price,price_unit,description_ro,description_en,allergens_ro,allergens_en,categories!inner(slug)'
/** Aceeași cerere, pentru API-ul REST (folosită de funcția de plată) */
export const FLAVOR_PRODUCTS_REST_QUERY =
  `products?select=${FLAVOR_PRODUCT_SELECT}&categories.slug=eq.${FLAVOR_CATEGORY_SLUG}` +
  `&price_unit=eq.${FLAVOR_PRICE_UNIT}&isActive=eq.true&order=order_index,name_ro`

const squash = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim()

/** „Tort Carrot Cake” → „Carrot Cake”; „Tort cu fistic și zmeură” → „Fistic și zmeură” */
export function flavorLabel(name: string): string {
  const short = squash(name).replace(/^tort\s+/i, '').replace(/^cu\s+/i, '')
  return short.charAt(0).toLocaleUpperCase('ro-RO') + short.slice(1)
}

/** Prima frază a descrierii, cel mult ~160 de caractere. */
export function firstSentence(text: string | null): string {
  const clean = squash(text)
  const end = clean.search(/[.!?](\s|$)/)
  const sentence = end >= 0 ? clean.slice(0, end + 1) : clean
  return sentence.length > 160 ? `${sentence.slice(0, 157).trimEnd()}…` : sentence
}

/** Torturile din catalog → arome. Ignoră produsele fără un preț pe kg valid. */
export function flavorsFromProducts(rows: readonly FlavorProductRow[]): CakeFlavor[] {
  const flavors: CakeFlavor[] = []
  for (const row of rows) {
    const price = typeof row.price === 'number' ? row.price : Number(row.price)
    if (squash(row.price_unit).toLowerCase() !== FLAVOR_PRICE_UNIT || !Number.isFinite(price) || price <= 0) continue
    if (!row.slug || flavors.some((f) => f.id === row.slug)) continue
    flavors.push({
      id: row.slug,
      label: flavorLabel(row.name_ro || row.slug),
      description: firstSentence(row.description_ro),
      allergens: squash(row.allergens_ro),
      labelEn: flavorLabel(squash(row.name_en ?? null)),
      descriptionEn: firstSentence(row.description_en ?? null),
      allergensEn: squash(row.allergens_en ?? null),
      pricePerKg: price,
    })
  }
  return flavors
}

export type PriceTableResult = { ok: true; prices: PriceTable } | { ok: false; missing: string[] }

/**
 * Construiește PriceTable din torturile din catalog și rândurile din cake_option_prices.
 * Dacă lipsește vreun preț (sau e invalid), întoarce lista lor: nu se ghicește niciun preț.
 */
export function priceTableFromRows(rows: readonly PriceRow[], flavorRows: readonly FlavorProductRow[]): PriceTableResult {
  const byKey = new Map<string, number>()
  for (const row of rows) {
    const value = typeof row.price === 'number' ? row.price : Number(row.price)
    if (Number.isFinite(value) && value >= 0) byKey.set(`${row.category}.${row.option_id}`, value)
  }
  const missing: string[] = []
  const pick = <K extends string | number>(category: string, ids: readonly K[]) => {
    const out = {} as Record<K, number>
    for (const id of ids) {
      const value = byKey.get(`${category}.${id}`)
      if (value === undefined) missing.push(`${category}.${id}`)
      else out[id] = value
    }
    return out
  }
  const delivery = pick('delivery', ['free_over', 'cluj', 'outside'] as const)
  const flavors = flavorsFromProducts(flavorRows)
  if (!flavors.length) missing.push(`products: niciun tort activ, vândut la kg, în categoria „${FLAVOR_CATEGORY_SLUG}”`)
  const prices: PriceTable = {
    flavors,
    shape: pick('shape', SHAPE_OPTIONS.map((o) => o.id)),
    tiers: pick('tiers', TIER_OPTIONS.map((o) => o.id)),
    frostingStyle: pick('frosting_style', FROSTING_STYLE_OPTIONS.map((o) => o.id)),
    frostingColor: pick('frosting_color', FROSTING_COLOR_OPTIONS.map((o) => o.id)),
    topping: pick('topping', TOPPING_OPTIONS.map((o) => o.id)),
    delivery: { freeOver: delivery.free_over, cluj: delivery.cluj, outside: delivery.outside },
  }
  return missing.length ? { ok: false, missing } : { ok: true, prices }
}

export interface PriceLine {
  /** Categoria rândului (ex.: „Formă”, „Aromă”) */
  group: string
  /** Opțiunea aleasă (ex.: „Rotund”) */
  detail: string
  /** Etichetă completă, ex.: „Formă: Rotund” */
  label: string
  value: number
  /** true = fără cost separat (inclus în preț) */
  included: boolean
}

export interface PriceBreakdown {
  lines: PriceLine[]
  total: number
  /** Greutatea estimată a tortului, în kg */
  weightKg: number
}

export function getSizeOption(id: CakeSize): SizeOption {
  return SIZE_OPTIONS.find((o) => o.id === id) ?? SIZE_OPTIONS[1]
}

/**
 * Aroma aleasă. Dacă tortul a dispărut din catalog între timp, primul tort din listă
 * (pe server, validateOrder respinge oricum o aromă necunoscută).
 */
export function getFlavor(prices: PriceTable, id: FlavorId): CakeFlavor {
  return prices.flavors.find((f) => f.id === id) ?? prices.flavors[0]
}

export function getFrostingColorOption(id: FrostingColorId): ColorOption {
  return FROSTING_COLOR_OPTIONS.find((o) => o.id === id) ?? FROSTING_COLOR_OPTIONS[0]
}

// ---------------------------------------------------------------------------
// Greutate și porții (cresc cu numărul de niveluri)
// ---------------------------------------------------------------------------

/**
 * Greutatea fiecărui nivel, relativ la nivelul de jos: aria (raza²) × înălțimea.
 * Ex.: nivelul 2 are raza 0.76 și înălțimea 0.9 → 0.76² × 0.9 ≈ 0.52 din nivelul de jos.
 */
export function tierWeightFactor(index: number): number {
  const scale = TIER_RADIUS_SCALES[index] ?? 0
  return scale * scale * Math.pow(TIER_HEIGHT_FACTOR, index)
}

export interface CakeSpecs {
  /** Greutatea estimată, rotunjită la 0.1 kg */
  weightKg: number
  servingsMin: number
  servingsMax: number
}

const round1 = (n: number) => Math.round(n * 10) / 10

export function getCakeSpecs(config: CakeConfig): CakeSpecs {
  const size = getSizeOption(config.size)
  let factor = 0
  for (let i = 0; i < config.tiers; i++) factor += tierWeightFactor(i)
  return {
    weightKg: round1(size.weightKg * factor),
    servingsMin: Math.round(size.servingsMin * factor),
    servingsMax: Math.round(size.servingsMax * factor),
  }
}

const locale = (lang: Lang) => (lang === 'en' ? 'en-GB' : 'ro-RO')

export function formatKg(kg: number, lang: Lang = 'ro'): string {
  return `${kg.toLocaleString(locale(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`
}

export function formatServings(specs: CakeSpecs, lang: Lang = 'ro'): string {
  return `${specs.servingsMin}–${specs.servingsMax} ${lang === 'en' ? 'servings' : 'porții'}`
}

/** Numele rândurilor din bon */
const LINE_GROUPS = {
  ro: { flavor: 'Aromă', size: 'Dimensiune', shape: 'Formă', tiers: 'Niveluri', style: 'Decor exterior', color: 'Culoare cremă', topping: 'Topping' },
  en: { flavor: 'Flavour', size: 'Size', shape: 'Shape', tiers: 'Tiers', style: 'Finish', color: 'Cream colour', topping: 'Topping' },
}

// ---------------------------------------------------------------------------
// Calculul prețului
// ---------------------------------------------------------------------------

/**
 * Bonul live al tortului.
 *
 * Formula: greutate (kg) × preț/kg al aromei + suplimente fixe
 * (formă, niveluri, decor exterior, culoare, toppinguri).
 * Rândurile fără cost propriu (ex.: dimensiunea, inclusă în greutate) au `included: true`.
 *
 * Aceeași funcție rulează și pe server înainte de plată, cu prețurile citite acolo din
 * baza de date: prețul trimis de browser nu este de încredere.
 */
export function calculatePrice(config: CakeConfig, prices: PriceTable, lang: Lang = 'ro'): PriceBreakdown {
  const g = LINE_GROUPS[lang]
  const shape = SHAPE_OPTIONS.find((o) => o.id === config.shape)
  const size = getSizeOption(config.size)
  const tiers = TIER_OPTIONS.find((o) => o.id === config.tiers)
  const flavor = getFlavor(prices, config.flavor)
  const style = FROSTING_STYLE_OPTIONS.find((o) => o.id === config.frostingStyle)
  const color =
    config.frostingStyle === 'naked'
      ? undefined
      : FROSTING_COLOR_OPTIONS.find((o) => o.id === config.frostingColor)
  const specs = getCakeSpecs(config)
  const perKg = flavor.pricePerKg

  const lines: PriceLine[] = []
  const push = (group: string, detail: string, value: number, included = false) =>
    lines.push({ group, detail, label: `${group}: ${detail}`, value, included })
  const pushAddOn = (group: string, detail: string, value: number) => push(group, detail, value, value === 0)

  push(
    g.flavor,
    `${flavorText(flavor, lang).label} · ${formatKg(specs.weightKg, lang)} × ${perKg} lei/kg`,
    Math.round(specs.weightKg * perKg),
  )
  push(g.size, `${optionLabel(size, lang)} (${sizeDimensions(config.shape, size.id)})`, 0, true)
  if (shape) pushAddOn(g.shape, optionLabel(shape, lang), prices.shape[shape.id])
  if (tiers) pushAddOn(g.tiers, optionLabel(tiers, lang), prices.tiers[tiers.id])
  if (style) pushAddOn(g.style, optionLabel(style, lang), prices.frostingStyle[style.id])
  if (color) pushAddOn(g.color, optionLabel(color, lang), prices.frostingColor[color.id])
  for (const t of config.toppings) {
    const opt = TOPPING_OPTIONS.find((o) => o.id === t)
    if (opt) push(g.topping, optionLabel(opt, lang), prices.topping[opt.id])
  }

  const total = lines.reduce((sum, l) => sum + l.value, 0)
  return { lines, total, weightKg: specs.weightKg }
}

/** Prețul de bază (doar greutate × preț/kg) pentru o dimensiune, cu restul configurației neschimbat. */
export function basePriceForSize(config: CakeConfig, size: CakeSize, prices: PriceTable): number {
  const specs = getCakeSpecs({ ...config, size })
  return Math.round(specs.weightKg * getFlavor(prices, config.flavor).pricePerKg)
}

export function formatLei(value: number, lang: Lang = 'ro'): string {
  return `${value.toLocaleString(locale(lang))} lei`
}

/** Text pentru un rând de bon: „inclus” sau suma. */
export function formatLineValue(line: PriceLine, lang: Lang = 'ro'): string {
  return line.included ? (lang === 'en' ? 'included' : 'inclus') : formatLei(line.value, lang)
}

// ---------------------------------------------------------------------------
// Validarea unei configurații venite din exterior (ex.: corpul unei cereri pe server)
// ---------------------------------------------------------------------------

const ids = <T extends string | number>(opts: { id: T }[]) => new Set<T | unknown>(opts.map((o) => o.id))
const SHAPE_IDS = ids(SHAPE_OPTIONS)
const SIZE_IDS = ids(SIZE_OPTIONS)
const TIER_IDS = ids(TIER_OPTIONS)
/** Forma unui slug; dacă tortul chiar există se verifică în validateOrder, cu catalogul. */
const FLAVOR_ID_RE = /^[a-z0-9][a-z0-9-]{0,119}$/
const STYLE_IDS = ids(FROSTING_STYLE_OPTIONS)
const COLOR_IDS = ids(FROSTING_COLOR_OPTIONS)
const TOPPING_IDS = ids(TOPPING_OPTIONS)

/**
 * Transformă un obiect necunoscut într-un CakeConfig valid, sau întoarce null.
 * Toppingurile duplicate sunt eliminate; regulile din normalizeConfig se aplică.
 */
export function parseCakeConfig(input: unknown): CakeConfig | null {
  if (typeof input !== 'object' || input === null) return null
  const c = input as Record<string, unknown>
  if (
    !SHAPE_IDS.has(c.shape) ||
    !SIZE_IDS.has(c.size) ||
    !TIER_IDS.has(c.tiers) ||
    typeof c.flavor !== 'string' ||
    !FLAVOR_ID_RE.test(c.flavor) ||
    !STYLE_IDS.has(c.frostingStyle) ||
    !COLOR_IDS.has(c.frostingColor) ||
    !Array.isArray(c.toppings) ||
    !c.toppings.every((t) => TOPPING_IDS.has(t))
  ) {
    return null
  }
  return normalizeConfig({
    shape: c.shape as CakeShape,
    size: c.size as CakeSize,
    tiers: c.tiers as TierCount,
    flavor: c.flavor,
    frostingStyle: c.frostingStyle as FrostingStyle,
    frostingColor: c.frostingColor as FrostingColorId,
    toppings: [...new Set(c.toppings as ToppingId[])],
    showCutaway: c.showCutaway !== false,
  })
}

export function formatAddOn(value: number): string {
  return `+${value} lei`
}

// ---------------------------------------------------------------------------
// Estimare livrare: cea mai devreme dată disponibilă = azi + 2 zile
// ---------------------------------------------------------------------------

export const EARLIEST_DELIVERY_DAYS = 2

export function getEarliestDeliveryDate(from: Date = new Date()): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  d.setDate(d.getDate() + EARLIEST_DELIVERY_DAYS)
  return d
}

/** Ex.: „14 dec. 2026” */
export function formatRoDate(date: Date, lang: Lang = 'ro'): string {
  return date.toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' })
}

export function getEarliestDeliveryLabel(from: Date = new Date(), lang: Lang = 'ro'): string {
  return formatRoDate(getEarliestDeliveryDate(from), lang)
}

// ---------------------------------------------------------------------------
// Dimensiuni 3D (folosite de CakeModel și CakeCanvas)
// ---------------------------------------------------------------------------

/** Înălțimea platoului suportului de tort (unități 3D) */
export const STAND_TOP = 0.705
/** Raza fiecărui nivel, ca proporție din raza nivelului de jos (1.0 / 0.76 / 0.55) */
export const TIER_RADIUS_SCALES = [1, 0.76, 0.55] as const
/** Fiecare nivel superior este cu 10% mai scund decât cel de dedesubt */
export const TIER_HEIGHT_FACTOR = 0.9
/** Grosimea stratului de ciocolată (drip) de pe fața superioară a unui nivel */
export const DRIP_CAP = 0.05

export interface TierDims {
  index: number
  radius: number
  height: number
  /** Poziția bazei nivelului, relativ la platoul suportului */
  y: number
}

export interface CakeMetrics {
  tiers: TierDims[]
  /** Înălțimea totală a tortului deasupra platoului */
  cakeHeight: number
  baseRadius: number
  plateRadius: number
}

export function getCakeMetrics(config: CakeConfig): CakeMetrics {
  const baseRadius = getSizeOption(config.size).radius
  const hasDrip = dripTopping(config.toppings) !== null
  const tiers: TierDims[] = []
  let y = 0
  for (let i = 0; i < config.tiers; i++) {
    const radius = baseRadius * TIER_RADIUS_SCALES[i]
    const height = Math.pow(TIER_HEIGHT_FACTOR, i)
    tiers.push({ index: i, radius, height, y })
    y += height + (hasDrip ? DRIP_CAP : 0)
  }
  return { tiers, cakeHeight: y, baseRadius, plateRadius: baseRadius + 0.5 }
}

// ---------------------------------------------------------------------------
// Secțiune (felia decupată) — definită în spațiul 2D al formei (planul XY al Shape-ului)
// ---------------------------------------------------------------------------

export interface CutWedge {
  /** Unghiul central al penei (radiani, în spațiul Shape). -π/2 = spre +Z, adică spre cameră */
  center: number
  /** Deschiderea penei (radiani) */
  width: number
}

const deg = (d: number) => (d * Math.PI) / 180

/** Pană frontală de ~58°, centrată spre camera principală (+Z), pentru toate formele. */
export const CUT_WEDGE_WIDTH = deg(58)

export const CUT_WEDGES: Record<CakeShape, CutWedge> = {
  round: { center: -Math.PI / 2, width: CUT_WEDGE_WIDTH },
  rectangle: { center: -Math.PI / 2, width: CUT_WEDGE_WIDTH },
  heart: { center: -Math.PI / 2, width: CUT_WEDGE_WIDTH },
}

// ---------------------------------------------------------------------------
// Animația feliei (CakeModel)
// ---------------------------------------------------------------------------

/** Pauza înainte de prima redare a animației, la încărcarea paginii */
export const SLICE_INTRO_DELAY_MS = 350
/** Durata unei deplasări complete (ieșire sau intrare) */
export const SLICE_DURATION_S = 1.6
/** Distanța pe bisectoare, în unități 3D */
export const SLICE_SLIDE_DISTANCE = 1.35
/** Ridicarea feliei pe axa Y */
export const SLICE_LIFT = 0.12
/** Înclinarea feliei (radiani, ~6°) */
export const SLICE_TILT = deg(6)
/** Numărul de firimituri împrăștiate pe farfurie */
export const CRUMB_COUNT = 32
