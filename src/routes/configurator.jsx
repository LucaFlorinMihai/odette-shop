import React from 'react';
import { useLoaderData } from 'react-router';
import CakeConfigurator from '../configurator/CakeConfigurator';
import { useAppState } from '../context/AppStateContext';
import { priceTableFromRows } from '../configurator/types/cake';
import { breadcrumbJsonLd, buildMeta } from '../seo/meta';
import { getCakeFlavorRows, getCakePriceRows } from '../services/cakePriceService';
import { must } from './_data';

// Prices come from Supabase at build time: the flavours are the catalogue's cakes sold by
// the kg, the extras come from cake_option_prices. A missing price fails the build (like any
// other failed query here) instead of shipping a configurator with made-up prices.
export async function loader() {
  const rows = must(await getCakePriceRows(), 'cake prices');
  const flavorRows = must(await getCakeFlavorRows(), 'cake flavours');
  const result = priceTableFromRows(rows, flavorRows);
  if (!result.ok) {
    throw new Error(
      `Missing cake prices: ${result.missing.join(', ')}. ` +
        'Run supabase/hackathon/03_configurator.sql in the Supabase project.'
    );
  }
  return { prices: result.prices };
}

export const meta = () =>
  buildMeta({
    title: 'Configurator tort personalizat',
    path: '/configurator-tort',
    description:
      'Configurează-ți tortul în 3D: formă, mărime, aromă, decor și toppinguri, cu prețul calculat pe loc. Comandă și plătește online la Odette Confiserie, Cluj-Napoca.',
    jsonLd: [
      breadcrumbJsonLd([
        { name: 'Acasă', path: '/' },
        { name: 'Configurator tort', path: '/configurator-tort' },
      ]),
    ],
  });

export default function Configurator() {
  const { prices } = useLoaderData();
  const { language } = useAppState();
  return <CakeConfigurator initialPrices={prices} language={language} />;
}
