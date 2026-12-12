import { describe, expect, it } from 'vitest'
import { configuratorText } from './i18n'

/** Every key path, with the kind of value at the end ('string', 'function', 'array'). */
function shape(value: unknown, prefix = ''): string[] {
  if (Array.isArray(value)) return [`${prefix}: array(${value.length})`]
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, v]) => shape(v, prefix ? `${prefix}.${key}` : key))
  }
  return [`${prefix}: ${typeof value}`]
}

describe('configurator texts in src/data/translations.js', () => {
  it('Romanian and English have exactly the same keys', () => {
    expect(shape(configuratorText('en')).sort()).toEqual(shape(configuratorText('ro')).sort())
  })

  it('has every section the components read, with no empty text', () => {
    for (const lang of ['ro', 'en'] as const) {
      const texts = configuratorText(lang)
      for (const section of ['page', 'canvas', 'panel', 'rows', 'summary', 'checkout', 'quote', 'tiered'] as const) {
        expect(Object.keys(texts[section] ?? {}).length, `${lang}.${section}`).toBeGreaterThan(0)
      }
      for (const line of shape(texts)) expect(line).not.toMatch(/: undefined$/)
    }
  })

  it('uses the shop phone in the usual Romanian form in Romanian texts', () => {
    expect(configuratorText('ro').checkout.network).toContain('0756 157 067')
    expect(configuratorText('en').checkout.network).toContain('+40 756 157 067')
  })

  it('keeps the tier count in the tiered-cake messages', () => {
    expect(configuratorText('ro').tiered.subject(3)).toBe('Tort cu 3 niveluri')
    expect(configuratorText('en').tiered.subject(2)).toBe('2-tier cake')
  })
})
