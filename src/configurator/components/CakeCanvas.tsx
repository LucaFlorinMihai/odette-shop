import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three/examples/jsm/controls/OrbitControls.js'
import * as THREE from 'three'
import { Move3d, Pause, Play, RotateCw, Scissors } from 'lucide-react'
import CakeModel from './CakeModel'
import { flavorColors } from '../flavorColors'
import { usePrices } from '../prices'
import { useLang, useText } from '../i18n'
import {
  STAND_TOP,
  flavorText,
  getCakeMetrics,
  type CakeConfig,
  type CakeSize,
  type TierCount,
} from '../types/cake'

type ViewMode = 'overview' | 'top'

const TEXT = {
  ro: {
    hint: 'Trage pentru a roti · Derulează pentru zoom',
    flavors: 'Aromă rapidă',
    view3d: 'Vedere 3D',
    viewTop: 'Vedere de sus',
    resetView: 'Resetare vedere',
    rotate: 'Rotire',
    rotateStop: 'Oprește rotirea tortului',
    rotateStart: 'Pornește rotirea tortului',
    cutaway: 'Secțiune interior',
    cutawayOn: 'Secțiune activă — apasă pentru tort întreg',
    cutawayOff: 'Tort întreg — apasă pentru secțiune',
    replay: 'Redă din nou animația feliei',
  },
  en: {
    hint: 'Drag to rotate · Scroll to zoom',
    flavors: 'Quick flavour',
    view3d: '3D view',
    viewTop: 'Top view',
    resetView: 'Reset view',
    rotate: 'Rotate',
    rotateStop: 'Stop rotating the cake',
    rotateStart: 'Start rotating the cake',
    cutaway: 'Inside view',
    cutawayOn: 'Cut slice shown — click for the whole cake',
    cutawayOff: 'Whole cake — click to cut a slice',
    replay: 'Replay the slice animation',
  },
}

interface CameraGoal {
  position: THREE.Vector3
  target: THREE.Vector3
}

// ---------------------------------------------------------------------------
// Cameră: cadrul „hero” la nivelul tortului + presetări
// ---------------------------------------------------------------------------

const FOV = 34
const HERO_POSITION = new THREE.Vector3(0, 1.42, 3.35)
const HERO_TARGET = new THREE.Vector3(0, 0.72, 0)
const HERO_OFFSET = HERO_POSITION.clone().sub(HERO_TARGET)
const HERO_DIST = HERO_OFFSET.length()
const HERO_DIR = HERO_OFFSET.clone().normalize()

/**
 * Pentru tortul implicit (mediu, 1 nivel) rezultă exact cadrul hero. Pentru alte
 * dimensiuni / niveluri, camera se depărtează doar cât e nevoie ca tortul să încapă.
 */
function computeGoal(size: CakeSize, tiers: TierCount, mode: ViewMode, aspect: number): CameraGoal {
  // Fără toppinguri, ca să nu se reîncadreze camera la fiecare activare de drip
  const m = getCakeMetrics({
    shape: 'round',
    size,
    tiers,
    flavor: '',
    frostingStyle: 'smooth',
    frostingColor: 'butter',
    toppings: [],
    showCutaway: true,
  })
  const topY = STAND_TOP + m.cakeHeight
  const tanV = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  const tanH = tanV * Math.max(aspect, 0.4)

  if (mode === 'top') {
    const target = new THREE.Vector3(0, topY - 0.12, 0)
    const extent = m.baseRadius + 0.55
    const d = Math.max(2.6, extent / tanV, extent / tanH)
    const el = THREE.MathUtils.degToRad(74)
    return {
      target,
      position: new THREE.Vector3(0, target.y + d * Math.sin(el), d * Math.cos(el)),
    }
  }

  const ty = HERO_TARGET.y + Math.max(0, topY - (STAND_TOP + 1)) * 0.5
  const needV = (topY - ty) / tanV
  const needH = (m.baseRadius * 1.12) / tanH
  const dist = Math.max(HERO_DIST, needV, needH)
  const target = new THREE.Vector3(0, ty, 0)
  return { target, position: target.clone().add(HERO_DIR.clone().multiplyScalar(dist)) }
}

/**
 * Tortul se rotește singur, încet, la 360° (se poate opri din butonul „Rotire”); pornește
 * oprit pentru cei care au cerut mișcare redusă în sistem.
 */
const AUTO_ROTATE =
  typeof window === 'undefined' || !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/** Durata unei rotații complete ≈ 60 / AUTO_ROTATE_SPEED secunde */
const AUTO_ROTATE_SPEED = 1.5

