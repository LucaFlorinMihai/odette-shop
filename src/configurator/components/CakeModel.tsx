import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DependencyList } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  CENTER_TOPPINGS,
  CRUMB_COUNT,
  CUT_WEDGES,
  DRIP_CAP,
  FROSTING_COLOR_OPTIONS,
  SLICE_DURATION_S,
  SLICE_INTRO_DELAY_MS,
  SLICE_LIFT,
  SLICE_SLIDE_DISTANCE,
  SLICE_TILT,
  RECTANGLE_HALF_DEPTH,
  RECTANGLE_HALF_WIDTH,
  STAND_TOP,
  dripTopping,
  getCakeMetrics,
  type CakeConfig,
  type CakeShape,
  type CutWedge,
  type FrostingStyle,
  type TierDims,
} from '../types/cake'
import { flavorColors, type FlavorColors } from '../flavorColors'

// ---------------------------------------------------------------------------
// Utilitare: random determinist, contururi, geometrii
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2

/** Cele două jumătăți ale fiecărui nivel: corpul tortului (fără felie) și felia decupată. */
type Part = 'body' | 'slice'

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashString(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Conturul 2D (în planul XY) pentru o formă. După rotateX(-π/2) devine contur în planul XZ (z = -y). */
function makeOutlineShape(shape: CakeShape, r: number): THREE.Shape {
  const s = new THREE.Shape()
  if (shape === 'round') {
    s.absarc(0, 0, r, 0, Math.PI * 2, false)
    return s
  }
  if (shape === 'rectangle') {
    // Latura lungă spre cameră; aceeași arie ca tortul rotund (vezi RECTANGLE_HALF_WIDTH)
    const w = r * RECTANGLE_HALF_WIDTH
    const h = r * RECTANGLE_HALF_DEPTH
    const c = h * 0.16
    s.moveTo(-w + c, -h)
    s.lineTo(w - c, -h)
    s.absarc(w - c, -h + c, c, -Math.PI / 2, 0, false)
    s.lineTo(w, h - c)
    s.absarc(w - c, h - c, c, 0, Math.PI / 2, false)
    s.lineTo(-w + c, h)
    s.absarc(-w + c, h - c, c, Math.PI / 2, Math.PI, false)
    s.lineTo(-w, -h + c)
    s.absarc(-w + c, -h + c, c, Math.PI, Math.PI * 1.5, false)
    return s
  }
  // Inimă (curbă parametrică clasică), centrată și scalată la lățimea 2r
  const k = (r / 16) * 1.02
  const steps = 160
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2
    const x = 16 * Math.pow(Math.sin(t), 3)
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    const px = x * k
    const py = (y + 2.5) * k
    if (i === 0) s.moveTo(px, py)
    else s.lineTo(px, py)
  }
  s.closePath()
  return s
}

interface OutlinePoint {
  x: number
  z: number
  nx: number
  nz: number
}

/** Puncte echidistante pe conturul formei (în planul XZ) împreună cu normalele exterioare. */
function outlinePoints(shape: CakeShape, r: number, count: number): OutlinePoint[] {
  const s = makeOutlineShape(shape, r)
  const raw = s.getSpacedPoints(count).slice(0, count)
  const pts = raw.map((p) => ({ x: p.x, z: -p.y }))
  let cx = 0
  let cz = 0
  for (const p of pts) {
    cx += p.x
    cz += p.z
  }
  cx /= pts.length
  cz /= pts.length
  return pts.map((p, i) => {
    const prev = pts[(i - 1 + pts.length) % pts.length]
    const next = pts[(i + 1) % pts.length]
    const tx = next.x - prev.x
    const tz = next.z - prev.z
    const len = Math.hypot(tx, tz) || 1
    let nx = tz / len
    let nz = -tx / len
    if (nx * (p.x - cx) + nz * (p.z - cz) < 0) {
      nx = -nx
      nz = -nz
    }
    return { x: p.x, z: p.z, nx, nz }
  })
}

function outlineLength(shape: CakeShape, r: number): number {
  return makeOutlineShape(shape, r).getLength()
}

function pointInPolygon(x: number, z: number, poly: { x: number; z: number }[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) {
      inside = !inside
    }
  }
  return inside
}

// ---------------------------------------------------------------------------
// Secțiune: contururi 2D solide (watertight) pentru corp și pentru felia complementară
// ---------------------------------------------------------------------------

interface V2 {
  x: number
  y: number
}

function wrapPi(a: number): number {
  let r = (a + Math.PI) % TAU
  if (r < 0) r += TAU
  return r - Math.PI
}

/** true dacă punctul (x, z) din spațiul local al tortului cade în pana feliei (cu o marjă). */
function inCut(x: number, z: number, cut: CutWedge, margin = 0): boolean {
  const ang = Math.atan2(-z, x) // spațiul Shape: y = -z
  return Math.abs(wrapPi(ang - cut.center)) < cut.width / 2 + margin
}

/**
 * Decide cărei jumătăți îi aparține o decorațiune. Punctele din pană merg pe felie,
 * restul pe corp; centrul exact (vârful penei) aparține feliei. Împreună cele două
 * jumătăți dau exact setul complet de decorațiuni (fără goluri când felia e închisă).
 */
function inPart(part: Part, x: number, z: number, cut: CutWedge): boolean {
  const inside = Math.hypot(x, z) < 0.04 || inCut(x, z, cut, 0)
  return part === 'slice' ? inside : !inside
}

function densePoints(shape: CakeShape, r: number, count = 288): V2[] {
  const pts = makeOutlineShape(shape, r).getSpacedPoints(count)
  pts.pop()
  return pts.map((p) => ({ x: p.x, y: p.y }))
}

/** Primul punct în care raza din origine (unghi `ang`) iese din contur. */
function rayHit(poly: V2[], ang: number): V2 {
  const dx = Math.cos(ang)
  const dy = Math.sin(ang)
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const ex = b.x - a.x
    const ey = b.y - a.y
    const den = dx * ey - dy * ex
    if (Math.abs(den) < 1e-9) continue
    const t = (a.x * ey - a.y * ex) / den
    const u = (a.x * dy - a.y * dx) / den
    if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t
  }
  return { x: dx * best, y: dy * best }
}

/** Punctele conturului care rămân (în afara penei), în ordine crescătoare a unghiului, începând de la muchia th2. */
function keptArc(poly: V2[], cut: CutWedge): V2[] {
  const th2 = cut.center + cut.width / 2
  const span = TAU - cut.width
  return poly
    .map((p) => {
      let rel = (Math.atan2(p.y, p.x) - th2) % TAU
      if (rel < 0) rel += TAU
      return { p, rel }
    })
    .filter((i) => i.rel > 1e-4 && i.rel < span - 1e-4)
    .sort((a, b) => a.rel - b.rel)
    .map((i) => i.p)
}

/** Punctele conturului din interiorul penei, în ordine crescătoare a unghiului, începând de la muchia th1. */
function wedgeArc(poly: V2[], cut: CutWedge): V2[] {
  const th1 = cut.center - cut.width / 2
  return poly
    .map((p) => {
      let rel = (Math.atan2(p.y, p.x) - th1) % TAU
      if (rel < 0) rel += TAU
      return { p, rel }
    })
    .filter((i) => i.rel > 1e-4 && i.rel < cut.width - 1e-4)
    .sort((a, b) => a.rel - b.rel)
    .map((i) => i.p)
}

/**
 * Contur solid: corpul tortului cu pana lipsă (capetele penei se unesc în (0, 0)) sau felia
 * complementară (pana însăși). Cele două conturi folosesc exact aceleași muchii de tăiere.
 */
/** Câte puncte are fiecare muchie de tăiere: straturile se pot ondula de-a lungul ei */
const CUT_STEPS = 28

/** Puncte intermediare pe muchia de tăiere (fără capete) */
function cutPoints(s: THREE.Shape, x0: number, y0: number, x1: number, y1: number) {
  for (let k = 1; k < CUT_STEPS; k++) {
    const t = k / CUT_STEPS
    s.lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)
  }
}

function wedgeShape(shape: CakeShape, r: number, cut: CutWedge, part: Part): THREE.Shape {
  const th1 = cut.center - cut.width / 2
  const th2 = cut.center + cut.width / 2
  const s = new THREE.Shape()

  if (part === 'slice') {
    s.moveTo(0, 0)
    if (shape === 'round') {
      cutPoints(s, 0, 0, r * Math.cos(th1), r * Math.sin(th1))
      s.absarc(0, 0, r, th1, th2, false)
      cutPoints(s, r * Math.cos(th2), r * Math.sin(th2), 0, 0)
      s.lineTo(0, 0)
      return s
    }
    const poly = densePoints(shape, r)
    const h1 = rayHit(poly, th1)
    const h2 = rayHit(poly, th2)
    cutPoints(s, 0, 0, h1.x, h1.y)
    s.lineTo(h1.x, h1.y)
    for (const p of wedgeArc(poly, cut)) s.lineTo(p.x, p.y)
    s.lineTo(h2.x, h2.y)
    cutPoints(s, h2.x, h2.y, 0, 0)
    s.lineTo(0, 0)
    return s
  }

  if (shape === 'round') {
    s.moveTo(0, 0)
    cutPoints(s, 0, 0, r * Math.cos(th2), r * Math.sin(th2))
    s.absarc(0, 0, r, th2, th1 + TAU, false)
    cutPoints(s, r * Math.cos(th1), r * Math.sin(th1), 0, 0)
    s.lineTo(0, 0)
    return s
  }
  const poly = densePoints(shape, r)
  const h2 = rayHit(poly, th2)
  const h1 = rayHit(poly, th1)
  s.moveTo(0, 0)
  cutPoints(s, 0, 0, h2.x, h2.y)
  s.lineTo(h2.x, h2.y)
  for (const p of keptArc(poly, cut)) s.lineTo(p.x, p.y)
  s.lineTo(h1.x, h1.y)
  cutPoints(s, h1.x, h1.y, 0, 0)
  s.lineTo(0, 0)
  return s
}

