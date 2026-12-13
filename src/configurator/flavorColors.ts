// Culorile interiorului (blat și cremă) pentru secțiunea 3D, pe tort din catalog.
// Doar pentru desen: prețul și numele vin din catalog (vezi supabase/functions/_shared/cake.ts).
// Alese după descrierea și pozele fiecărui tort; un tort nou adăugat din admin primește
// culorile implicite până îi adăugăm o intrare aici (cheia = slug-ul produsului).

/** Ce se vede în cremă pe felia tăiată */
export type InclusionKind =
  | 'cubes' // bucăți de fruct tăiate cubulețe (mango, ananas)
  | 'berries' // fructe de pădure întregi, cu sucul prelins în jur
  | 'bits' // fructe zdrobite, cu semințe (zmeură)
  | 'nuts' // bucăți de nucă / arahide

export interface FlavorColors {
  sponge: string
  /** Crema dintre blaturi */
  filling: string
  /** Al doilea strat de cremă, dacă e altul (ex.: ciocolată + vanilie) */
  filling2?: string
  /** Bucăți în cremă */
  inclusions?: { kind: InclusionKind; colors: string[]; amount?: number }
  /** Dâre de sos / curd amestecate în cremă */
  streaks?: string
}

const DEFAULT_COLORS: FlavorColors = { sponge: '#F3D59B', filling: '#F6EFE2' }

const FLAVOR_COLORS: Record<string, FlavorColors> = {
  // blat de ciocolată, mousse de ciocolată cu caramel și arahide
  'tort-snikers': {
    sponge: '#4A2C1D',
    filling: '#C68642',
    inclusions: { kind: 'nuts', colors: ['#E2B573', '#C99254', '#F0CB8E'] },
    streaks: '#7A4520',
  },
  // blat cu morcov și scorțișoară, cremă de brânză (cu nucă)
  'tort-carrot-cake': {
    sponge: '#C9813F',
    filling: '#F6EFE2',
    inclusions: { kind: 'nuts', colors: ['#8C5A30', '#A8743F'], amount: 0.45 },
  },
  // blat de ciocolată, mousse de ciocolată neagră cu insert de zmeură
  'tort-ciocolata-zmeura': {
    sponge: '#3E2418',
    filling: '#C2304F',
    inclusions: { kind: 'bits', colors: ['#7E0F2B', '#A3183C', '#D9466A'] },
  },
  // mousse de iaurt cu afine
  'tort-cu-mousse-de-afine': {
    sponge: '#EBD7AE',
    filling: '#6B4C9A',
    inclusions: { kind: 'berries', colors: ['#2B1E4A', '#3F2C66', '#55407F'] },
  },
  // blat din nuci, fără făină: mousse de ciocolată și cremă de vanilie, alternate (poza din catalog)
  'tort-fara-gluten': { sponge: '#5E3B2A', filling: '#8F6650', filling2: '#F1E8D6' },
  // blat de vanilie cu cocos, cremă de brânză albă cu cuburi de mango (poza din catalog)
  'tort-mango-vanilie': {
    sponge: '#F3E3B5',
    filling: '#F7F0DE',
    inclusions: { kind: 'cubes', colors: ['#F6B024', '#F2A33A', '#FFC94A'] },
  },
  // blat de ciocolată, mousse albă de iaurt cu fructe de pădure întregi (poza din catalog)
  'mousse-de-iaurt-si-fructe-de-padure-intregi': {
    sponge: '#4A2C1D',
    filling: '#F3E9EA',
    inclusions: { kind: 'berries', colors: ['#B3112E', '#2C1B40', '#D22F4F'] },
    streaks: '#C8264A',
  },
  // mousselină de fistic și zmeură
  'tort-cu-fistic-si-zmeura': {
    sponge: '#93B874',
    filling: '#D94E73',
    inclusions: { kind: 'bits', colors: ['#A3183C', '#E0607E'] },
  },
  // cremă de cocos, ananas, mango și fructul pasiunii
  'tort-exotic': {
    sponge: '#F5E6C4',
    filling: '#F6B532',
    inclusions: { kind: 'cubes', colors: ['#FFD65A', '#F59E1B', '#FBE38A'] },
  },
}

export function flavorColors(id: string): FlavorColors {
  return FLAVOR_COLORS[id] ?? DEFAULT_COLORS
}
