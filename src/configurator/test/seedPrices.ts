// Prețurile pentru teste: suplimentele citite direct din supabase/hackathon/03_configurator.sql
// (testele verifică astfel și că fișierul SQL are un preț pentru fiecare opțiune din cod),
// iar aromele dintr-un extras din catalog (cum le întoarce Supabase).

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { priceTableFromRows, type FlavorProductRow, type PriceRow, type PriceTable } from '../types/cake'

/** Trei torturi din catalog, ca în 02_seed.sql; Doboșul (la bucată) nu devine aromă. */
export const CATALOG_CAKES: FlavorProductRow[] = [
  {
    slug: 'tort-carrot-cake',
    name_ro: 'Tort Carrot Cake',
    price: 180,
    price_unit: 'kg',
    description_ro: 'Utilizăm cei mai proaspeți morcovi de pe piață pentru a conferi textura moale. Scorțișoara completează.',
    allergens_ro: 'Gluten din grâu, ou, lapte și produse derivate, nuci.',
    name_en: 'Carrot Cake',
    description_en: 'We use the freshest carrots on the market. Cinnamon completes it.',
    allergens_en: 'Gluten from wheat, egg, milk and dairy products, nuts.',
  },
  {
    slug: 'tort-cu-fistic-si-zmeura',
    name_ro: 'Tort cu fistic și zmeură',
    price: '200.00',
    price_unit: 'kg',
    description_ro: 'Mousselinul de fistic și zmeura merg foarte bine împreună.',
    allergens_ro: null,
  },
  {
    slug: 'tort-dobos',
    name_ro: 'Tort Doboș',
    price: 300,
    price_unit: '1,5 kg',
    description_ro: 'Doboșul nostru.',
    allergens_ro: null,
  },
]

const SQL_FILE = resolve(process.cwd(), 'supabase/hackathon/03_configurator.sql')

export function seedPriceRows(): PriceRow[] {
  const sql = readFileSync(SQL_FILE, 'utf8')
  const block = sql.slice(sql.indexOf('insert into public.cake_option_prices'), sql.indexOf('on conflict'))
  return [...block.matchAll(/\('([a-z_]+)', '(\w+)', (\d+(?:\.\d+)?)\)/g)].map(([, category, option_id, price]) => ({
    category,
    option_id,
    price: Number(price),
  }))
}

export function seedPrices(): PriceTable {
  const result = priceTableFromRows(seedPriceRows(), CATALOG_CAKES)
  if (!result.ok) throw new Error(`03_configurator.sql nu are prețuri pentru: ${result.missing.join(', ')}`)
  return result.prices
}
