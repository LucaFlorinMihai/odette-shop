// Culorile interiorului (blat și cremă) pentru secțiunea 3D, pe tort din catalog.
// Doar pentru desen: prețul și numele vin din catalog (vezi supabase/functions/_shared/cake.ts).
// Alese după descrierea și pozele fiecărui tort; un tort nou adăugat din admin primește
// culorile implicite până îi adăugăm o intrare aici (cheia = slug-ul produsului).

export interface FlavorColors {
  sponge: string
  filling: string
}

const DEFAULT_COLORS: FlavorColors = { sponge: '#F3D59B', filling: '#F6EFE2' }

const FLAVOR_COLORS: Record<string, FlavorColors> = {
  // blat de ciocolată, mousse de ciocolată cu caramel și arahide
  'tort-snikers': { sponge: '#4A2C1D', filling: '#C68642' },
  // blat cu morcov și scorțișoară, cremă de brânză
  'tort-carrot-cake': { sponge: '#C9813F', filling: '#F6EFE2' },
  // blat de ciocolată, mousse de ciocolată neagră cu insert de zmeură
  'tort-ciocolata-zmeura': { sponge: '#3E2418', filling: '#C2304F' },
  // mousse de iaurt cu afine
  'tort-cu-mousse-de-afine': { sponge: '#EBD7AE', filling: '#6B4C9A' },
  // blat din nuci, fără făină
  'tort-fara-gluten': { sponge: '#8B5E3C', filling: '#E8D5B5' },
  // blat de vanilie cu cocos, cremă de brânză și curd de mango
  'tort-mango-vanilie': { sponge: '#F3E3B5', filling: '#F2A33A' },
  // blat de ciocolată, mousse de iaurt cu fructe de pădure
  'mousse-de-iaurt-si-fructe-de-padure-intregi': { sponge: '#4A2C1D', filling: '#B23A6B' },
  // mousselină de fistic și zmeură
  'tort-cu-fistic-si-zmeura': { sponge: '#93B874', filling: '#D94E73' },
  // cremă de cocos, ananas, mango și fructul pasiunii
  'tort-exotic': { sponge: '#F5E6C4', filling: '#F6B532' },
}

export function flavorColors(id: string): FlavorColors {
  return FLAVOR_COLORS[id] ?? DEFAULT_COLORS
}