/** Animație de cameră — se oprește imediat ce utilizatorul trage de OrbitControls. */
function CameraRig({
  size,
  tiers,
  mode,
  nonce,
  rotate,
}: {
  size: CakeSize
  tiers: TierCount
  mode: ViewMode
  nonce: number
  rotate: boolean
}) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null
  const viewport = useThree((s) => s.size)
  const aspect = Math.round((viewport.width / Math.max(viewport.height, 1)) * 10) / 10
  const active = useRef(false)

  const goal = useMemo(() => computeGoal(size, tiers, mode, aspect), [size, tiers, mode, aspect])

  useEffect(() => {
    active.current = true
  }, [goal, nonce])

  useEffect(() => {
    if (!controls) return
    const stop = () => {
      active.current = false
    }
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])

  useFrame((_, delta) => {
    if (!controls) return
    // Rotirea automată se oprește cât timp camera se mută spre un cadru nou,
    // altfel cele două mișcări s-ar contrazice și camera n-ar mai ajunge la destinație.
    if (!active.current) {
      controls.autoRotate = rotate
      return
    }
    controls.autoRotate = false
    const k = 1 - Math.exp(-delta * 5)
    camera.position.lerp(goal.position, k)
    controls.target.lerp(goal.target, k)
    controls.update()
    if (camera.position.distanceTo(goal.position) < 0.01 && controls.target.distanceTo(goal.target) < 0.01) {
      active.current = false
    }
  })

  return null
}

// ---------------------------------------------------------------------------
// Scenă
// ---------------------------------------------------------------------------

function StudioLights() {
  return (
    <>
      <ambientLight intensity={0.32} />
      <hemisphereLight args={['#ffffff', '#dfe5ee', 0.42]} />
      {/* Cheia: lumină naturală de fereastră, din stânga-sus */}
      <directionalLight
        position={[-5.2, 7.5, 4.8]}
        intensity={2.1}
        color="#FFFAF3"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-camera-near={1}
        shadow-camera-far={25}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={6}
        shadow-camera-bottom={-4}
      />
      <directionalLight position={[6, 4, 3]} intensity={0.5} color="#EAF0FF" />
      <directionalLight position={[0, 5, -7]} intensity={0.6} color="#ffffff" />
    </>
  )
}