/** Coajă de cremă în formă de „C” (corp) sau segmentul complementar (felie). */
function ringShape(shape: CakeShape, ro: number, ri: number, cut: CutWedge, part: Part): THREE.Shape {
  const th1 = cut.center - cut.width / 2
  const th2 = cut.center + cut.width / 2
  const outer = densePoints(shape, ro)
  const inner = densePoints(shape, ri)
  const s = new THREE.Shape()

  if (part === 'slice') {
    const o1 = rayHit(outer, th1)
    s.moveTo(o1.x, o1.y)
    for (const p of wedgeArc(outer, cut)) s.lineTo(p.x, p.y)
    const o2 = rayHit(outer, th2)
    s.lineTo(o2.x, o2.y)
    const i2 = rayHit(inner, th2)
    s.lineTo(i2.x, i2.y)
    for (const p of wedgeArc(inner, cut).reverse()) s.lineTo(p.x, p.y)
    const i1 = rayHit(inner, th1)
    s.lineTo(i1.x, i1.y)
    s.closePath()
    return s
  }

  const o2 = rayHit(outer, th2)
  s.moveTo(o2.x, o2.y)
  for (const p of keptArc(outer, cut)) s.lineTo(p.x, p.y)
  const o1 = rayHit(outer, th1)
  s.lineTo(o1.x, o1.y)
  const i1 = rayHit(inner, th1)
  s.lineTo(i1.x, i1.y)
  for (const p of keptArc(inner, cut).reverse()) s.lineTo(p.x, p.y)
  const i2 = rayHit(inner, th2)
  s.lineTo(i2.x, i2.y)
  s.closePath()
  return s
}

/**
 * Margine neregulată (stil Naked): cât iese sau intră peretele, în funcție de unghi și înălțime.
 * Depinde doar de poziția din spațiu, deci corpul și felia se potrivesc exact la tăietură.
 */
export interface Wobble {
  /** Cât se abate peretele, în unități 3D (± amp) */
  amp: number
  /** Înălțimea bazei stratului în nivel, ca straturile vecine să nu aibă același contur */
  y0: number
  seed: number
}

function edgeNoise(angle: number, y: number, seed: number): number {
  const p = (k: number) => ((seed * 9301 + k * 49297) % 233280) / 233280 * TAU
  return (
    0.5 * Math.sin(3 * angle + p(1) + y * 2.1) +
    0.3 * Math.sin(7 * angle + p(2) - y * 5.3) +
    0.2 * Math.sin(17 * angle + p(3) + y * 9.7)
  )
}

function applyWobble(geometry: THREE.BufferGeometry, r: number, wobble: Wobble) {
  const pos = geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const d = Math.hypot(x, z)
    // Doar peretele exterior (și muchia lui de pe fața tăiată), nu centrul
    const w = THREE.MathUtils.smoothstep(d / r, 0.6, 0.95)
    if (w === 0 || d === 0) continue
    const shift = wobble.amp * w * edgeNoise(Math.atan2(z, x), wobble.y0 + pos.getY(i), wobble.seed)
    pos.setXYZ(i, x * (1 + shift / d), pos.getY(i), z * (1 + shift / d))
  }
  pos.needsUpdate = true
  geometry.computeBoundingSphere()
}

/**
 * Granițele dintre straturi nu sunt drepte: urcă și coboară puțin, ca la un tort adevărat.
 * Fiecare graniță (numerotată de jos în sus) are ondularea ei, care depinde doar de (x, z):
 * stratul de dedesubt și cel de deasupra se potrivesc exact, la fel corpul și felia.
 */
export interface LayerWave {
  /** Granița de jos a stratului (null = dreaptă, ex.: baza tortului) */
  below: number | null
  /** Granița de sus (null = dreaptă, ex.: sub capacul de cremă) */
  above: number | null
  seed: number
  amp: number
}

function boundaryOffset(x: number, z: number, boundary: number, seed: number, amp: number): number {
  const p = (k: number) => (((seed * 31 + boundary * 17 + k * 7) * 0.6180339) % 1) * TAU
  return (
    amp *
    (0.5 * Math.sin(x * 7.3 + z * 3.1 + p(1)) +
      0.32 * Math.sin(-x * 4.1 + z * 11.7 + p(2)) +
      0.18 * Math.sin(x * 21.3 + z * 17.9 + p(3)))
  )
}

function applyLayerWave(geometry: THREE.BufferGeometry, height: number, wave: LayerWave) {
  const pos = geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const t = THREE.MathUtils.clamp(pos.getY(i) / height, 0, 1)
    const below = wave.below === null ? 0 : boundaryOffset(x, z, wave.below, wave.seed, wave.amp)
    const above = wave.above === null ? 0 : boundaryOffset(x, z, wave.above, wave.seed, wave.amp)
    pos.setY(i, pos.getY(i) + (1 - t) * below + t * above)
  }
  pos.needsUpdate = true
  geometry.computeBoundingSphere()
}

/** Geometrie de strat cu baza la y = 0 și vârful la y = height (ExtrudeGeometry cu margini rotunjite fin). */
function createSlabGeometry(
  shape: CakeShape,
  r: number,
  height: number,
  bevel: number,
  part: Part,
  innerRadius: number | null,
  wobble: Wobble | null = null,
  wave: LayerWave | null = null,
): THREE.BufferGeometry {
  const cut = CUT_WEDGES[shape]
  const ro = r - bevel
  const outline =
    innerRadius !== null
      ? ringShape(shape, ro, innerRadius + bevel, cut, part)
      : wedgeShape(shape, ro, cut, part)

  const extruded = new THREE.ExtrudeGeometry(outline, {
    depth: Math.max(height - 2 * bevel, 0.001),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 96,
    steps: 1,
  })
  extruded.rotateX(-Math.PI / 2)
  extruded.translate(0, bevel, 0)
  const smooth = toCreasedNormals(extruded, Math.PI / 4)
  extruded.dispose()
  if (wobble) applyWobble(smooth, r, wobble)
  if (wave) applyLayerWave(smooth, height, wave)
  return smooth
}

// ---------------------------------------------------------------------------
// Texturi procedurale <canvas>: cremă de unt cu spatulă și blat poros de pandișpan
// ---------------------------------------------------------------------------

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D indisponibil')
  return [canvas, ctx]
}

/** Desenează de 9 ori (cu deplasări ±dimensiune), pentru ca textura să se repete fără cusătură. */
function drawWrapped(w: number, h: number, draw: (dx: number, dy: number) => void) {
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) draw(ox * w, oy * h)
  }
}

let butterTexture: THREE.CanvasTexture | null = null

/**
 * Cremă de unt: striații orizontale de cuțit de paletă + micro-bule de aer.
 * Aceeași hartă în tonuri de gri servește ca bumpMap și roughnessMap.
 */
