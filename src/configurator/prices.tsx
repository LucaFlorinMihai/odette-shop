// Prețurile configuratorului, disponibile oricărei componente prin usePrices().
// Vin din Supabase (torturile din catalog + cake_option_prices): la build prin loader-ul
// rutei, apoi reîmprospătate în browser, ca o modificare de preț să apară fără un build nou.

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getCakeFlavorRows, getCakePriceRows } from '../services/cakePriceService'
import { priceTableFromRows, type FlavorProductRow, type PriceRow, type PriceTable } from './types/cake'

type Rows<T> = { data: T[]; error: unknown }

const PricesContext = createContext<PriceTable | null>(null)

export function PricesProvider({ initial, children }: { initial: PriceTable; children: ReactNode }) {
  const [prices, setPrices] = useState(initial)

  useEffect(() => {
    let cancelled = false
    Promise.all([getCakePriceRows(), getCakeFlavorRows()]).then(
      ([rows, flavors]: [Rows<PriceRow>, Rows<FlavorProductRow>]) => {
        if (cancelled || rows.error || flavors.error) return // rămân prețurile de la build
        const result = priceTableFromRows(rows.data, flavors.data)
        if (result.ok) setPrices(result.prices)
        else console.error('Prețuri lipsă:', result.missing.join(', '))
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  return <PricesContext.Provider value={prices}>{children}</PricesContext.Provider>
}

export function usePrices(): PriceTable {
  const prices = useContext(PricesContext)
  if (!prices) throw new Error('usePrices() trebuie folosit în interiorul <PricesProvider>')
  return prices
}