function ProceduralEnvironment() {
  // Mediu de studio procedural (rezervă, fără HDR extern)
  return (
    <Environment resolution={256} environmentIntensity={0.85}>
      <color attach="background" args={['#cfd6e2']} />
      <Lightformer form="rect" intensity={3} position={[0, 6, 4]} scale={[12, 4, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={1.6} position={[-6, 3, 0]} scale={[6, 5, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={1.6} position={[6, 3, -1]} scale={[6, 5, 1]} target={[0, 0, 0]} />
      <Lightformer form="circle" intensity={2} position={[0, 4, -6]} scale={5} target={[0, 0, 0]} />
    </Environment>
  )
}

class EnvBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** Environment „studio”; dacă se încarcă greu sau eșuează, rămâne mediul procedural. */
function SceneEnvironment() {
  return (
    <EnvBoundary fallback={<ProceduralEnvironment />}>
      <Suspense fallback={<ProceduralEnvironment />}>
        <Environment preset="studio" environmentIntensity={0.9} />
      </Suspense>
    </EnvBoundary>
  )
}

/** Fotografia din spatele scenei 3D (servită din public/images). */
const BACKGROUND_PHOTO = '/images/configurator/fundal-patiserie.jpg'

// ---------------------------------------------------------------------------
// Componenta principală
// ---------------------------------------------------------------------------

interface CakeCanvasProps {
  config: CakeConfig
  onChange: (patch: Partial<CakeConfig>) => void
}

const pillBase =
  'rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2'
const pillOff = 'border-line bg-white text-ink hover:border-royal hover:text-royal'
const pillOn = 'border-royal bg-royal text-white hover:bg-royal-dark'

export default function CakeCanvas({ config, onChange }: CakeCanvasProps) {
  const [mode, setMode] = useState<ViewMode>('overview')
  const [nonce, setNonce] = useState(0)
  const [replayNonce, setReplayNonce] = useState(0)
  const [rotate, setRotate] = useState(AUTO_ROTATE)

  const prices = usePrices()
  const lang = useLang()
  const t = useText(TEXT)

  const selectView = useCallback((next: ViewMode) => {
    setMode(next)
    setNonce((n) => n + 1)
  }, [])

  const replaySlice = useCallback(() => {
    if (!config.showCutaway) onChange({ showCutaway: true })
    else setReplayNonce((n) => n + 1)
  }, [config.showCutaway, onChange])


  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl bg-[#F4EFE9]">
      {/* Fotografia de fundal: ușor estompată, ca tortul să rămână în prim-plan */}
      <div
        aria-hidden="true"
        className="absolute inset-0 scale-105 bg-cover bg-center"
        style={{ backgroundImage: `url(${BACKGROUND_PHOTO})`, filter: 'blur(3px) saturate(0.9)' }}
      />
      <div aria-hidden="true" className="absolute inset-0 bg-white/10" />
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: FOV, near: 0.1, far: 100, position: [HERO_POSITION.x, HERO_POSITION.y, HERO_POSITION.z] }}
        gl={{ antialias: true, alpha: true }}
        style={{ position: 'absolute', inset: 0 }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.05
        }}
      >
        <StudioLights />
        <SceneEnvironment />

        <CakeModel config={config} replayNonce={replayNonce} />


        <OrbitControls
          makeDefault
          autoRotate={rotate}
          autoRotateSpeed={AUTO_ROTATE_SPEED}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          target={[HERO_TARGET.x, HERO_TARGET.y, HERO_TARGET.z]}
          minDistance={2.4}
          maxDistance={10}
          minPolarAngle={0.12}
          maxPolarAngle={Math.PI / 2 - 0.04}
        />
        <CameraRig size={config.size} tiers={config.tiers} mode={mode} nonce={nonce} rotate={rotate} />
      </Canvas>

      {/* Indiciu */}
      <div className="pointer-events-none absolute left-4 top-4 hidden items-center gap-2 text-[11px] font-medium text-slate2 sm:flex">
        <Move3d size={14} />
        {t.hint}
      </div>

      {/* Șină verticală cu arome rapide */}
      <div
        className="absolute left-4 top-1/2 z-10 hidden -translate-y-1/2 flex-col gap-2 rounded-full border border-white/70 bg-white/70 p-2 shadow-md backdrop-blur-md sm:flex"
        role="radiogroup"
        aria-label={t.flavors}
      >
        {prices.flavors.map((o) => {
          const active = config.flavor === o.id
          const colors = flavorColors(o.id)
          const text = flavorText(o, lang)
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={text.label}
              onClick={() => onChange({ flavor: o.id })}
              className={`group relative h-7 w-7 rounded-full border border-black/10 shadow-sm transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D3587] ${
                active ? 'scale-110 ring-2 ring-[#1D3587] ring-offset-2 ring-offset-white' : 'hover:scale-105'
              }`}
              style={{ background: `linear-gradient(135deg, ${colors.sponge} 50%, ${colors.filling} 50%)` }}
            >
              {/* Descrierea apare lângă culoare doar cât timp mouse-ul (sau focusul) e pe ea */}
              <span className="pointer-events-none invisible absolute left-full top-1/2 ml-4 w-[250px] -translate-y-1/2 rounded-xl border border-slate-200/80 border-l-4 border-l-[#1D3587] bg-white/95 p-3.5 text-left opacity-0 shadow-lg backdrop-blur-md transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100">
                <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D3587]">
                  {text.label.toLocaleUpperCase(lang === 'en' ? 'en-GB' : 'ro-RO')}
                </span>
                <span className="mt-1 block text-xs font-normal leading-snug text-slate2">{text.description}</span>
                <span className="mt-1.5 block text-xs font-semibold text-ink">{o.pricePerKg} lei/kg</span>
              </span>
            </button>
          )
        })}
      </div>

      {/* Controale suprapuse (jos) */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-3 sm:p-4"
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-line bg-white/85 p-1.5 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => selectView('overview')}
            aria-pressed={mode === 'overview'}
            className={`${pillBase} ${mode === 'overview' ? pillOn : pillOff}`}
          >
            {t.view3d}
          </button>
          <button
            type="button"
            onClick={() => selectView('top')}
            aria-pressed={mode === 'top'}
            className={`${pillBase} ${mode === 'top' ? pillOn : pillOff}`}
          >
            {t.viewTop}
          </button>
          <button type="button" onClick={() => selectView('overview')} className={`${pillBase} ${pillOff}`}>
            {t.resetView}
          </button>
          <button
            type="button"
            onClick={() => setRotate((r) => !r)}
            aria-pressed={rotate}
            title={rotate ? t.rotateStop : t.rotateStart}
            className={`${pillBase} flex items-center gap-1.5 ${rotate ? pillOn : pillOff}`}
          >
            {rotate ? <Pause size={13} /> : <RotateCw size={13} />}
            {t.rotate}
          </button>

          <span className="mx-0.5 hidden h-5 w-px bg-line sm:block" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onChange({ showCutaway: !config.showCutaway })}
            aria-pressed={config.showCutaway}
            title={config.showCutaway ? t.cutawayOn : t.cutawayOff}
            className={`${pillBase} flex items-center gap-1.5 ${config.showCutaway ? pillOn : pillOff}`}
          >
            <Scissors size={13} />
            {t.cutaway}
          </button>
          <button
            type="button"
            onClick={replaySlice}
            aria-label={t.replay}
            title={t.replay}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-royal hover:text-royal focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2"
          >
            <Play size={12} fill="currentColor" className="ml-px" />
          </button>
        </div>
      </div>
    </div>
  )
}