function getButterTexture(): THREE.CanvasTexture {
  if (butterTexture) return butterTexture
  const S = 512
  const [canvas, ctx] = makeCanvas(S, S)
  const rand = mulberry32(7331)

  ctx.fillStyle = '#EBEBEB'
  ctx.fillRect(0, 0, S, S)

  // Striații orizontale (periodice pe X ca să nu apară cusături)
  ctx.lineCap = 'round'
  for (let i = 0; i < 30; i++) {
    const baseY = rand() * S
    const width = 2 + rand() * 6
    const amp = 1 + rand() * 3
    const cycles = 1 + Math.floor(rand() * 3)
    const phase = rand() * TAU
    const dark = rand() < 0.55
    ctx.strokeStyle = dark
      ? `rgba(70,70,70,${0.1 + rand() * 0.16})`
      : `rgba(255,255,255,${0.3 + rand() * 0.35})`
    ctx.lineWidth = width
    for (const oy of [-S, 0, S]) {
      ctx.beginPath()
      for (let x = 0; x <= S; x += 8) {
        const y = baseY + oy + Math.sin((x / S) * TAU * cycles + phase) * amp
        if (x === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }

  // Micro-bule de aer
  for (let i = 0; i < 70; i++) {
    const x = rand() * S
    const y = rand() * S
    const r = 0.8 + rand() * 2.2
    drawWrapped(S, S, (dx, dy) => {
      const g = ctx.createRadialGradient(x + dx - r * 0.3, y + dy - r * 0.3, 0, x + dx, y + dy, r)
      g.addColorStop(0, 'rgba(60,60,60,0.55)')
      g.addColorStop(0.7, 'rgba(90,90,90,0.25)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x + dx, y + dy, r, 0, TAU)
      ctx.fill()
    })
  }

  // Granulație fină
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.12)'
    ctx.fillRect(rand() * S, rand() * S, 1.2, 1.2)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(0.5, 0.5)
  tex.anisotropy = 8
  butterTexture = tex
  return tex
}

interface SpongeTextures {
  map: THREE.CanvasTexture
  bump: THREE.Texture
}

const spongeCache = new Map<string, SpongeTextures>()

/** Blat poros: structură celulară de miez de pandișpan, amestecată cu culoarea aromei alese. */
function getSpongeTextures(hex: string): SpongeTextures {
  const cached = spongeCache.get(hex)
  if (cached) return cached

  const S = 512
  const [canvas, ctx] = makeCanvas(S, S)
  const rand = mulberry32(hashString(hex))

  ctx.fillStyle = hex
  ctx.fillRect(0, 0, S, S)

  // Variații line de ton (zone mai deschise / mai închise)
  for (let i = 0; i < 260; i++) {
    const x = rand() * S
    const y = rand() * S
    const r = 8 + rand() * 26
    const light = rand() < 0.5
    drawWrapped(S, S, (dx, dy) => {
      const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
      g.addColorStop(0, light ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x + dx, y + dy, r, 0, TAU)
      ctx.fill()
    })
  }

  // Pori celulari: foarte mulți și mărunți, câțiva mai mari, în nuanța blatului
  // (umbra unui por e tot culoarea blatului, mai închisă: nu gri)
  const poreShade = shade(hex, -0.2)
  for (let i = 0; i < 1500; i++) {
    const x = rand() * S
    const y = rand() * S
    const rx = 0.8 + Math.pow(rand(), 2.4) * 4.6
    const ry = rx * (0.55 + rand() * 0.45)
    const rot = rand() * Math.PI
    const alpha = 0.45 + rand() * 0.4
    drawWrapped(S, S, (dx, dy) => {
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      ctx.beginPath()
      ctx.ellipse(x + dx + 0.7, y + dy + 0.7, rx, ry, rot, 0, TAU)
      ctx.fill()
      ctx.globalAlpha = alpha
      ctx.fillStyle = poreShade
      ctx.beginPath()
      ctx.ellipse(x + dx, y + dy, rx, ry, rot, 0, TAU)
      ctx.fill()
      ctx.globalAlpha = 1
    })
  }

  // Granulație fină
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.08)'
    ctx.fillRect(rand() * S, rand() * S, 1, 1)
  }

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.repeat.set(0.45, 0.45)
  map.anisotropy = 8

  const bump = map.clone()
  bump.colorSpace = THREE.NoColorSpace
  bump.needsUpdate = true

  const result = { map, bump }
  spongeCache.set(hex, result)
  return result
}

// ---------------------------------------------------------------------------
// Crema dintre blaturi: mousse cu bule de aer, dâre de sos și bucăți (fructe, nuci)
// ---------------------------------------------------------------------------

const fillingCache = new Map<string, THREE.CanvasTexture>()

function shade(hex: string, amount: number): string {
  const c = new THREE.Color(hex)
  c.offsetHSL(0, 0, amount)
  return `#${c.getHexString()}`
}

function getFillingTexture(hex: string, flavor?: FlavorColors): THREE.CanvasTexture {
  const key = JSON.stringify([hex, flavor?.inclusions ?? null, flavor?.streaks ?? null])
  const cached = fillingCache.get(key)
  if (cached) return cached

  const S = 512
  const [canvas, ctx] = makeCanvas(S, S)
  const rand = mulberry32(hashString(key))
  ctx.fillStyle = hex
  ctx.fillRect(0, 0, S, S)

  // Mousse: tonuri ușor diferite, întinse pe orizontală (crema se întinde cu spatula)
  for (let i = 0; i < 150; i++) {
    const x = rand() * S
    const y = rand() * S
    const r = 10 + rand() * 34
    const light = rand() < 0.5
    drawWrapped(S, S, (dx, dy) => {
      ctx.save()
      ctx.translate(x + dx, y + dy)
      ctx.scale(1.8, 0.6)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
      g.addColorStop(0, light ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, TAU)
      ctx.fill()
      ctx.restore()
    })
  }

  // Dâre de sos / curd, ondulate, mai mult pe orizontală
  if (flavor?.streaks) {
    for (let i = 0; i < 34; i++) {
      const x = rand() * S
      const y = rand() * S
      const len = 40 + rand() * 110
      const width = 1.5 + rand() * 3.5
      const bend = (rand() - 0.5) * 40
      drawWrapped(S, S, (dx, dy) => {
        ctx.strokeStyle = flavor.streaks as string
        ctx.globalAlpha = 0.35 + rand() * 0.35
        ctx.lineWidth = width
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(x + dx, y + dy)
        ctx.quadraticCurveTo(x + dx + len / 2, y + dy + bend, x + dx + len, y + dy + bend * 0.3)
        ctx.stroke()
        ctx.globalAlpha = 1
      })
    }
  }

  // Bule de aer
  for (let i = 0; i < 1800; i++) {
    const x = rand() * S
    const y = rand() * S
    const r = 0.6 + Math.pow(rand(), 2) * 2.2
    drawWrapped(S, S, (dx, dy) => {
      ctx.fillStyle = 'rgba(0,0,0,0.13)'
      ctx.beginPath()
      ctx.ellipse(x + dx, y + dy, r * 1.3, r, 0, 0, TAU)
      ctx.fill()
    })
  }

  // Bucățile din cremă
  const inc = flavor?.inclusions
  if (inc) {
    const pick = () => inc.colors[Math.floor(rand() * inc.colors.length)]
    const amount = inc.amount ?? 1
    if (inc.kind === 'cubes') {
      for (let i = 0; i < 1000 * amount; i++) {
        const x = rand() * S
        const y = rand() * S
        const w = 5 + rand() * 7
        const h = w * (0.7 + rand() * 0.5)
        const rot = (rand() - 0.5) * 0.9
        const color = pick()
        drawWrapped(S, S, (dx, dy) => {
          ctx.save()
          ctx.translate(x + dx, y + dy)
          ctx.rotate(rot)
          ctx.fillStyle = 'rgba(0,0,0,0.10)'
          ctx.fillRect(-w / 2 + 1, -h / 2 + 1.5, w, h)
          ctx.fillStyle = color
          ctx.fillRect(-w / 2, -h / 2, w, h)
          ctx.fillStyle = shade(color, 0.12)
          ctx.fillRect(-w / 2, -h / 2, w, h * 0.28)
          ctx.restore()
        })
      }
    } else if (inc.kind === 'berries') {
      for (let i = 0; i < 300 * amount; i++) {
        const x = rand() * S
        const y = rand() * S
        const r = 4.5 + rand() * 4
        const color = pick()
        drawWrapped(S, S, (dx, dy) => {
          // Sucul prelins în cremă, în jurul boabei
          const g = ctx.createRadialGradient(x + dx, y + dy, r * 0.6, x + dx, y + dy, r * 2.4)
          g.addColorStop(0, color + '66')
          g.addColorStop(1, color + '00')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.ellipse(x + dx, y + dy, r * 2.6, r * 1.6, 0, 0, TAU)
          ctx.fill()
          ctx.fillStyle = color
          ctx.beginPath()
          ctx.ellipse(x + dx, y + dy, r, r * 0.9, 0, 0, TAU)
          ctx.fill()
          ctx.fillStyle = 'rgba(255,255,255,0.28)'
          ctx.beginPath()
          ctx.arc(x + dx - r * 0.35, y + dy - r * 0.35, r * 0.28, 0, TAU)
          ctx.fill()
        })
      }
    } else if (inc.kind === 'bits') {
      for (let i = 0; i < 1400 * amount; i++) {
        const x = rand() * S
        const y = rand() * S
        const r = 1.2 + rand() * 2.6
        const color = pick()
        const pts = Array.from({ length: 6 }, (_, k) => {
          const a = (k / 6) * TAU
          const rr = r * (0.6 + rand() * 0.6)
          return [Math.cos(a) * rr, Math.sin(a) * rr * 0.75]
        })
        drawWrapped(S, S, (dx, dy) => {
          ctx.fillStyle = color
          ctx.beginPath()
          pts.forEach(([px, py], k) => (k ? ctx.lineTo(x + dx + px, y + dy + py) : ctx.moveTo(x + dx + px, y + dy + py)))
          ctx.closePath()
          ctx.fill()
          // Semințe
          ctx.fillStyle = 'rgba(250,225,190,0.7)'
          ctx.fillRect(x + dx, y + dy, 1, 1)
        })
      }
    } else {
      for (let i = 0; i < 950 * amount; i++) {
        const x = rand() * S
        const y = rand() * S
        const r = 1.6 + rand() * 2.6
        const color = pick()
        const pts = Array.from({ length: 5 }, (_, k) => {
          const a = (k / 5) * TAU + rand() * 0.6
          const rr = r * (0.7 + rand() * 0.5)
          return [Math.cos(a) * rr, Math.sin(a) * rr]
        })
        drawWrapped(S, S, (dx, dy) => {
          ctx.fillStyle = color
          ctx.strokeStyle = shade(color, -0.18)
          ctx.lineWidth = 1
          ctx.beginPath()
          pts.forEach(([px, py], k) => (k ? ctx.lineTo(x + dx + px, y + dy + py) : ctx.moveTo(x + dx + px, y + dy + py)))
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
        })
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.repeat.set(0.45, 0.45)
  map.anisotropy = 8
  fillingCache.set(key, map)
  return map
}

// ---------------------------------------------------------------------------
// Hook: obiect three.js creat o dată și eliberat automat
// ---------------------------------------------------------------------------

function useDisposable<T extends { dispose(): void }>(factory: () => T, deps: DependencyList): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const obj = useMemo(factory, deps)
  useEffect(() => () => obj.dispose(), [obj])
  return obj
}

// ---------------------------------------------------------------------------
// Primitive reutilizabile
// ---------------------------------------------------------------------------

type SlabVariant = 'sponge' | 'filling' | 'butter' | 'ganache'

function createSlabMaterial(variant: SlabVariant, color: string, flavor?: FlavorColors): THREE.Material {
  switch (variant) {
    case 'filling': {
      const map = getFillingTexture(color, flavor)
      return new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map,
        bumpMap: map,
        bumpScale: 0.006,
        roughness: 0.6,
        metalness: 0,
      })
    }
    case 'sponge': {
      const t = getSpongeTextures(color)
      return new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: t.map,
        bumpMap: t.bump,
        bumpScale: 0.025,
        roughness: 0.85,
        metalness: 0,
      })
    }
    case 'butter': {
      const t = getButterTexture()
      return new THREE.MeshStandardMaterial({
        color,
        bumpMap: t,
        bumpScale: 0.016,
        roughnessMap: t,
        roughness: 0.56,
        metalness: 0.02,
      })
    }
    case 'ganache':
      return new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      })
    default:
      return new THREE.MeshStandardMaterial({ color, roughness: 0.45 })
  }
}

interface SlabProps {
  shape: CakeShape
  radius: number
  height: number
  y?: number
  color: string
  variant: SlabVariant
  bevel?: number
  part: Part
  /** Dacă e setat, se generează o coajă în formă de „C” / segmentul ei complementar */
  innerRadius?: number | null
  /** Margine neregulată (stil Naked) */
  wobble?: Wobble | null
  /** Granițe ondulate între straturi */
  wave?: LayerWave | null
  /** Pentru cremă: bucățile și dârele aromei */
  flavor?: FlavorColors
}

/** Grosimea cojii de cremă de pe pereți */
const SKIN = 0.05
/** Grosimea capacului de cremă de pe fața superioară */
const CAP = 0.05
/** Rotunjirea fină a marginilor (ExtrudeGeometry: bevelSize / bevelThickness) */
const BEVEL = 0.012
/** Rotunjirea muchiei superioare a capacului de cremă */
const CAP_BEVEL = 0.02

function Slab({
  shape,
  radius,
  height,
  y = 0,
  color,
  variant,
  bevel = BEVEL,
  part,
  innerRadius = null,
  wobble = null,
  wave = null,
  flavor,
}: SlabProps) {
  const geometry = useDisposable(
    () => createSlabGeometry(shape, radius, height, bevel, part, innerRadius, wobble, wave),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      shape,
      radius,
      height,
      bevel,
      part,
      innerRadius,
      wobble?.amp,
      wobble?.y0,
      wobble?.seed,
      wave?.below,
      wave?.above,
      wave?.seed,
      wave?.amp,
    ],
  )
  const material = useDisposable(() => createSlabMaterial(variant, color, flavor), [variant, color, flavor])

  return <mesh geometry={geometry} material={material} position={[0, y, 0]} castShadow receiveShadow />
}

