// Limba configuratorului: aceeași cu a restului site-ului (butonul de limbă din header,
// useAppState().language), primită de la ruta /configurator-tort.
//
// Textele stau, ca toate textele site-ului, în src/data/translations.js, la
// translations[limbă].configurator.<secțiune> (page, canvas, panel, rows, summary,
// checkout, quote, tiered). src/configurator/i18n.test.ts verifică faptul că româna și
// engleza au exact aceleași chei.

import { createContext, useContext, type ReactNode } from 'react'
import { translations } from '../data/translations'
import type { Lang } from './types/cake'

/** Textele unei secțiuni (translations.js e JavaScript, deci fără tipuri stricte) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ConfiguratorTexts = Record<string, any>
export type ConfiguratorSection = 'page' | 'canvas' | 'panel' | 'rows' | 'summary' | 'checkout' | 'quote' | 'tiered'

const LangContext = createContext<Lang>('ro')

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>
}

export function useLang(): Lang {
  return useContext(LangContext)
}

/** Toate textele configuratorului într-o limbă: configuratorText('en').rows.flavor */
export function configuratorText(lang: Lang): Record<ConfiguratorSection, ConfiguratorTexts> {
  return (translations as Record<Lang, { configurator: Record<ConfiguratorSection, ConfiguratorTexts> }>)[lang]
    .configurator
}

/** Textele unei secțiuni în limba curentă: const t = useConfiguratorText('panel') */
export function useConfiguratorText(section: ConfiguratorSection): ConfiguratorTexts {
  return configuratorText(useLang())[section]
}

/** 'en' doar pentru valoarea exactă 'en'; orice altceva înseamnă română. */
export function toLang(language: unknown): Lang {
  return language === 'en' ? 'en' : 'ro'
}
