// Limba configuratorului: aceeași cu a restului site-ului (butonul de limbă din header,
// useAppState().language), primită de la ruta /configurator-tort.

import { createContext, useContext, type ReactNode } from 'react'
import type { Lang } from './types/cake'

const LangContext = createContext<Lang>('ro')

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>
}

export function useLang(): Lang {
  return useContext(LangContext)
}

/** Textele unei componente în limba curentă: useText({ ro: {...}, en: {...} }). */
export function useText<T>(text: { ro: T; en: T }): T {
  return text[useLang()]
}

/** 'en' doar pentru valoarea exactă 'en'; orice altceva înseamnă română. */
export function toLang(language: unknown): Lang {
  return language === 'en' ? 'en' : 'ro'
}