interface InstancedProps {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrices: THREE.Matrix4[]
  colors?: THREE.Color[]
}

function Instanced({ geometry, material, matrices, colors }: InstancedProps) {
  const ref = useRef<THREE.InstancedMesh>(null)

  // Când se schimbă geometria sau materialul (ex.: altă culoare de cremă), R3F
  // reconstruiește InstancedMesh-ul din `args`, iar instanța nouă pornește cu matrice
  // identitate. De aceea pozițiile se rescriu și la schimbarea lor; altfel fiecare
  // mărgea ar apărea ca o sferă de rază 1 în centrul tortului.
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    if (colors) colors.forEach((c, i) => mesh.setColorAt(i, c))
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices, colors, geometry, material])

  if (matrices.length === 0) return null
  return (
    <instancedMesh
      key={matrices.length}
      ref={ref}
      args={[geometry, material, matrices.length]}
      frustumCulled={false}
      castShadow
      receiveShadow
    />
  )
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _e = new THREE.Euler()
const _up = new THREE.Vector3(0, 1, 0)

function compose(px: number, py: number, pz: number, yaw: number, sx: number, sy: number, sz: number): THREE.Matrix4 {
  _p.set(px, py, pz)
  _q.setFromAxisAngle(_up, yaw)
  _s.set(sx, sy, sz)
  return _m.clone().compose(_p, _q, _s)
}

function composeEuler(
  px: number,
  py: number,
  pz: number,
  rx: number,
  ry: number,
  rz: number,
  sx = 1,
  sy = sx,
  sz = sx,
): THREE.Matrix4 {
  _p.set(px, py, pz)
  _e.set(rx, ry, rz, 'YXZ')
  _q.setFromEuler(_e)
  _s.set(sx, sy, sz)
  return _m.clone().compose(_p, _q, _s)
}

// ---------------------------------------------------------------------------
// Geometrii partajate (materialele sunt create per componentă, ca să poată
// fi estompate independent pe felie)
// ---------------------------------------------------------------------------

const PEARL_GEO = new THREE.SphereGeometry(1, 22, 16)

const DRIP_BODY_GEO = new THREE.CylinderGeometry(0.04, 0.04, 1, 14, 1)
const DRIP_BULB_GEO = new THREE.SphereGeometry(0.052, 14, 12)

const SPRINKLE_GEO = (() => {
  const g = new THREE.CapsuleGeometry(0.011, 0.05, 4, 8)
  g.rotateZ(Math.PI / 2)
  return g
})()

const CHERRY_GEO = new THREE.SphereGeometry(1, 32, 24)
const CRUMB_GEO = new THREE.DodecahedronGeometry(1, 0)

const SPRINKLE_PALETTE = ['#E94B6A', '#F6C945', '#4FB3E8', '#7AC74F', '#FFFFFF', '#D4AF37', '#FF8FB1', '#D4AF37'].map(
  (c) => new THREE.Color(c),
)

/** Culoarea glazurii prelinse: ciocolată neagră sau caramel sărat */
const DRIP_COLORS = { drip: '#2A140B', caramelDrip: '#B86B25' } as const

const makeDripMaterial = (color: string) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.14,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.55,
  })

// ---------------------------------------------------------------------------
// Stil Naked: strat subțire de cremă răzuit cu spatula, prin care se văd blaturile
// ---------------------------------------------------------------------------

/** Crema de unt de pe un tort naked (culoarea cremei nu se alege la acest stil) */
const NAKED_CREAM = '#F7F0E3'

let scrapedTexture: THREE.CanvasTexture | null = null

/**
 * Model de cremă răzuită (u = în jurul tortului, v = pe înălțime), folosit ca transparență:
 * un voal subțire peste tot, dungi lungi orizontale mai groase (urmele spatulei) și mai
 * multă cremă la muchia de sus și la bază. Se repetă perfect pe orizontală.
 */
