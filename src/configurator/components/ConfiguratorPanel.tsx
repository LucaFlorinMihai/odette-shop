import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  CalendarDays,
  Candy,
  Check,
  Cherry,
  Cookie,
  Droplet,
  Droplets,
  Grape,
  Image as ImageIcon,
  Info,
  Lock,
  PawPrint,
  Ribbon,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react'
import {
  FROSTING_COLOR_OPTIONS,
  FROSTING_STYLE_OPTIONS,
  SHAPE_OPTIONS,
  SIZE_OPTIONS,
  TIER_OPTIONS,
  TOPPING_OPTIONS,
  basePriceForSize,
  cakeNote,
  calculatePrice,
  flavorText,
  formatAddOn,
  formatKg,
  formatLei,
  formatServings,
  getCakeSpecs,
  getEarliestDeliveryLabel,
  isDefaultConfig,
  multiTierAllowed,
  optionDescription,
  optionLabel,
  sizeDimensions,
  type CakeConfig,
  type CakeShape,
  type FrostingStyle,
  type ToppingId,
  type TierCount,
} from '../types/cake'
import { usePrices } from '../prices'
import { flavorColors } from '../flavorColors'
import { useConfiguratorText, useLang } from '../i18n'
import { PhotoError, preparePhoto, type CakePhoto } from '../lib/photo'

interface ConfiguratorPanelProps {
  config: CakeConfig
  onChange: (patch: Partial<CakeConfig>) => void
  onOpenSummary: () => void
  /** Readuce tortul la configurația inițială */
  onReset: () => void
  /** Poza comestibilă aleasă (rămâne în browser până la comandă) */
  photo: CakePhoto | null
  onPhoto: (photo: CakePhoto) => void
}

const STEPS = [1, 2, 3, 4, 5] as const

const stepId = (step: number) => `pas-${step}`

// ---------------------------------------------------------------------------
// Elemente de interfață
// ---------------------------------------------------------------------------