function getScrapedTexture(): THREE.CanvasTexture {
  if (scrapedTexture) return scrapedTexture
  const W = 512
  const H = 256
  const [canvas, ctx] = makeCanvas(W, H)
  const rand = mulberry32(2024)
  // Dungi: lungi pe orizontală (kx mic), subțiri pe verticală (ky mare)
  const waves = Array.from({ length: 14 }, (_, i) => ({
    kx: 1 + Math.floor(rand() * (i < 5 ? 3 : 7)),
    ky: 10 + rand() * (i < 5 ? 14 : 40),
    phase: rand() * TAU,
    amp: i < 5 ? 0.5 : 0.25,
  }))
  // Zgârieturi fine ale spatulei: câte o valoare pe rând de pixeli, netezită
  const rows = Array.from({ length: H }, () => rand())
  const line = rows.map((_, i) => (rows[i] + rows[(i + 1) % H] + rows[(i + H - 1) % H]) / 3)
  const img = ctx.createImageData(W, H)
  for (let py = 0; py < H; py++) {
    const v = 1 - py / H
    const rim = Math.max(THREE.MathUtils.smoothstep(v, 0.88, 0.98), 1 - THREE.MathUtils.smoothstep(v, 0.01, 0.07))
    for (let px = 0; px < W; px++) {
      const x = px / W
      let n = 0
      // Fiecare dungă e orizontală; doar se unduiește puțin pe verticală de-a lungul tortului
      for (const w of waves) n += w.amp * Math.sin(w.ky * v * TAU * 0.25 + w.phase + 0.9 * Math.sin(TAU * w.kx * x + w.phase * 3))
      const streak = 0.5 + 0.5 * Math.tanh(2.2 * n - 0.35)
      const scratch = (line[py] - 0.5) * 0.35 * (0.6 + 0.4 * Math.sin(TAU * 3 * x + py * 0.07))
      const alpha = 0.16 + 0.62 * streak + scratch + rim * 0.55
      const g = Math.round(THREE.MathUtils.clamp(alpha, 0, 0.95) * 255)
      const k = (py * W + px) * 4
      img.data[k] = img.data[k + 1] = img.data[k + 2] = g
      img.data[k + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  scrapedTexture = tex
  return tex
}

/** Coordonate de textură: u în jurul tortului, v pe înălțime. Cusătura cade în pana feliei (nu se vede). */
function scrapedUVs(geometry: THREE.BufferGeometry, height: number, part: Part, repeat: number) {
  const pos = geometry.attributes.position as THREE.BufferAttribute
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    // Corpul n-are pana din față, felia n-are spatele: cusătura (±π) cade acolo unde lipsește peretele
    const a = part === 'body' ? Math.atan2(-x, -z) : Math.atan2(x, z)
    uv[i * 2] = ((a + Math.PI) / TAU) * repeat
    uv[i * 2 + 1] = pos.getY(i) / height
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

function ScrapedCream({ shape, radius, height, part }: { shape: CakeShape; radius: number; height: number; part: Part }) {
  const geometry = useDisposable(() => {
    const g = createSlabGeometry(shape, radius + 0.024, height, 0.004, part, radius + 0.004, {
      amp: 0.012,
      y0: 0,
      seed: 5,
    })
    scrapedUVs(g, height, part, Math.max(2, Math.round(radius * 3)))
    return g
  }, [shape, radius, height, part])
  const material = useDisposable(() => {
    const t = getScrapedTexture()
    // Voal translucid: se desenează după blaturi, deci nu scrie în buffer-ul de adâncime
    return new THREE.MeshStandardMaterial({
      color: NAKED_CREAM,
      alphaMap: t,
      transparent: true,
      depthWrite: false,
      bumpMap: t,
      bumpScale: 0.006,
      roughness: 0.6,
    })
  }, [])
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}

// ---------------------------------------------------------------------------
// Suportul de tort din porțelan, cu bordură aurie
// ---------------------------------------------------------------------------

function CakeStand({ plateRadius }: { plateRadius: number }) {
  const geometry = useDisposable(() => {
    // Profil (r, y) pentru un platou cu raza 1.6; scalat pe XZ în funcție de tort
    const pts: [number, number][] = [
      [0, 0],
      [0.82, 0],
      [0.86, 0.02],
      [0.86, 0.05],
      [0.78, 0.08],
      [0.5, 0.11],
      [0.3, 0.16],
      [0.2, 0.24],
      [0.23, 0.3],
      [0.15, 0.36],
      [0.13, 0.46],
      [0.2, 0.52],
      [0.2, 0.56],
      [0.55, 0.57],
      [1.4, 0.585],
      [1.55, 0.62],
      [1.6, 0.67],
      [1.6, 0.7],
      [1.57, 0.725],
      [1.5, 0.725],
      [1.47, STAND_TOP],
      [0, STAND_TOP],
    ]
    return new THREE.LatheGeometry(
      pts.map(([x, y]) => new THREE.Vector2(x, y)),
      128,
    )
  }, [])

  const s = plateRadius / 1.6
  const rimGeometry = useDisposable(() => {
    const g = new THREE.TorusGeometry(1.592 * s, 0.017, 16, 192)
    g.rotateX(Math.PI / 2)
    return g
  }, [s])

  return (
    <group>
      <mesh geometry={geometry} scale={[s, 1, s]} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#FFFFFF"
          roughness={0.15}
          clearcoat={0.6}
          clearcoatRoughness={0.1}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Bordură metalică aurie */}
      <mesh geometry={rimGeometry} position={[0, 0.702, 0]} castShadow>
        <meshStandardMaterial color="#D4AF37" metalness={0.85} roughness={0.22} envMapIntensity={1.3} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Margele de cremă (stil „Cu aveline / Texturat”)
// ---------------------------------------------------------------------------

interface PearlsProps {
  shape: CakeShape
  radius: number
  y: number
  color: string
  part: Part
  /** Cât de mult intră mărgelele spre interior față de marginea tortului */
  inset: number
}

const PEARL_RADIUS = 0.062
const PEARL_SPACING = 0.122

function PearlBorder({ shape, radius, y, color, part, inset }: PearlsProps) {
  const material = useDisposable(() => new THREE.MeshStandardMaterial({ color, roughness: 0.5 }), [color])

  const matrices = useMemo(() => {
    const cut = CUT_WEDGES[shape]
    const count = Math.max(12, Math.round(outlineLength(shape, radius) / PEARL_SPACING))
    const pts = outlinePoints(shape, radius, count).filter((p) => inPart(part, p.x, p.z, cut))
    return pts.map((p) =>
      compose(p.x - p.nx * inset, y, p.z - p.nz * inset, 0, PEARL_RADIUS, PEARL_RADIUS * 0.94, PEARL_RADIUS),
    )
  }, [shape, radius, y, part, inset])

  return <Instanced geometry={PEARL_GEO} material={material} matrices={matrices} />
}

// ---------------------------------------------------------------------------
// Chocolate Drip
// ---------------------------------------------------------------------------

interface DripProps {
  shape: CakeShape
  radius: number
  height: number
  topY: number
  seed: number
  part: Part
  color: string
  /** false: doar stratul de deasupra (pișcoturile acoperă pereții) */
  sides: boolean
}

function ChocolateDrip({ shape, radius, height, topY, seed, part, color, sides }: DripProps) {
  const material = useDisposable(() => makeDripMaterial(color), [color])

  const { bodies, bulbs } = useMemo(() => {
    const cut = CUT_WEDGES[shape]
    const rand = mulberry32(seed)
    const count = Math.max(14, Math.round(outlineLength(shape, radius) / 0.105))
    const pts = outlinePoints(shape, radius, count)
    const b: THREE.Matrix4[] = []
    const u: THREE.Matrix4[] = []
    const maxLen = height * 0.55
    for (const p of pts) {
      const len = 0.1 + Math.pow(rand(), 1.6) * (maxLen - 0.1)
      const w = 0.85 + rand() * 0.35
      if (!inPart(part, p.x, p.z, cut)) continue
      const yaw = Math.atan2(p.nx, p.nz)
      const top = topY + 0.02
      b.push(compose(p.x, top - len / 2, p.z, yaw, w, len, 0.55))
      u.push(compose(p.x, top - len, p.z, yaw, w, 1, 0.55))
    }
    return { bodies: b, bulbs: u }
  }, [shape, radius, height, topY, seed, part])

  return (
    <>
      <Slab
        shape={shape}
        radius={radius + 0.018}
        height={DRIP_CAP}
        y={topY}
        color={color}
        variant="ganache"
        bevel={0.016}
        part={part}
      />
      {sides && <Instanced geometry={DRIP_BODY_GEO} material={material} matrices={bodies} />}
      {sides && <Instanced geometry={DRIP_BULB_GEO} material={material} matrices={bulbs} />}
    </>
  )
}

// ---------------------------------------------------------------------------
// Toppinguri pe fața superioară
// ---------------------------------------------------------------------------

interface SprinklesProps {
  shape: CakeShape
  radius: number
  innerExclusion: number
  inset: number
  y: number
  seed: number
  part: Part
}

function Sprinkles({ shape, radius, innerExclusion, inset, y, seed, part }: SprinklesProps) {
  const material = useDisposable(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.1 }),
    [],
  )

  const { matrices, colors } = useMemo(() => {
    const cut = CUT_WEDGES[shape]
    const rand = mulberry32(seed)
    const poly = outlinePoints(shape, Math.max(radius - inset, 0.1), 90)
    const area = Math.PI * (radius * radius - innerExclusion * innerExclusion)
    const target = Math.round(Math.min(130, Math.max(24, area * 26)))
    const m: THREE.Matrix4[] = []
    const c: THREE.Color[] = []
    let accepted = 0
    let guard = 0
    // Setul complet se generează o singură dată (independent de jumătate), apoi se împarte corp / felie
    while (accepted < target && guard < target * 80) {
      guard++
      const x = (rand() * 2 - 1) * radius
      const z = (rand() * 2 - 1) * radius
      if (!pointInPolygon(x, z, poly)) continue
      if (Math.hypot(x, z) < innerExclusion) continue
      const rot = rand() * Math.PI
      const color = SPRINKLE_PALETTE[Math.floor(rand() * SPRINKLE_PALETTE.length)]
      accepted++
      if (!inPart(part, x, z, cut)) continue
      m.push(composeEuler(x, y + 0.012, z, 0, rot, 0))
      c.push(color)
    }
    return { matrices: m, colors: c }
  }, [shape, radius, innerExclusion, inset, y, seed, part])

  return <Instanced geometry={SPRINKLE_GEO} material={material} matrices={matrices} colors={colors} />
}

/** Poziții simetrice (x, z) în raport cu raza nivelului superior. */
function cherryLayout(shape: CakeShape, r: number, centerFree: boolean, aroundPhoto: boolean): [number, number][] {
  // Cu poză comestibilă în centru: cireșele stau pe margine, de jur împrejur
  if (aroundPhoto) {
    const count = r >= 0.8 ? 8 : 6
    // Fără punctele care intră peste poză (scobitura de sus a inimii)
    return outlinePoints(shape, r * 0.78, count)
      .filter((p) => Math.hypot(p.x, p.z) > r * 0.6)
      .map((p) => [p.x, p.z])
  }
  if (shape === 'heart') {
    return [
      [-0.42 * r, -0.22 * r],
      [0.42 * r, -0.22 * r],
      [-0.2 * r, 0.25 * r],
      [0.2 * r, 0.25 * r],
      [0, 0.56 * r],
    ]
  }
  const ringCount = r >= 0.8 ? 6 : r >= 0.6 ? 5 : 4
  const ring = r * 0.62
  const out: [number, number][] = []
  for (let i = 0; i < ringCount; i++) {
    const a = (i / ringCount) * Math.PI * 2 + Math.PI / 2
    out.push([Math.cos(a) * ring, Math.sin(a) * ring])
  }
  if (r >= 0.8 && centerFree) out.push([0, 0])
  return out
}

function Cherries({
  shape,
  radius,
  y,
  part,
  centerFree,
  aroundPhoto = false,
}: {
  shape: CakeShape
  radius: number
  y: number
  part: Part
  /** false când figurina sau poza stă în centru */
  centerFree: boolean
  /** Poza comestibilă ocupă mijlocul: cireșele merg pe margine */
  aroundPhoto?: boolean
}) {
  const cherryMaterial = useDisposable(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#B0101F',
        roughness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      }),
    [],
  )
  const stemMaterial = useDisposable(() => new THREE.MeshStandardMaterial({ color: '#5B6B2E', roughness: 0.7 }), [])

  const cherryR = Math.min(0.1, Math.max(0.06, (0.1 * radius) / 0.9))
  const positions = useMemo(() => {
    const cut = CUT_WEDGES[shape]
    return cherryLayout(shape, radius, centerFree, aroundPhoto)
      .map(([x, z], i) => ({ x, z, i }))
      .filter((c) => inPart(part, c.x, c.z, cut))
  }, [shape, radius, part, centerFree, aroundPhoto])

  const stemGeo = useDisposable(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.85, 0),
      new THREE.Vector3(0.18, 1.7, 0.05),
      new THREE.Vector3(0.55, 2.4, 0.02),
    ])
    return new THREE.TubeGeometry(curve, 14, 0.08, 6, false)
  }, [])

  return (
    <>
      {positions.map((c) => (
        <group key={c.i} position={[c.x, y + cherryR * 0.9, c.z]} rotation={[0, (c.i * 2.4) % (Math.PI * 2), 0]}>
          <mesh
            geometry={CHERRY_GEO}
            material={cherryMaterial}
            scale={[cherryR, cherryR * 0.92, cherryR]}
            castShadow
          />
          <mesh geometry={stemGeo} material={stemMaterial} scale={[cherryR, cherryR, cherryR]} castShadow />
        </group>
      ))}
    </>
  )
}