/** Bară lipicioasă de navigare rapidă între pași; evidențiază pasul vizibil la derulare. */
function StepNav() {
  const t = useConfiguratorText('panel')
  const [active, setActive] = useState(1)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const visible = new Set<number>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const n = Number(e.target.id.replace('pas-', ''))
          if (e.isIntersecting) visible.add(n)
          else visible.delete(n)
        }
        if (visible.size > 0) setActive(Math.min(...visible))
      },
      { rootMargin: '-15% 0px -65% 0px' },
    )
    for (const s of STEPS) {
      const el = document.getElementById(stepId(s))
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [])

  const jump = (step: number) => {
    setActive(step)
    document.getElementById(stepId(step))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <nav
      aria-label={t.stepsNav}
      className="sticky top-[92px] z-30 rounded-2xl lg:top-[136px] border border-slate-200 bg-white/90 p-1.5 shadow-[0_4px_18px_rgba(15,23,42,0.06)] backdrop-blur-md"
    >
      <ol className="grid grid-cols-5 gap-1">
        {STEPS.map((s) => {
          const on = active === s
          return (
            <li key={s}>
              <button
                type="button"
                onClick={() => jump(s)}
                aria-current={on ? 'step' : undefined}
                className={`relative w-full rounded-xl px-1 py-2 text-center text-[12px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-royal ${
                  on ? 'bg-royal/[0.06] text-royal' : 'text-slate2 hover:text-royal'
                }`}
              >
                <span className="sm:hidden">{s}</span>
                <span className="hidden sm:inline">
                  {s}. {t.steps[s - 1]}
                </span>
                <span
                  className={`absolute inset-x-3 bottom-0.5 h-[3px] rounded-full bg-royal transition-opacity ${
                    on ? 'opacity-100' : 'opacity-0'
                  }`}
                  aria-hidden="true"
                />
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function StepCard({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  const t = useConfiguratorText('panel')
  return (
    <section
      id={stepId(step)}
      className="scroll-mt-20 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"
      aria-labelledby={`${stepId(step)}-titlu`}
    >
      <header className="mb-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D3587]">
          {t.step} {String(step).padStart(2, '0')}
        </p>
        <h2 id={`${stepId(step)}-titlu`} className="mt-1 font-serif text-xl font-semibold text-[#111827]">
          {title}
        </h2>
      </header>
      <div className="space-y-6">{children}</div>
    </section>
  )
}

function Group({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div>
      <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-slate2">{label}</h3>
      {children}
      {note}
    </div>
  )
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-xs leading-relaxed text-slate2">{children}</p>
}

interface TileProps {
  selected: boolean
  onClick: () => void
  disabled?: boolean
  role?: 'radio' | 'checkbox'
  label: string
  children: ReactNode
  className?: string
}

/** Placă selectabilă: bordură + inel Royal Blue, umplere fină și bifă circulară când este activă. */
function Tile({ selected, onClick, disabled, role = 'radio', label, children, className = '' }: TileProps) {
  const state = disabled
    ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-45'
    : selected
      ? 'border-[#1D3587] bg-[#1D3587]/[0.035] ring-1 ring-[#1D3587] shadow-sm'
      : 'border-slate-200 bg-white hover:border-[#1D3587]/50 hover:bg-[#F4F6F9]/70'

  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      aria-label={label}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onClick={onClick}
      className={`relative rounded-2xl border p-4 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D3587] focus-visible:ring-offset-2 ${state} ${className}`}
    >
      {selected && !disabled && (
        <span
          className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-[#1D3587] text-white"
          aria-hidden="true"
        >
          <Check size={12} strokeWidth={3} />
        </span>
      )}
      {disabled && (
        <span className="absolute right-3 top-3 text-slate2" aria-hidden="true">
          <Lock size={14} />
        </span>
      )}
      {children}
    </button>
  )
}

interface PriceTagProps {
  /** Supliment în lei; 0 se afișează „inclus” */
  value?: number
  /** Text liber, folosit în locul sumei (ex.: „210 lei/kg”) */
  text?: string
  active?: boolean
  activeLabel?: string
}

function PriceTag({ value = 0, text, active, activeLabel }: PriceTagProps) {
  const t = useConfiguratorText('panel')
  const label = active && activeLabel ? activeLabel : (text ?? (value === 0 ? t.included : formatAddOn(value)))
  return <span className={`text-xs font-semibold ${active ? 'text-[#1D3587]' : 'text-slate2'}`}>{label}</span>
}

// ---------------------------------------------------------------------------
// Ilustrații SVG
// ---------------------------------------------------------------------------

function palette(active: boolean) {
  return active
    ? { stroke: '#1D3587', top: '#EEF2FF', side: '#C9D3F2' }
    : { stroke: '#64748B', top: '#FFFFFF', side: '#E2E8F0' }
}

const HEART_PATH =
  'M28 34C14 27 10 21 10 16.5C10 12.5 13 10 16.5 10C21 10 25 13 28 17C31 13 35 10 39.5 10C43 10 46 12.5 46 16.5C46 21 42 27 28 34Z'

/** Pictograme de tort în perspectivă 3D: cilindru, paralelipiped și inimă extrudată. */
function ShapeIcon({ shape, active }: { shape: CakeShape; active: boolean }) {
  const c = palette(active)
  const stroke = { stroke: c.stroke, strokeWidth: 1.8, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14" aria-hidden="true">
      {shape === 'round' && (
        <>
          <path d="M10 24v14c0 3.9 8 7 18 7s18-3.1 18-7V24" fill={c.side} {...stroke} />
          <ellipse cx="28" cy="24" rx="18" ry="7" fill={c.top} {...stroke} />
          <path d="M14 31c4 2 9 3 14 3" fill="none" stroke={c.stroke} strokeWidth="1" strokeLinecap="round" opacity="0.35" />
        </>
      )}
      {shape === 'rectangle' && (
        <>
          <polygon points="5,24 33,33 33,45 5,36" fill={c.side} {...stroke} />
          <polygon points="33,33 51,24 51,36 33,45" fill={c.side} fillOpacity="0.7" {...stroke} />
          <polygon points="23,15 51,24 33,33 5,24" fill={c.top} {...stroke} />
        </>
      )}
      {shape === 'heart' && (
        <>
          {[12, 10, 8, 6, 4, 2].map((dy) => (
            <path key={dy} d={HEART_PATH} transform={`translate(0 ${dy})`} fill={c.side} stroke={c.stroke} strokeWidth="0.6" />
          ))}
          <path d={HEART_PATH} transform="translate(0 12)" fill="none" {...stroke} />
          <path d={HEART_PATH} fill={c.top} {...stroke} />
        </>
      )}
    </svg>
  )
}

/** Siluetă de tort etajat: 1, 2 sau 3 niveluri. */
function TierIcon({ tiers, active, locked }: { tiers: TierCount; active: boolean; locked: boolean }) {
  const c = palette(active && !locked)
  const widths = [38, 28, 19]
  const h = 10
  const totalH = tiers * h + (tiers - 1) * 1.5
  const baseY = 50
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14" aria-hidden="true">
      <ellipse cx="28" cy="51" rx="22" ry="2.6" fill={c.side} />
      {Array.from({ length: tiers }).map((_, i) => {
        const w = widths[i]
        const y = baseY - (i + 1) * h - i * 1.5
        return (
          <g key={i}>
            <rect x={28 - w / 2} y={y} width={w} height={h} rx="2.5" fill={c.top} stroke={c.stroke} strokeWidth="1.6" />
            <path
              d={`M${28 - w / 2 + 2} ${y + 3.2}H${28 + w / 2 - 2}`}
              stroke={c.stroke}
              strokeWidth="1"
              opacity="0.35"
              strokeLinecap="round"
            />
          </g>
        )
      })}
      {tiers > 0 && (
        <circle cx="28" cy={baseY - totalH - 3} r="2.2" fill={c.stroke} opacity={active && !locked ? 1 : 0.5} />
      )}
    </svg>
  )
}

/** Secțiune transversală circulară: dungi alternante de blat și cremă. */
function CrossSection({ sponge, filling }: { sponge: string; filling: string }) {
  const id = useId()
  const stripes = [
    { y: 0, h: 14, c: sponge },
    { y: 14, h: 8, c: filling },
    { y: 22, h: 14, c: sponge },
    { y: 36, h: 8, c: filling },
    { y: 44, h: 12, c: sponge },
  ]
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14 shrink-0" aria-hidden="true">
      <defs>
        <clipPath id={id}>
          <circle cx="28" cy="28" r="26" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        {stripes.map((s, i) => (
          <rect key={i} x="0" y={s.y} width="56" height={s.h} fill={s.c} />
        ))}
      </g>
      <circle cx="28" cy="28" r="26" fill="none" stroke="rgba(15,23,42,0.14)" strokeWidth="1.5" />
    </svg>
  )
}

function StyleIcon({ style, active }: { style: FrostingStyle; active: boolean }) {
  const c = palette(active)
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14 shrink-0" aria-hidden="true">
      <rect x="10" y="18" width="36" height="26" rx="4" fill="#F3D59B" stroke={c.stroke} strokeWidth="1.8" />
      <rect x="10" y="27" width="36" height="5" fill="#C83E6B" opacity="0.85" />
      {style === 'naked' && <rect x="10" y="38" width="36" height="4" fill="#F3D59B" opacity="0.0" />}
      {style !== 'naked' && (
        <rect x="8" y="16" width="40" height="30" rx="7" fill="#FFFFFF" stroke={c.stroke} strokeWidth="1.8" />
      )}
      {style === 'textured' &&
        [13, 20, 28, 36, 43].map((cx) => (
          <circle key={cx} cx={cx} cy="16" r="3.2" fill="#FFFFFF" stroke={c.stroke} strokeWidth="1.4" />
        ))}
      {style === 'smooth' && <path d="M14 24h28" stroke={c.stroke} strokeWidth="1" opacity="0.3" strokeLinecap="round" />}
    </svg>
  )
}

const TOPPING_ICONS: Record<ToppingId, typeof Droplets> = {
  drip: Droplets,
  sprinkles: Sparkles,
  cherries: Cherry,
  chocolateShards: Candy,
  freshFruit: Grape,
  macarons: Cookie,
  ladyfingers: Ribbon,
  caramelDrip: Droplet,
  figurine: PawPrint,
  photo: ImageIcon,
}

// ---------------------------------------------------------------------------
// Panou
// ---------------------------------------------------------------------------

export default function ConfiguratorPanel({
  config,
  onChange,
  onOpenSummary,
  onReset,
  photo,
  onPhoto,
}: ConfiguratorPanelProps) {
  const allowMultiTier = multiTierAllowed(config.shape)
  const colorDisabled = config.frostingStyle === 'naked'
  const prices = usePrices()
  const lang = useLang()
  const t = useConfiguratorText('panel')
  const price = calculatePrice(config, prices, lang)
  // Pagina e pre-randată la build: data se calculează abia în browser,
  // altfel HTML-ul ar conține data build-ului.
  const [deliveryLabel, setDeliveryLabel] = useState('')

  // Pe telefon butonul cu prețul e abia la final, după cei 5 pași: până ajunge acolo,
  // clientul vede prețul într-o bară fixă jos (doar sub lg, unde panoul nu stă lângă tort).
  const endRef = useRef<HTMLDivElement>(null)
  const [endBelow, setEndBelow] = useState(false)
  // La fiecare derulare (nu IntersectionObserver: un salt direct din subsol în vârf,
  // ca la atingerea barei de sus pe iPhone, nu trece prin buton și n-ar anunța nimic)
  useEffect(() => {
    let frame = 0
    const check = () => {
      frame = 0
      const el = endRef.current
      if (el) setEndBelow(el.getBoundingClientRect().top > window.innerHeight)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check)
    }
    check()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      cancelAnimationFrame(frame)
    }
  }, [])

  // Butonul WhatsApp (fix, dreapta-jos pe tot site-ul) urcă deasupra barei cât timp ea se vede
  useEffect(() => {
    const phone = window.matchMedia('(max-width: 1023.98px)')
    const root = document.documentElement
    const apply = () => root.style.setProperty('--wa-lift', endBelow && phone.matches ? '72px' : '0px')
    apply()
    phone.addEventListener('change', apply)
    return () => {
      phone.removeEventListener('change', apply)
      root.style.removeProperty('--wa-lift')
    }
  }, [endBelow])

  useEffect(() => {
    setDeliveryLabel(getEarliestDeliveryLabel(new Date(), lang))
  }, [lang])

  // Poza comestibilă: input-ul de fișier e mereu în pagină, ca bifarea decorului să-l poată deschide
  const fileRef = useRef<HTMLInputElement>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const choosePhoto = () => fileRef.current?.click()
  const onFile = async (file: File | undefined) => {
    if (!file) return
    setPhotoBusy(true)
    setPhotoError(null)
    try {
      onPhoto(await preparePhoto(file))
    } catch (err) {
      setPhotoError(err instanceof PhotoError && err.problem === 'tooLarge' ? t.photoTooLarge : t.photoUnreadable)
    } finally {
      setPhotoBusy(false)
    }
  }

  const toggleTopping = (id: ToppingId) => {
    const adding = !config.toppings.includes(id)
    const next = adding ? [...config.toppings, id] : config.toppings.filter((t) => t !== id)
    onChange({ toppings: next })
    // Prima bifare a pozei deschide direct alegerea fișierului (în același clic)
    if (id === 'photo' && adding && !photo) choosePhoto()
  }

  return (
    <div className="flex flex-col gap-5">
      <StepNav />

      {/* Pasul 1 — Formă și Dimensiune */}
      <StepCard step={1} title={t.shapeSize}>
        <Group label={t.shape}>
          <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label={t.shape}>
            {SHAPE_OPTIONS.map((o) => {
              const selected = config.shape === o.id
              return (
                <Tile
                  key={o.id}
                  label={optionLabel(o, lang)}
                  selected={selected}
                  onClick={() => onChange({ shape: o.id })}
                  className="flex flex-col items-center gap-1.5 text-center"
                >
                  <ShapeIcon shape={o.id} active={selected} />
                  <span className="text-sm font-semibold text-[#111827]">{optionLabel(o, lang)}</span>
                  <PriceTag value={prices.shape[o.id]} active={selected} />
                </Tile>
              )
            })}
          </div>
        </Group>

        <Group label={t.size}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" role="radiogroup" aria-label={t.size}>
            {SIZE_OPTIONS.map((o) => {
              const selected = config.size === o.id
              const specs = getCakeSpecs({ ...config, size: o.id })
              return (
                <Tile key={o.id} label={optionLabel(o, lang)} selected={selected} onClick={() => onChange({ size: o.id })}>
                  <span className="block text-base font-semibold text-[#111827]">{optionLabel(o, lang)}</span>
                  <span className={`mt-1 block text-sm font-bold ${selected ? 'text-[#1D3587]' : 'text-[#111827]'}`}>
                    {sizeDimensions(config.shape, o.id)}
                  </span>
                  <span className="mt-1 block text-xs leading-snug text-slate2">
                    {formatServings(specs, lang)}
                    <br />~{formatKg(specs.weightKg, lang)}
                  </span>
                  <span className="mt-2 block">
                    <PriceTag text={`${t.from} ${formatLei(basePriceForSize(config, o.id, prices), lang)}`} active={selected} />
                  </span>
                </Tile>
              )
            })}
          </div>
        </Group>
      </StepCard>

      {/* Pasul 2 — Număr de niveluri */}
      <StepCard step={2} title={t.tiersTitle}>
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label={t.tiersGroup}>
          {TIER_OPTIONS.map((o) => {
            const locked = o.id !== 1 && !allowMultiTier
            const selected = config.tiers === o.id
            return (
              <Tile
                key={o.id}
                label={locked ? `${optionLabel(o, lang)} (${t.unavailable})` : optionLabel(o, lang)}
                disabled={locked}
                selected={selected}
                onClick={() => onChange({ tiers: o.id })}
                className="flex flex-col items-center gap-1.5 text-center"
              >
                <TierIcon tiers={o.id} active={selected} locked={locked} />
                <span className="text-sm font-semibold text-[#111827]">{optionLabel(o, lang)}</span>
                <PriceTag value={prices.tiers[o.id]} active={selected && !locked} />
              </Tile>
            )
          })}
        </div>
        {!allowMultiTier && (
          <div
            role="status"
            className="-mt-2 flex items-start gap-2.5 rounded-xl border border-[#1D3587]/20 bg-[#EEF2FF] px-4 py-3 text-sm text-[#1D3587]"
          >
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>{cakeNote('multiTier', lang)}</p>
          </div>
        )}
      </StepCard>

      {/* Pasul 3 — Aroma: torturile din catalog, vândute la kg */}
      <StepCard step={3} title={t.flavorTitle}>
        <div className="grid grid-cols-1 gap-3" role="radiogroup" aria-label={t.flavor}>
          {prices.flavors.map((o) => {
            const selected = config.flavor === o.id
            const colors = flavorColors(o.id)
            const text = flavorText(o, lang)
            return (
              <Tile
                key={o.id}
                label={text.label}
                selected={selected}
                onClick={() => onChange({ flavor: o.id })}
                className="flex items-center gap-4 pr-12"
              >
                <CrossSection sponge={colors.sponge} filling={colors.filling} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-snug text-[#111827]">{text.label}</span>
                  <span className="mt-1 block text-xs leading-snug text-slate2">{text.description}</span>
                  <span className="mt-1.5 block">
                    <PriceTag text={`${o.pricePerKg} lei/kg`} active={selected} />
                  </span>
                </span>
              </Tile>
            )
          })}
        </div>
      </StepCard>

      {/* Pasul 4 — Stil îmbrăcare și culoare exterior */}
      <StepCard step={4} title={t.decorTitle}>
        <Group label={t.style}>
          <div className="grid grid-cols-1 gap-3" role="radiogroup" aria-label={t.style}>
            {FROSTING_STYLE_OPTIONS.map((o) => {
              const selected = config.frostingStyle === o.id
              return (
                <Tile
                  key={o.id}
                  label={optionLabel(o, lang)}
                  selected={selected}
                  onClick={() => onChange({ frostingStyle: o.id })}
                  className="flex items-center gap-4 pr-12"
                >
                  <StyleIcon style={o.id} active={selected} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[#111827]">{optionLabel(o, lang)}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-slate2">{optionDescription(o, lang)}</span>
                    <span className="mt-1 block">
                      <PriceTag value={prices.frostingStyle[o.id]} active={selected} />
                    </span>
                  </span>
                </Tile>
              )
            })}
          </div>
        </Group>

        <Group label={t.color} note={colorDisabled ? <Hint>{cakeNote('nakedColor', lang)}</Hint> : undefined}>
          <div
            className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-6"
            role="radiogroup"
            aria-label={t.color}
          >
            {FROSTING_COLOR_OPTIONS.map((o) => {
              const selected = !colorDisabled && config.frostingColor === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={optionLabel(o, lang)}
                  disabled={colorDisabled}
                  onClick={() => onChange({ frostingColor: o.id })}
                  className={`group flex flex-col items-center gap-2 rounded-xl focus:outline-none ${
                    colorDisabled ? 'cursor-not-allowed opacity-50' : ''
                  }`}
                >
                  <span
                    className={`relative block h-14 w-14 rounded-full border border-black/10 shadow-sm transition-all group-focus-visible:ring-2 group-focus-visible:ring-[#1D3587] group-focus-visible:ring-offset-2 ${
                      selected
                        ? 'ring-[3px] ring-[#1D3587] ring-offset-2'
                        : colorDisabled
                          ? ''
                          : 'group-hover:ring-2 group-hover:ring-[#1D3587]/40 group-hover:ring-offset-2'
                    }`}
                    style={{ background: o.hex }}
                  >
                    {selected && (
                      <span
                        className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#1D3587] text-white"
                        aria-hidden="true"
                      >
                        <Check size={12} strokeWidth={3.5} />
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-center text-[11px] font-medium leading-tight ${selected ? 'text-[#1D3587]' : 'text-slate2'}`}
                  >
                    {optionLabel(o, lang)}
                  </span>
                </button>
              )
            })}
          </div>
        </Group>
      </StepCard>

      {/* Pasul 5 — Decorațiuni */}
      <StepCard step={5} title={t.extraTitle}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="group" aria-label={t.extraGroup}>
          {TOPPING_OPTIONS.map((o) => {
            const selected = config.toppings.includes(o.id)
            const Icon = TOPPING_ICONS[o.id]
            return (
              <Tile
                key={o.id}
                role="checkbox"
                label={optionLabel(o, lang)}
                selected={selected}
                onClick={() => toggleTopping(o.id)}
                className="pr-10"
              >
                <span
                  className={`mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl ${
                    selected ? 'bg-[#1D3587] text-white' : 'bg-[#EEF2FF] text-[#1D3587]'
                  }`}
                  aria-hidden="true"
                >
                  <Icon size={18} />
                </span>
                <span className="block text-sm font-semibold text-[#111827]">{optionLabel(o, lang)}</span>
                <span className="mt-1 block text-xs leading-snug text-slate2">{optionDescription(o, lang)}</span>
                <span className="mt-2 block">
                  <PriceTag value={prices.topping[o.id]} active={selected} activeLabel={t.selected} />
                </span>
              </Tile>
            )
          })}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void onFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        {config.toppings.includes('photo') && (
          <div className="mt-4 rounded-2xl border border-[#1D3587]/20 bg-[#F7F9FF] p-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
                {photo ? (
                  <img src={photo.url} alt={t.photoPreview} className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon size={22} className="text-slate-300" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111827]">{t.photoTitle}</p>
                <button
                  type="button"
                  onClick={choosePhoto}
                  disabled={photoBusy}
                  className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#1D3587] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142663] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D3587] focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  <Upload size={14} aria-hidden="true" />
                  {photoBusy ? t.photoWorking : photo ? t.photoChange : t.photoChoose}
                </button>
              </div>
            </div>
            {photoError && (
              <p role="alert" className="mt-2 text-xs font-medium text-crimson">
                {photoError}
              </p>
            )}
            <p className="mt-2 text-xs leading-snug text-slate2">{config.tiers > 1 ? t.photoTiered : t.photoHint}</p>
          </div>
        )}
      </StepCard>

      {/* La final: prețul și rezumatul într-un singur buton (bonul complet e în rezumat) */}
      <div ref={endRef} className="mt-2">
        <button
          type="button"
          onClick={onOpenSummary}
          className="flex w-full items-center justify-between gap-3 rounded-full bg-[#1D3587] py-2 pl-6 pr-2 text-left text-white shadow-[0_10px_30px_rgba(29,53,135,0.35)] transition-colors hover:bg-[#142663] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D3587] focus-visible:ring-offset-2"
        >
          <span className="text-sm font-semibold">{t.summary}</span>
          <span className="rounded-full bg-white px-4 py-1.5 text-right leading-tight text-[#1D3587]" aria-live="polite">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate2">{t.estimate}</span>
            <span className="block font-serif text-lg font-bold">{formatLei(price.total, lang)}</span>
          </span>
        </button>
      </div>

      {/* min-h: rândul își păstrează locul până se calculează data în browser */}
      <div className="-mt-2 flex min-h-[2rem] flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate2">
        <span className="flex items-center gap-1.5">
          {deliveryLabel && (
            <>
              <CalendarDays size={13} aria-hidden="true" />
              {t.earliest} {deliveryLabel}
            </>
          )}
        </span>
        <button
          type="button"
          onClick={onReset}
          disabled={isDefaultConfig(config, prices)}
          className="flex items-center gap-1.5 rounded-full px-2 py-1.5 font-semibold transition-colors hover:text-[#1D3587] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D3587] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-slate2"
        >
          <RotateCcw size={13} aria-hidden="true" />
          {t.reset}
        </button>
      </div>

      {endBelow && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-6px_20px_rgba(15,23,42,0.08)] backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={onOpenSummary}
            className="mx-auto flex w-full max-w-md items-center justify-between gap-3 rounded-full bg-[#1D3587] py-1.5 pl-5 pr-1.5 text-left text-white transition-colors hover:bg-[#142663] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D3587] focus-visible:ring-offset-2"
          >
            <span className="text-sm font-semibold">{t.summaryShort}</span>
            <span className="rounded-full bg-white px-3.5 py-1 text-right leading-tight text-[#1D3587]">
              <span className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-slate2">{t.estimate}</span>
              <span className="block font-serif text-base font-bold">{formatLei(price.total, lang)}</span>
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