function ChocolateShards({
  shape,
  radius,
  y,
  seed,
  part,
  centerFree,
  aroundPhoto = false,
}: {
  shape: CakeShape
  radius: number
  y: number
  seed: number
  part: Part
  /** false când figurina stă în centru: bucățile se mută mai spre margine */
  centerFree: boolean
  /** Poza comestibilă ocupă mijlocul: bucățile stau lângă margine */
  aroundPhoto?: boolean
}) {
  const darkMaterial = useDisposable(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#34190E',
        roughness: 0.35,
        clearcoat: 0.6,
        clearcoatRoughness: 0.2,
        envMapIntensity: 0.4,
      }),
    [],
  )
  const milkMaterial = useDisposable(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#8A5632',
        roughness: 0.4,
        clearcoat: 0.5,
        clearcoatRoughness: 0.25,
        envMapIntensity: 0.4,
      }),
    [],
  )

  const shards = useMemo(() => {
    const cut = CUT_WEDGES[shape]
    const rand = mulberry32(seed)
    const scale = Math.min(1, Math.max(0.55, radius / 0.9))
    const items: { x: number; z: number; angle: number; w: number; h: number; tilt: number; spin: number; milk: boolean }[] = []
    const ringCount = radius >= 0.8 ? 5 : 4
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2
      const rho = radius * (aroundPhoto ? 0.74 : centerFree ? 0.2 : 0.42)
      items.push({
        x: Math.cos(a) * rho,
        z: Math.sin(a) * rho,
        angle: a,
        w: (0.18 + rand() * 0.06) * scale,
        h: (0.34 + rand() * 0.18) * scale,
        tilt: 0.3 + rand() * 0.25,
        spin: (rand() - 0.5) * 0.5,
        milk: i % 2 === 1,
      })
    }
    if (centerFree) items.push({ x: 0, z: 0, angle: 0.4, w: 0.2 * scale, h: 0.62 * scale, tilt: 0.08, spin: 0.2, milk: false })
    return items.filter((it) => inPart(part, it.x, it.z, cut))
  }, [shape, radius, seed, part, centerFree, aroundPhoto])

  return (
    <>
      {shards.map((s, i) => (
        <group key={i} position={[s.x, y - 0.015, s.z]} rotation={[0, -s.angle, 0]}>
          <group rotation={[s.spin, 0, -s.tilt]}>
            <mesh position={[0, s.h / 2, 0]} material={s.milk ? milkMaterial : darkMaterial} castShadow receiveShadow>
              <boxGeometry args={[0.035, s.h, s.w]} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// Decorurile din galeria Odette: fructe proaspete, macarons, pișcoturi cu fundă,
// figurină personalizată
// ---------------------------------------------------------------------------

const degToRad = (d: number) => (d * Math.PI) / 180

/** Unghiul unui punct față de fața tortului (+Z, spre cameră), în sensul acelor de ceas văzut de sus. */
function frontAngle(x: number, z: number): number {
  return Math.atan2(x, z)
}

/** Punctul de pe contur cel mai apropiat de direcția dată (unghi față de +Z). */
function pointAtAngle(pts: OutlinePoint[], angle: number): OutlinePoint {
  let best = pts[0]
  let bestDiff = Infinity
  for (const p of pts) {
    const d = Math.abs(wrapPi(frontAngle(p.x, p.z) - angle))
    if (d < bestDiff) {
      bestDiff = d
      best = p
    }
  }
  return best
}

const STRAWBERRY_GEO = (() => {
  // Profil de căpșună: vârful jos (y = 0), umerii sus, unde stă codița
  const pts: [number, number][] = [
    [0, 0],
    [0.22, 0.08],
    [0.48, 0.3],
    [0.62, 0.55],
    [0.6, 0.78],
    [0.42, 0.95],
    [0, 1],
  ]
  return new THREE.LatheGeometry(
    pts.map(([x, y]) => new THREE.Vector2(x, y)),
    20,
  )
})()
const CALYX_GEO = new THREE.ConeGeometry(0.55, 0.12, 5, 1)
const RASPBERRY_GEO = new THREE.IcosahedronGeometry(1, 1)
const BLUEBERRY_GEO = new THREE.SphereGeometry(1, 18, 14)

/** Fructe proaspete în semilună, pe spatele tortului (fața rămâne liberă pentru felie și scris). */
function FreshFruit({ shape, radius, y, part }: { shape: CakeShape; radius: number; y: number; part: Part }) {
  const strawberry = useDisposable(
    () => new THREE.MeshPhysicalMaterial({ color: '#D3202E', roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
    [],
  )
  const calyx = useDisposable(() => new THREE.MeshStandardMaterial({ color: '#4E7A2A', roughness: 0.7 }), [])
  const raspberry = useDisposable(
    () => new THREE.MeshStandardMaterial({ color: '#C2185B', roughness: 0.55, flatShading: true }),
    [],
  )
  const blueberry = useDisposable(
    () => new THREE.MeshPhysicalMaterial({ color: '#2E3A6B', roughness: 0.45, sheen: 0.6, sheenColor: '#9DA8D6' }),
    [],
  )

  const s = Math.min(1.1, Math.max(0.65, radius / 0.9))
  const fruits = useMemo(() => {
    const cut = CUT_WEDGES[shape]
    const rand = mulberry32(777)
    const outer = outlinePoints(shape, radius * 0.72, 180)
    const inner = outlinePoints(shape, radius * 0.5, 180)
    const out: { kind: 'strawberry' | 'raspberry' | 'blueberry'; x: number; z: number; spin: number; k: number }[] = []
    // Rândul exterior: căpșuni și zmeură alternativ, pe un arc de ~150° în spate
    const n = 7
    for (let i = 0; i < n; i++) {
      const a = Math.PI + (i / (n - 1) - 0.5) * degToRad(150)
      const p = pointAtAngle(outer, a)
      out.push({ kind: i % 2 === 0 ? 'strawberry' : 'raspberry', x: p.x, z: p.z, spin: rand() * TAU, k: 0.9 + rand() * 0.2 })
    }
    // Rândul interior, mai scurt: afine
    for (let i = 0; i < 6; i++) {
      const a = Math.PI + (i / 5 - 0.5) * degToRad(100)
      const p = pointAtAngle(inner, a)
      out.push({ kind: 'blueberry', x: p.x, z: p.z, spin: 0, k: 0.85 + rand() * 0.3 })
    }
    return out.filter((f) => inPart(part, f.x, f.z, cut))
  }, [shape, radius, part])

  return (
    <>
      {fruits.map((f, i) => {
        if (f.kind === 'strawberry') {
          const h = 0.17 * s * f.k
          // Culcată pe o parte, cu vârful spre exterior și codița vizibilă
          return (
            <group key={i} position={[f.x, y + h * 0.45, f.z]} rotation={[0, frontAngle(f.x, f.z), 0]}>
              <group rotation={[-1.25, 0, 0]}>
                <mesh geometry={STRAWBERRY_GEO} material={strawberry} scale={[h * 0.75, h, h * 0.75]} position={[0, -h / 2, 0]} castShadow />
                <mesh geometry={CALYX_GEO} material={calyx} scale={[h * 0.75, h, h * 0.75]} position={[0, h / 2 + 0.004, 0]} rotation={[Math.PI, f.spin, 0]} />
              </group>
            </group>
          )
        }
        if (f.kind === 'raspberry') {
          const r = 0.055 * s * f.k
          return (
            <mesh
              key={i}
              geometry={RASPBERRY_GEO}
              material={raspberry}
              position={[f.x, y + r * 1.1, f.z]}
              rotation={[0, f.spin, 0]}
              scale={[r, r * 1.2, r]}
              castShadow
            />
          )
        }
        const r = 0.034 * s * f.k
        return (
          <mesh key={i} geometry={BLUEBERRY_GEO} material={blueberry} position={[f.x, y + r * 0.9, f.z]} scale={[r, r * 0.9, r]} castShadow />
        )
      })}
    </>
  )
}

const MACARON_SHELL_GEO = new THREE.SphereGeometry(1, 28, 16)
const MACARON_FILL_GEO = new THREE.CylinderGeometry(1, 1, 1, 28, 1)
const MACARON_COLORS = ['#F4A7B9', '#B8D69A', '#C9B6E4', '#F3E3C3', '#E0607E', '#7B4A2E']

/** 6 macarons în picioare pe marginea tortului (cu fructe: doar pe fața tortului). */
function Macarons({
  shape,
  radius,
  y,
  part,
  frontOnly,
}: {
  shape: CakeShape
  radius: number
  y: number
  part: Part
  frontOnly: boolean
}) {
  // Un material pe culoare (useDisposable ține un singur obiect, deci lista se eliberează aici)
  const shells = useMemo(() => MACARON_COLORS.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.62 })), [])
  useEffect(() => () => shells.forEach((m) => m.dispose()), [shells])
  const filling = useDisposable(() => new THREE.MeshStandardMaterial({ color: '#FFF6E8', roughness: 0.5 }), [])

  const s = Math.min(1.1, Math.max(0.6, radius / 0.9))
  const items = useMemo(() => {
    const cut = CUT_WEDGES[shape]
    const pts = outlinePoints(shape, radius * 0.72, 180)
    const out: { x: number; z: number; yaw: number; color: number }[] = []
    for (let i = 0; i < 6; i++) {
      const a = frontOnly ? (i / 5 - 0.5) * degToRad(170) : (i / 6) * TAU + degToRad(30)
      const p = pointAtAngle(pts, a)
      out.push({ x: p.x, z: p.z, yaw: frontAngle(p.x, p.z), color: i })
    }
    return out.filter((m) => inPart(part, m.x, m.z, cut))
  }, [shape, radius, part, frontOnly])

  const R = 0.085 * s
  const lean = 0.35
  return (
    <>
      {items.map((m, i) => (
        <group key={i} position={[m.x, y + R * 0.95, m.z]} rotation={[0, m.yaw, 0]}>
          {/* Axa macaronului spre exterior, ușor înclinat spre centru */}
          <group rotation={[Math.PI / 2 - lean, 0, 0]}>
            <mesh geometry={MACARON_SHELL_GEO} material={shells[m.color]} scale={[R, R * 0.38, R]} position={[0, R * 0.36, 0]} castShadow />
            <mesh geometry={MACARON_FILL_GEO} material={filling} scale={[R * 0.9, R * 0.3, R * 0.9]} />
            <mesh geometry={MACARON_SHELL_GEO} material={shells[m.color]} scale={[R, R * 0.38, R]} position={[0, -R * 0.36, 0]} castShadow />
          </group>
        </group>
      ))}
    </>
  )
}

const BOW_LOOP_GEO = new THREE.TorusGeometry(1, 0.32, 10, 24)
const RIBBON_COLOR = '#C9737F'
/** Pișcoturile stau la distanța asta de peretele tortului și îl depășesc în înălțime cu LADYFINGER_RISE */
const LADYFINGER_GAP = 0.04
const LADYFINGER_RISE = 0.12

/** Pișcoturi în picioare de jur împrejur, legate cu o panglică de satin și o fundă. */
function Ladyfingers({ shape, radius, height, part }: { shape: CakeShape; radius: number; height: number; part: Part }) {
  const biscuit = useDisposable(() => new THREE.MeshStandardMaterial({ color: '#D29550', roughness: 0.9 }), [])
  const satin = useDisposable(
    () => new THREE.MeshPhysicalMaterial({ color: RIBBON_COLOR, roughness: 0.32, sheen: 1, sheenColor: '#FFD6DC' }),
    [],
  )

  const total = height + LADYFINGER_RISE
  const half = 0.055
  // Un pișcot: capsulă cu înălțimea totală a nivelului + LADYFINGER_RISE, turtită spre tort
  const geometry = useDisposable(() => new THREE.CapsuleGeometry(half, total - 2 * half, 6, 12), [total])
  const matrices = useMemo(() => {
    const cut = CUT_WEDGES[shape]
    const rand = mulberry32(31)
    const count = Math.max(16, Math.round(outlineLength(shape, radius + LADYFINGER_GAP) / 0.104))
    const out: THREE.Matrix4[] = []
    for (const p of outlinePoints(shape, radius, count)) {
      const k = 1 - rand() * 0.04
      if (!inPart(part, p.x, p.z, cut)) continue
      out.push(compose(p.x + p.nx * LADYFINGER_GAP, (total * k) / 2, p.z + p.nz * LADYFINGER_GAP, Math.atan2(p.nx, p.nz), 1, k, 0.45))
    }
    return out
  }, [shape, radius, total, part])

  const ribbonY = height * 0.36
  const ribbonH = 0.12
  const ribbonGeo = useDisposable(
    () => createSlabGeometry(shape, radius + LADYFINGER_GAP + 0.045, ribbonH, 0.004, part, radius + LADYFINGER_GAP + 0.03),
    [shape, radius, part],
  )

  // Funda: în dreapta feței, în afara feliei decupate
  const bow = useMemo(() => {
    const pts = outlinePoints(shape, radius, 180)
    const p = pointAtAngle(pts, degToRad(48))
    const d = LADYFINGER_GAP + 0.07
    return { x: p.x + p.nx * d, z: p.z + p.nz * d, yaw: Math.atan2(p.nx, p.nz) }
  }, [shape, radius])
  const showBow = inPart(part, bow.x, bow.z, CUT_WEDGES[shape])

  return (
    <>
      <Instanced geometry={geometry} material={biscuit} matrices={matrices} />
      <mesh geometry={ribbonGeo} material={satin} position={[0, ribbonY, 0]} castShadow />
      {showBow && (
        <group position={[bow.x, ribbonY + ribbonH / 2, bow.z]} rotation={[0, bow.yaw, 0]} scale={1.7}>
          <mesh material={satin} scale={[0.045, 0.04, 0.03]} castShadow>
            <sphereGeometry args={[1, 16, 12]} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh
                geometry={BOW_LOOP_GEO}
                material={satin}
                position={[side * 0.085, 0.01, 0]}
                rotation={[0, 0, side * 0.25]}
                scale={[0.075, 0.05, 0.06]}
                castShadow
              />
              <mesh material={satin} position={[side * 0.04, -0.08, 0.005]} rotation={[0, 0, side * 0.35]} castShadow>
                <boxGeometry args={[0.045, 0.14, 0.008]} />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </>
  )
}

/** Figurina personalizată: în configurator un ursuleț pictat, ca exemplu (modelul real e după poza clientului). */
// ---------------------------------------------------------------------------
// Poza comestibilă: foaie de zahăr în mijlocul tortului, cu forma tortului
// ---------------------------------------------------------------------------

/** Cât din raza tortului ocupă poza */
const PHOTO_SCALE: Record<CakeShape, number> = { round: 0.54, rectangle: 0.6, heart: 0.56 }

/** Încarcă poza clientului ca textură; o eliberează la schimbare. */
function usePhotoTexture(url: string | null): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    setTexture(null)
    if (!url) return
    let alive = true
    let loaded: THREE.Texture | null = null
    new THREE.TextureLoader().load(url, (t) => {
      if (!alive) {
        t.dispose()
        return
      }
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      loaded = t
      setTexture(t)
    })
    return () => {
      alive = false
      loaded?.dispose()
    }
  }, [url])
  return url ? texture : null
}

function EdiblePhoto({
  shape,
  radius,
  y,
  part,
  texture,
}: {
  shape: CakeShape
  radius: number
  y: number
  part: Part
  texture: THREE.Texture | null
}) {
  const image = texture?.image as { width: number; height: number } | undefined
  const aspect = image && image.height > 0 ? image.width / image.height : 1
  const geometry = useDisposable(() => {
    const R = radius * PHOTO_SCALE[shape]
    const g = new THREE.ShapeGeometry(wedgeShape(shape, R, CUT_WEDGES[shape], part), 48)
    // Coordonatele pozei se raportează la forma întreagă, ca felia și corpul să se potrivească
    const full = makeOutlineShape(shape, R).getPoints(96)
    const minX = Math.min(...full.map((p) => p.x))
    const maxX = Math.max(...full.map((p) => p.x))
    const minY = Math.min(...full.map((p) => p.y))
    const maxY = Math.max(...full.map((p) => p.y))
    const w = maxX - minX
    const h = maxY - minY
    // „Cover”: poza umple forma; ce prisosește se taie egal din ambele părți
    const boxAspect = w / h
    const su = aspect > boxAspect ? boxAspect / aspect : 1
    const sv = aspect > boxAspect ? 1 : aspect / boxAspect
    const pos = g.attributes.position as THREE.BufferAttribute
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = 0.5 + ((pos.getX(i) - (minX + maxX) / 2) / w) * su
      uv[i * 2 + 1] = 0.5 + ((pos.getY(i) - (minY + maxY) / 2) / h) * sv
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.rotateX(-Math.PI / 2)
    return g
  }, [shape, radius, part, aspect])
  // Fără lumină: lumina puternică a scenei ar decolora poza. O tentă caldă, ca foaia de zahăr.
  const material = useDisposable(
    () =>
      new THREE.MeshBasicMaterial({
        ...(texture ? { map: texture, color: '#EAE4DA' } : { color: '#F4EFE6' }),
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    [texture],
  )
  return <mesh geometry={geometry} material={material} position={[0, y + 0.004, 0]} receiveShadow />
}

function Figurine({ shape, radius, y, part }: { shape: CakeShape; radius: number; y: number; part: Part }) {
  const fur = useDisposable(() => new THREE.MeshStandardMaterial({ color: '#B9824F', roughness: 0.6 }), [])
  const light = useDisposable(() => new THREE.MeshStandardMaterial({ color: '#EBCFAE', roughness: 0.6 }), [])
  const dark = useDisposable(() => new THREE.MeshPhysicalMaterial({ color: '#2B1B12', roughness: 0.25, clearcoat: 0.8 }), [])

  const s = Math.min(1.15, Math.max(0.7, radius / 0.9))
  const z = -0.1 * radius
  if (!inPart(part, 0, z, CUT_WEDGES[shape])) return null

  const ball = (key: string, material: THREE.Material, p: [number, number, number], sc: [number, number, number]) => (
    <mesh key={key} material={material} position={p} scale={sc} castShadow>
      <sphereGeometry args={[1, 24, 18]} />
    </mesh>
  )

  return (
    <group position={[0, y, z]} scale={[s, s, s]} rotation={[0, -0.2, 0]}>
      {ball('body', fur, [0, 0.13, 0], [0.12, 0.13, 0.11])}
      {ball('belly', light, [0, 0.12, 0.075], [0.075, 0.085, 0.045])}
      {ball('head', fur, [0, 0.32, 0.01], [0.1, 0.095, 0.095])}
      {ball('earL', fur, [-0.075, 0.4, 0], [0.038, 0.038, 0.025])}
      {ball('earR', fur, [0.075, 0.4, 0], [0.038, 0.038, 0.025])}
      {ball('snout', light, [0, 0.3, 0.09], [0.045, 0.035, 0.035])}
      {ball('nose', dark, [0, 0.315, 0.123], [0.016, 0.012, 0.012])}
      {ball('eyeL', dark, [-0.038, 0.345, 0.088], [0.012, 0.014, 0.01])}
      {ball('eyeR', dark, [0.038, 0.345, 0.088], [0.012, 0.014, 0.01])}
      {ball('armL', fur, [-0.115, 0.17, 0.035], [0.035, 0.065, 0.035])}
      {ball('armR', fur, [0.115, 0.17, 0.035], [0.035, 0.065, 0.035])}
      {ball('footL', fur, [-0.07, 0.035, 0.07], [0.045, 0.035, 0.055])}
      {ball('footR', fur, [0.07, 0.035, 0.07], [0.045, 0.035, 0.055])}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Un nivel de tort (jumătatea „body” sau „slice”)
// ---------------------------------------------------------------------------

interface TierProps {
  dims: TierDims
  shape: CakeShape
  flavor: FlavorColors
  style: FrostingStyle
  frostingHex: string
  hasDrip: boolean
  dripColor: string
  isTop: boolean
  /** Raza nivelului superior (0 dacă nu există) */
  upperRadius: number
  toppings: CakeConfig['toppings']
  part: Part
  /** Poza comestibilă (null = aleasă, dar încă fără fișier: o foaie albă) */
  photo: THREE.Texture | null
}

function Tier({
  dims,
  shape,
  flavor,
  style,
  frostingHex,
  hasDrip,
  dripColor,
  isTop,
  upperRadius,
  toppings,
  part,
  photo,
}: TierProps) {
  const { radius: r, height: H, y, index } = dims
  const frosted = style !== 'naked'
  const topY = H
  const surfaceY = topY + (hasDrip ? DRIP_CAP : 0)

  // Straturi interioare: 3 blaturi + 2 straturi de cremă (alternate)
  const layers = useMemo(() => {
    const total = frosted ? H - CAP * 0.5 : H
    const spongeH = 0.24 * total
    const creamH = 0.14 * total
    const out: { kind: 'sponge' | 'cream'; y: number; h: number }[] = []
    let cursor = 0
    for (let i = 0; i < 5; i++) {
      const kind = i % 2 === 0 ? 'sponge' : 'cream'
      const h = kind === 'sponge' ? spongeH : creamH
      out.push({ kind, y: cursor, h })
      cursor += h
    }
    return out
  }, [H, frosted])

  const seed = 1000 + index * 97
  const ladyfingers = toppings.includes('ladyfingers')
  const centerFree = !toppings.some((t) => CENTER_TOPPINGS.includes(t))
  const withPhoto = toppings.includes('photo')
  const coreRadius = frosted ? r - SKIN : r

  return (
    <group position={[0, y, 0]}>
      {layers.map((l, i) => (
        <Slab
          key={i}
          shape={shape}
          radius={!frosted && l.kind === 'cream' ? coreRadius + 0.018 : coreRadius}
          height={l.h}
          y={l.y}
          wobble={frosted ? null : { amp: l.kind === 'cream' ? 0.022 : 0.01, y0: y + l.y, seed: index * 7 + i }}
          wave={{ below: i === 0 ? null : i, above: i === layers.length - 1 ? null : i + 1, seed: index * 13 + 5, amp: 0.02 }}
          color={l.kind === 'sponge' ? flavor.sponge : i === 3 && flavor.filling2 ? flavor.filling2 : flavor.filling}
          variant={l.kind === 'sponge' ? 'sponge' : 'filling'}
          flavor={l.kind === 'cream' ? flavor : undefined}
          part={part}
        />
      ))}

      {!frosted && (
        <>
          {/* Naked: cremă răzuită pe pereți și un strat subțire deasupra */}
          <ScrapedCream shape={shape} radius={coreRadius} height={H} part={part} />
          <Slab
            shape={shape}
            radius={coreRadius + 0.006}
            height={0.045}
            y={H - 0.035}
            color={NAKED_CREAM}
            variant="butter"
            bevel={0.018}
            part={part}
            wobble={{ amp: 0.012, y0: y + H, seed: index * 7 + 11 }}
          />
        </>
      )}

      {frosted && (
        <>
          {/* Coajă de cremă în formă de „C” + capac: fețele tăiate rămân solide */}
          <Slab
            shape={shape}
            radius={r}
            height={H - CAP * 0.5}
            color={frostingHex}
            variant="butter"
            part={part}
            innerRadius={coreRadius}
          />
          <Slab
            shape={shape}
            radius={r - 0.003}
            height={CAP}
            y={H - CAP}
            color={frostingHex}
            variant="butter"
            bevel={CAP_BEVEL}
            part={part}
          />
        </>
      )}

      {style === 'textured' && (
        <>
          <PearlBorder shape={shape} radius={r} y={surfaceY + 0.018} color={frostingHex} part={part} inset={0.045} />
          {!ladyfingers && <PearlBorder shape={shape} radius={r} y={0.05} color={frostingHex} part={part} inset={0} />}
        </>
      )}

      {hasDrip && (
        <ChocolateDrip
          shape={shape}
          radius={r}
          height={H}
          topY={topY}
          seed={seed}
          part={part}
          color={dripColor}
          sides={!ladyfingers}
        />
      )}

      {ladyfingers && <Ladyfingers shape={shape} radius={r} height={surfaceY} part={part} />}

      {toppings.includes('sprinkles') && (
        <Sprinkles
          shape={shape}
          radius={r}
          innerExclusion={isTop ? 0 : upperRadius + 0.1}
          inset={style === 'textured' ? 0.26 : 0.12}
          y={surfaceY}
          seed={seed + 7}
          part={part}
        />
      )}

      {isTop && toppings.includes('cherries') && (
        <Cherries shape={shape} radius={r} y={surfaceY} part={part} centerFree={centerFree} aroundPhoto={withPhoto} />
      )}
      {isTop && toppings.includes('chocolateShards') && (
        <ChocolateShards
          shape={shape}
          radius={r}
          y={surfaceY}
          seed={seed + 13}
          part={part}
          centerFree={centerFree}
          aroundPhoto={withPhoto}
        />
      )}
      {isTop && toppings.includes('freshFruit') && <FreshFruit shape={shape} radius={r} y={surfaceY} part={part} />}
      {isTop && toppings.includes('macarons') && (
        <Macarons shape={shape} radius={r} y={surfaceY} part={part} frontOnly={toppings.includes('freshFruit')} />
      )}
      {isTop && toppings.includes('figurine') && <Figurine shape={shape} radius={r} y={surfaceY} part={part} />}
      {isTop && withPhoto && <EdiblePhoto shape={shape} radius={r} y={surfaceY} part={part} texture={photo} />}
    </group>
  )
}

interface TierStackProps {
  tiers: TierDims[]
  shape: CakeShape
  flavor: FlavorColors
  style: FrostingStyle
  frostingHex: string
  hasDrip: boolean
  dripColor: string
  toppings: CakeConfig['toppings']
  part: Part
  photo: THREE.Texture | null
}

function TierStack({ tiers, shape, flavor, style, frostingHex, hasDrip, dripColor, toppings, part, photo }: TierStackProps) {
  return (
    <>
      {tiers.map((t, i) => (
        <Tier
          key={t.index}
          dims={t}
          shape={shape}
          flavor={flavor}
          style={style}
          frostingHex={frostingHex}
          hasDrip={hasDrip}
          dripColor={dripColor}
          isTop={i === tiers.length - 1}
          upperRadius={tiers[i + 1]?.radius ?? 0}
          toppings={toppings}
          part={part}
          photo={photo}
        />
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// Firimituri împrăștiate pe farfurie, în amprenta feliei lipsă
// ---------------------------------------------------------------------------

function Crumbs({ shape, baseRadius, spongeHex }: { shape: CakeShape; baseRadius: number; spongeHex: string }) {
  const material = useDisposable(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }), [])

  const { matrices, colors } = useMemo(() => {
    const cut = CUT_WEDGES[shape]
    const poly = densePoints(shape, baseRadius, 200)
    const rand = mulberry32(4242)
    const base = new THREE.Color(spongeHex)
    const m: THREE.Matrix4[] = []
    const c: THREE.Color[] = []
    for (let i = 0; i < CRUMB_COUNT; i++) {
      const ang = cut.center + (rand() - 0.5) * cut.width * 0.96
      const hit = rayHit(poly, ang)
      const edge = Math.hypot(hit.x, hit.y)
      const rho = edge * (0.14 + rand() * 0.9)
      const x = Math.cos(ang) * rho
      const z = -Math.sin(ang) * rho
      // Micro-scale între 0.008 și 0.022, cu mulți fragmenți mici și câțiva mai mari
      const s = 0.008 + Math.pow(rand(), 1.7) * 0.014
      m.push(
        composeEuler(
          x,
          s * 0.5,
          z,
          rand() * Math.PI,
          rand() * TAU,
          rand() * Math.PI,
          s * (0.9 + rand() * 0.5),
          s * 0.6,
          s * (0.9 + rand() * 0.5),
        ),
      )
      c.push(base.clone().offsetHSL(0, 0, (rand() - 0.5) * 0.12))
    }
    return { matrices: m, colors: c }
  }, [shape, baseRadius, spongeHex])

  return <Instanced geometry={CRUMB_GEO} material={material} matrices={matrices} colors={colors} />
}

// ---------------------------------------------------------------------------
// Animație: felia iese radial, se ridică, se înclină și se estompează
// ---------------------------------------------------------------------------

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/** Setează opacitatea tuturor materialelor dintr-un grup (materialele sunt proprii fiecărei jumătăți). */
function setGroupOpacity(group: THREE.Object3D, opacity: number) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of mats) {
      if (!mat.transparent) {
        mat.transparent = true
        mat.needsUpdate = true
      }
      mat.opacity = opacity
    }
  })
}

// ---------------------------------------------------------------------------
// Modelul complet
// ---------------------------------------------------------------------------

interface CakeModelProps {
  config: CakeConfig
  /** Se incrementează pentru a reda din nou animația feliei */
  replayNonce?: number
  /** Poza comestibilă aleasă de client (object URL, rămâne în browser) */
  photoUrl?: string | null
}

export default function CakeModel({ config, replayNonce = 0, photoUrl = null }: CakeModelProps) {
  const photo = usePhotoTexture(photoUrl)
  const metrics = useMemo(
    () => getCakeMetrics(config),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config.shape, config.size, config.tiers, config.toppings],
  )
  const flavor = flavorColors(config.flavor)
  const frostingHex = (FROSTING_COLOR_OPTIONS.find((c) => c.id === config.frostingColor) ?? FROSTING_COLOR_OPTIONS[0]).hex
  const drip = dripTopping(config.toppings)
  const hasDrip = drip !== null
  const dripColor = drip === 'caramelDrip' ? DRIP_COLORS.caramelDrip : DRIP_COLORS.drip
  const cut = CUT_WEDGES[config.shape]

  const sliceRef = useRef<THREE.Group>(null)
  const crumbsRef = useRef<THREE.Group>(null)

  // Direcția bisectoarei penei în planul XZ și axa de înclinare (perpendiculară, orizontală)
  const { dir, tiltAxis } = useMemo(() => {
    const d = new THREE.Vector3(Math.cos(cut.center), 0, -Math.sin(cut.center))
    return { dir: d, tiltAxis: new THREE.Vector3(d.z, 0, -d.x) }
  }, [cut.center])

  // 0 = felia e la locul ei (tort întreg), 1 = felia a ieșit complet și s-a estompat
  const progress = useRef(0)
  const target = useRef(0)
  const lastApplied = useRef(-1)
  const introPlayed = useRef(false)
  const cutawayRef = useRef(config.showCutaway)
  cutawayRef.current = config.showCutaway

  // Pornește / inversează animația la schimbarea „Secțiune interior”.
  // La încărcarea paginii, extragerea începe după o pauză de 350 ms.
  useEffect(() => {
    if (!config.showCutaway) {
      target.current = 0
      return
    }
    const delay = introPlayed.current ? 0 : SLICE_INTRO_DELAY_MS
    const timer = window.setTimeout(() => {
      introPlayed.current = true
      target.current = 1
    }, delay)
    return () => window.clearTimeout(timer)
  }, [config.showCutaway])

  // Redă din nou extragerea feliei (butonul de reluare)
  const firstReplay = useRef(replayNonce)
  useEffect(() => {
    if (replayNonce === firstReplay.current) return
    progress.current = 0
    target.current = 0
    lastApplied.current = -1
    const timer = window.setTimeout(() => {
      if (cutawayRef.current) target.current = 1
    }, 260)
    return () => window.clearTimeout(timer)
  }, [replayNonce])

  // Materialele se recreează la schimbarea configurației: la următorul cadru se reaplică starea curentă
  useLayoutEffect(() => {
    lastApplied.current = -1
  })

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (progress.current !== target.current) {
      const step = dt / SLICE_DURATION_S
      progress.current =
        target.current > progress.current
          ? Math.min(target.current, progress.current + step)
          : Math.max(target.current, progress.current - step)
    }
    const p = progress.current
    if (p === lastApplied.current) return
    lastApplied.current = p

    const slice = sliceRef.current
    if (slice) {
      const e = easeInOutCubic(p)
      slice.position.set(dir.x * SLICE_SLIDE_DISTANCE * e, SLICE_LIFT * e, dir.z * SLICE_SLIDE_DISTANCE * e)
      slice.quaternion.setFromAxisAngle(tiltAxis, SLICE_TILT * e)
      // Estompare spre finalul deplasării, ca secțiunea interioară să fie complet vizibilă
      const opacity = 1 - THREE.MathUtils.smoothstep(p, 0.62, 0.97)
      slice.visible = opacity > 0.01
      if (slice.visible) setGroupOpacity(slice, opacity)
    }

    const crumbs = crumbsRef.current
    if (crumbs) {
      const o = THREE.MathUtils.smoothstep(p, 0.25, 0.85)
      crumbs.visible = o > 0.01
      if (crumbs.visible) setGroupOpacity(crumbs, o)
    }
  })

  return (
    <group>
      <CakeStand plateRadius={metrics.plateRadius} />
      <group position={[0, STAND_TOP, 0]}>
        {/* Corpul tortului: aceeași structură, dar fără pana frontală */}
        <TierStack
          tiers={metrics.tiers}
          shape={config.shape}
          flavor={flavor}
          style={config.frostingStyle}
          frostingHex={frostingHex}
          hasDrip={hasDrip}
          dripColor={dripColor}
          toppings={config.toppings}
          part="body"
          photo={photo}
        />

        {/* Felia complementară (strat, cremă, margele, drip și toppinguri identice) */}
        <group ref={sliceRef}>
          <TierStack
            tiers={metrics.tiers}
            shape={config.shape}
            flavor={flavor}
            style={config.frostingStyle}
            frostingHex={frostingHex}
            hasDrip={hasDrip}
            dripColor={dripColor}
            toppings={config.toppings}
            part="slice"
            photo={photo}
          />
        </group>

        {/* Firimituri pe farfurie, în locul feliei */}
        <group ref={crumbsRef}>
          <Crumbs shape={config.shape} baseRadius={metrics.baseRadius} spongeHex={flavor.sponge} />
        </group>
      </group>
    </group>
  )
}
