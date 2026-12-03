import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { MOBILE } from './mobile.js'
import { LAND } from './land.js'
import { NIGHT } from './night.js'
import { PLACES, ZONES } from './places.js'

// 文明的星火, Sparks of Civilization: the night Earth from the International Space Station. ./iss.ts rides a low orbit, 420 km up,
// looking ahead and aside at the curve of the Earth under its green airglow, and the ground streams toward you: always
// night, the world's cities in grains of light strung along roads and gathered into towns (NASA's Black Marble 2016,
// 3 km for the world and 500 m for Taiwan, read from the Svg under it), hills and mountains in relief, clouds lit by
// the real moon as far as its phase allows, now and then a flash of lightning inside them. Each session's first pass
// comes up over the South China Sea and crosses Taiwan four minutes in, then goes on toward Japan and round the world.
// A typhoon turns in the Philippine Sea off to the right of that pass, its eye open, its rain bands winding out and
// lightning all through them; another storm turns in a sea whose season it is. Both travel west and bend poleward,
// and in a few hours fade, and new ones are born; the number they come from is drawn here once a session and sent to
// the shader with the clouds, and both sides reckon them alike, so a click on one says what it is and where it heads.
// On the dark seas the fishing fleets burn white; toward the poles hang aurora curtains in one of four palettes, new
// each half orbit; a train of Starlink satellites passes now and then, and meteors burn up below, more of them (and a
// toast to say so) on the nights of the great meteor showers.
//
// To play with: buttons over the prompt speed the orbit up (1x, 10x, 30x), hide the clouds, and stop the station
// where it is (clouds, lightning and aurora go on); the ✥ pad beside them turns the view as it is dragged and keeps it
// there when let go, and Look ahead turns it back. A click on the bare backdrop rings the place under it in gold, named
// here (Natural Earth's places, in Chinese and English, with its country, how many live there, the time there and how
// far it is, and the storm, if one is there), or tells the moon's phase, or what the green band is; a double click on
// the ground turns the view onto it and holds it there, one on the sky looks ahead again; a drag on the backdrop
// itself is a stick for a quick peek aside, easing back when let go.

const SCENE = 'sparks-of-civilization'

const { theme, problems } = makeColors({
  label: '文明的星火',
  id: SCENE,
  only: 'dark',
  roles: { accent: '#f0b45a', danger: '#e2585d', success: '#6fae86', warning: '#d9a650', pro: '#a993e6' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#080c18',
        'text-primary': '#eceff7',
        'text-secondary': '#c5cadb',
        'text-muted': '#9ba3ba',
      },
    },
  },
})

const look: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: SCENE, glass: { blur: 16, opacity: 0.55 } },
  overrideColorScheme: 'dark',
}

// ---- The sky (keep in step with tools/astro.mjs and hooks/iss.ts) ----
type Vec = [number, number, number]
const R = Math.PI / 180
const sinD = (d: number) => Math.sin(d * R)
const cosD = (d: number) => Math.cos(d * R)
const norm360 = (a: number) => ((a % 360) + 360) % 360

// Main terms of Meeus' series for the moon (Astronomical Algorithms, tables 47.A and 47.B).
const MOON_LON: [number, number, number, number, number][] = [
  [6.288774, 0, 0, 1, 0], [1.274027, 2, 0, -1, 0], [0.658314, 2, 0, 0, 0], [0.213618, 0, 0, 2, 0],
  [-0.185116, 0, 1, 0, 0], [-0.114332, 0, 0, 0, 2], [0.058793, 2, 0, -2, 0], [0.057066, 2, -1, -1, 0],
  [0.053322, 2, 0, 1, 0], [0.045758, 2, -1, 0, 0], [-0.040923, 0, 1, -1, 0], [-0.03472, 1, 0, 0, 0],
  [-0.030383, 0, 1, 1, 0], [0.015327, 2, 0, 0, -2], [-0.012528, 0, 0, 1, 2], [0.01098, 0, 0, 1, -2],
]
const MOON_LAT: [number, number, number, number, number][] = [
  [5.128122, 0, 0, 0, 1], [0.280602, 0, 0, 1, 1], [0.277693, 0, 0, 1, -1], [0.173237, 2, 0, 0, -1],
  [0.055413, 2, 0, -1, 1], [0.046271, 2, 0, -1, -1], [0.032573, 2, 0, 0, 1], [0.017198, 0, 0, 2, 1],
]

// Ecliptic longitude and latitude (degrees) at day d to a unit vector in Earth-fixed axes (x to 0° longitude on the
// equator, y to 90° east, z to the north pole).
function earthFixed(lambda: number, beta: number, d: number): Vec {
  const e = 23.439 - 0.00000036 * d
  const ra = Math.atan2(sinD(lambda) * cosD(e) - Math.tan(beta * R) * sinD(e), cosD(lambda)) / R
  const dec = Math.asin(sinD(beta) * cosD(e) + cosD(beta) * sinD(e) * sinD(lambda)) / R
  const lon = ra - (280.46061837 + 360.98564736629 * d)

  return [cosD(dec) * cosD(lon), cosD(dec) * sinD(lon), sinD(dec)]
}

export function sunAndMoon(ms: number): { sun: Vec; moon: Vec } {
  const d = ms / 86_400_000 + 2440587.5 - 2451545.0
  const g = 357.529 + 0.98560028 * d
  const q = 280.459 + 0.98564736 * d
  const sun = earthFixed(norm360(q + 1.915 * sinD(g) + 0.02 * sinD(2 * g)), 0, d)
  const D = 297.8501921 + 12.19074912 * d
  const Ms = 357.5291092 + 0.98560028 * d
  const M = 134.9633964 + 13.06499295 * d
  const F = 93.272095 + 13.22935024 * d
  const arg = (t: [number, number, number, number, number]) => t[1] * D + t[2] * Ms + t[3] * M + t[4] * F
  const lambda = 218.3164477 + 13.17639648 * d + MOON_LON.reduce((s, t) => s + t[0] * sinD(arg(t)), 0)
  const beta = MOON_LAT.reduce((s, t) => s + t[0] * sinD(arg(t)), 0)

  return { sun, moon: earthFixed(norm360(lambda), beta, d) }
}

// The orbit: radius in Earth radii (420 km up), inclination, period in seconds, the Earth's turn a second.
const ORBIT = { radius: 1.0659, inc: 51.6 * R, period: 92.7 * 60, spin: (2 * Math.PI) / 86164 }
// The first pass: over Taiwan, going north-east, this many seconds in.
const HOME = { lat: 23.7, lon: 121.0, at: 240 }

// The node and the start that bring the station over a place `at` seconds in, on its way north (keep in step with
// tools/astro.mjs).
export function passOver(lat: number, lon: number, at: number): { node: number; start: number } {
  const u = Math.asin(Math.sin(lat * R) / Math.sin(ORBIT.inc))
  const dl = Math.atan2(Math.cos(ORBIT.inc) * Math.sin(u), Math.cos(u))
  const node = lon * R - dl + ORBIT.spin * at

  return { node: Math.atan2(Math.sin(node), Math.cos(node)), start: (((u / (2 * Math.PI) - at / ORBIT.period) % 1) + 1) % 1 }
}

// ---- The view (keep in step with hooks/iss.ts) ----
// The camera: below level, aside, lean, half the height of the view as a tangent, its width for its height, and how
// far up and down from level it may look (radians, down).
const CAM = { pitch: 0.62, yaw: 0.42, roll: 0.05, fov: 0.5, wide: 1.6, up: -0.35, down: 1.45 }
// How fast the shader takes up a new speed, a second.
const EASE = 1.5
const SPEEDS = [1, 10, 30]
const EARTH_KM = 6371
// Two clicks this close, in time (milliseconds) and in the window (64ths), are one double click.
const TWICE = { ms: 450, near: 2 / 64 }
// Where the fishing fleets work by night: west and east longitude, south and north latitude (keep in step with FLEETS
// in hooks/iss.ts).
const FLEETS: readonly (readonly [number, number, number, number])[] = [
  [118.0, 121.3, 22.3, 26.5], [121.4, 123.2, 24.6, 26.2], [121.5, 127.0, 26.5, 33.0], [119.5, 126.0, 33.0, 38.5],
  [129.0, 139.5, 35.5, 42.0], [145.0, 158.0, 38.0, 45.0], [105.8, 109.0, 16.5, 21.0], [99.5, 105.0, 6.0, 12.5],
  [106.0, 116.0, -7.0, -3.0], [-62.5, -57.5, -47.5, -40.5], [-84.0, -78.0, -20.0, -10.0],
]

// The storms (keep in step with storm() and cyclone() in hooks/iss.ts): a typhoon in the Philippine Sea that the first
// pass sees off to the right, and one more where it is the season: four seas of the north (May to October), four of
// the south (November to April), as longitude and latitude, with what a storm is called there.
const BASINS: readonly (readonly [number, number, string, string])[] = [
  [-60, 20, '颶風', 'hurricane'], [-108, 15, '颶風', 'hurricane'], [88, 16, '氣旋', 'cyclone'], [-72, 26, '颶風', 'hurricane'],
  [70, -14, '氣旋', 'cyclone'], [54, -17, '氣旋', 'cyclone'], [155, -16, '氣旋', 'cyclone'], [117, -15, '氣旋', 'cyclone'],
]
// where it is (degrees), how strong and large now, how much of it is there (0 being born or gone, 1 grown), how far
// through its life (0 to 1), which way it heads (degrees from east, counterclockwise), how much of its last stretch
// lay over land (0 to 1), and what it is called
export type Storm = {
  lat: number
  lon: number
  strong: number
  large: number
  live: number
  age: number
  heading: number
  land: number
  zh: string
  en: string
}
// How long a storm lives, in seconds of the Earth's time (keep in step with LIFE0 and LIFE1 in hooks/iss.ts).
const LIFE = [18000, 15600] as const

// The number drawn for a session's storms: 128 and up in the southern seas' season.
export function stormSeed(ms: number, random: number): number {
  const month = new Date(ms).getUTCMonth()
  const south = month >= 10 || month <= 3 ? 128 : 0

  return south + Math.min(127, Math.floor(random * 128))
}

// The two storms a session's number makes, `T` seconds of the Earth's time into the session (the shader's time and
// what the speed has carried it on): each travels its track, deepens, fades, and the next is born afresh (the same
// reckoning as storm() in hooks/iss.ts, which see).
export function storms(seed: number, T = 0): Storm[] {
  return [stormAt(seed, 0, T), stormAt(seed, 1, T)]
}

function stormAt(seed: number, which: number, T: number): Storm {
  const fr = (x: number) => x - Math.floor(x)
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  const south = seed > 127.5 ? 1 : 0
  const r7 = seed - 128 * south
  const ph = T / (LIFE[which] ?? LIFE[0]) + 0.3
  const g = Math.floor(ph)
  const f = ph - g
  const first = g < 0.5
  const w = which * 0.5
  const j1 = fr(r7 * 0.618034 + g * 0.381966 + w)
  const j2 = fr(r7 * 0.754878 + g * 0.244949 + w)
  const j3 = fr(r7 * 0.56984 + g * 0.162278 + w)
  const j4 = fr(r7 * 0.414214 + g * 0.472136 + w)
  const j5 = fr(r7 * 0.732051 + g * 0.828427 + w)
  const j6 = fr(r7 * 0.236068 + g * 0.645751 + w)
  const j7 = fr(r7 * 0.645751 + g * 0.302776 + w)
  const j8 = fr(r7 * 0.162278 + g * 0.732051 + w)
  const k1 = first ? fr(r7 * 0.618034) : j1
  const k2 = first ? fr(r7 * 0.754878) : j2
  const k3 = first ? fr(r7 * 0.56984) : j3
  const k4 = first ? fr(r7 * 0.414214) : j4
  const [bx, by, bzh, ben] = BASINS[south * 4 + (first ? r7 % 4 : Math.floor(j8 * 4))] ?? [70, -14, '氣旋', 'cyclone']
  const typhoon = which < 0.5
  const lon0 = typhoon ? (first ? (south ? 122.5 : 125.5) + 2.5 * k2 : 128 + 18 * k2) : bx + (k4 - 0.5) * 8
  const lat0 = typhoon ? (first ? (south ? 17 + 3 * k1 : 20 + 4 * k1) : 9 + 9 * k1) : by + (k3 - 0.5) * 5
  const strong = typhoon ? 0.75 + 0.25 * k3 : 0.6 + 0.4 * k1
  const large = typhoon ? 1 + 0.3 * k4 : 0.8 + 0.4 * k2
  const hem = lat0 > 0 ? 1 : -1
  const th0 = (150 + 25 * j5) * R
  const k = (0.7 + 3.3 * j6) * R
  const s = (20 + 12 * j7) * (f - (first ? 0.3 : 0))
  const trackAt = (d: number) => {
    const la = lat0 + (hem * (Math.cos(th0 - k * d) - Math.cos(th0))) / k
    return [lon0 + (Math.sin(th0) - Math.sin(th0 - k * d)) / k / Math.cos((lat0 + la) * R * 0.5), la] as const
  }
  const [lon, lat] = trackAt(s)
  // how much of its last two degrees lay over land (the shader reads the map itself, the mod its LAND)
  let ashore = 0
  for (let m = 0; m < 4; m++) {
    const [x, y] = trackAt(s - 0.75 * m)
    ashore += landAt(x - 0.3, y - 0.3) + landAt(x + 0.3, y - 0.3) + landAt(x - 0.3, y + 0.3) + landAt(x + 0.3, y + 0.3)
  }
  const land = ashore / 16
  const live = smooth(0, 0.15, f) * (1 - smooth(0.7, 1, f))

  return {
    lon,
    lat,
    strong: strong * live * (1 - 0.8 * land),
    large: large * (0.5 + 0.5 * live) * (1 - 0.2 * land),
    live,
    age: f,
    heading: (hem * (th0 - k * s)) / R,
    land,
    zh: typhoon ? '颱風' : bzh,
    en: typhoon ? 'typhoon' : ben,
  }
}

// The land the storms feel, unpacked once: half a degree square, 80 N to 60 S from 180 W, 0 sea to 9 land.
let shore: Uint8Array | undefined
function landAt(lon: number, lat: number): number {
  if (shore === undefined) {
    shore = new Uint8Array(720 * 280)
    let at = 0
    for (let i = 0; i + 2 < LAND.length; i += 3) {
      const n = parseInt(LAND.slice(i + 1, i + 3), 36) + 1
      shore.fill(Number(LAND[i]), at, at + n)
      at += n
    }
  }
  const map = shore
  const fx = (((lon + 180) % 360) + 360) % 360 * 2 - 0.5
  const fy = (80 - lat) * 2 - 0.5
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const cell = (x: number, y: number) => (map[Math.min(279, Math.max(0, y)) * 720 + (((x % 720) + 720) % 720)] ?? 0) / 9
  const tx = fx - x0
  const ty = fy - y0

  return (cell(x0, y0) * (1 - tx) + cell(x0 + 1, y0) * tx) * (1 - ty) + (cell(x0, y0 + 1) * (1 - tx) + cell(x0 + 1, y0 + 1) * tx) * ty
}

// Which way a storm heads, in Chinese and English, from its heading (degrees from east, counterclockwise).
const HEADINGS = [
  ['東', 'east'], ['東北', 'north-east'], ['北', 'north'], ['西北', 'north-west'],
  ['西', 'west'], ['西南', 'south-west'], ['南', 'south'], ['東南', 'south-east'],
] as const
function going(s: Storm): string {
  const [zh, en] = HEADINGS[(((Math.round(s.heading / 45) % 8) + 8) % 8)] ?? HEADINGS[4]
  const stage =
    s.land > 0.3
      ? ['，登陸後減弱', ', weakening over land']
      : s.age < 0.15
        ? ['，正在增強', ', deepening']
        : s.age > 0.7
          ? ['，逐漸減弱', ', weakening']
          : ['', '']

  return `往${zh}移動${stage[0]} · moving ${en}${stage[1]}`
}

// What a storm makes of the ground at Q (unit length): its eye, its dense core, a rain band, or nothing.
export function stormWords(Q: Vec, list: readonly Storm[]): string | undefined {
  for (const s of list) {
    const lon = s.lon * R
    const lat = s.lat * R
    const c: Vec = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]
    // (one being born or gone is too faint to name)
    if (dot(Q, c) <= 0 || s.live < 0.25) {
      continue
    }
    const u = -Q[0] * Math.sin(lon) + Q[1] * Math.cos(lon)
    const v = -Q[0] * Math.sin(lat) * Math.cos(lon) - Q[1] * Math.sin(lat) * Math.sin(lon) + Q[2] * Math.cos(lat)
    const r = Math.hypot(u, v)
    const eye = 0.0032 * (1.25 - 0.35 * s.strong)
    const name = s.zh === '颱風' ? '颱風 Typhoon' : s.zh === '颶風' ? '颶風 Hurricane' : '熱帶氣旋 Tropical cyclone'
    if (r < 2.4 * eye && s.strong > 0.7) {
      return `${s.zh}眼 · the eye of the ${s.en} · 中心風平浪靜，四周的眼牆是最猛烈的雷雨 · calm inside, the fiercest storms in the wall round it · ${going(s)}`
    }
    if (r < 0.022 * s.large * 1.2) {
      return `${name} · 中心的密雲，雲頂高達 15 公里，閃電不斷 · its dense core, the tops 15 km up, lightning all through · ${going(s)}`
    }
    if (r < 0.085 * s.large) {
      return `${name}的螺旋雨帶 · a rain band winding into the ${s.en} · ${going(s)}`
    }
  }

  return undefined
}

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec): Vec => scale(a, 1 / Math.max(Math.hypot(a[0], a[1], a[2]), 1e-9))

// Where the view is turned from the usual one, in degrees aside (to the right) and down: a double click on the
// ground turns it there; one on the sky, or Look ahead, back ahead. It looks down no further than keeps the horizon 4
// degrees inside the top of the view, so there is always sky to double click.
export type Aim = { yaw: number; pitch: number }
export const AHEAD: Aim = { yaw: 0, pitch: 0 }
const PITCH_LO = Math.ceil((CAM.up - CAM.pitch) / R)
const PITCH_HI = Math.floor((Math.acos(1 / ORBIT.radius) + Math.atan(CAM.fov) - CAM.pitch) / R - 4)

// The ranges of the shader's values (keep in step with hooks/iss.ts). The app rounds each value to 10 bits of its
// range (1023 steps) and glides from one to the next, so each value says one thing, and the mod reckons with the
// value as the shader gets it: 0.6 to 0.9 packed the orbit and, in 0.9, the aim with the clouds, and lost them.
export const RANGES = { yaw: [-180, 180], pitch: [-60, 60], rate: [0, 31], cloud: [0, 1023] } as const
export const onGrid = (v: number, [lo, hi]: readonly [number, number]) =>
  lo + (Math.round(((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * 1023) / 1023) * (hi - lo)

// The camera at `tau` seconds into the shader, the speed having carried the station `drift` seconds further, turned
// by `aim` (the stick's peek at rest): where it is, its way ahead, aside and down, where it looks, its right and up.
function camera(start: number, node: number, tau: number, drift: number, aim: Aim) {
  const u = 2 * Math.PI * (start + (tau + drift) / ORBIT.period)
  const om = node - ORBIT.spin * (tau + drift)
  const a: Vec = [Math.cos(om), Math.sin(om), 0]
  const b: Vec = [-Math.sin(om) * Math.cos(ORBIT.inc), Math.cos(om) * Math.cos(ORBIT.inc), Math.sin(ORBIT.inc)]
  const P = add(scale(a, ORBIT.radius * Math.cos(u)), scale(b, ORBIT.radius * Math.sin(u)))
  const V = add(scale(a, -Math.sin(u)), scale(b, Math.cos(u)))
  const n = scale(P, -1 / ORBIT.radius)
  const w = cross(n, V)
  const yaw = CAM.yaw + onGrid(aim.yaw, RANGES.yaw) * R
  const pitch = CAM.pitch + onGrid(aim.pitch, RANGES.pitch) * R
  const h = add(scale(V, Math.cos(yaw)), scale(w, Math.sin(yaw)))
  const f = add(scale(h, Math.cos(pitch)), scale(n, Math.sin(pitch)))
  const up = unit(add(scale(n, -1), scale(f, dot(n, f))))
  const r0 = cross(f, up)
  const r = add(scale(r0, Math.cos(CAM.roll)), scale(up, Math.sin(CAM.roll)))
  const q = add(scale(r0, -Math.sin(CAM.roll)), scale(up, Math.cos(CAM.roll)))

  return { P, V, w, n, f, r, q }
}

// The sight line through x, y (fractions of the window, 0,0 top left), and how far along it the ground is, if it
// meets the ground.
function sight(cam: ReturnType<typeof camera>, x: number, y: number) {
  const sx = (x - 0.5) * 2 * CAM.fov * CAM.wide
  const sy = (0.5 - y) * 2 * CAM.fov
  const d = unit(add(cam.f, add(scale(cam.r, sx), scale(cam.q, sy))))
  const b = dot(cam.P, d)
  const disc = b * b - (ORBIT.radius * ORBIT.radius - 1)

  return { d, b, t: disc > 0 && b < 0 ? -b - Math.sqrt(disc) : undefined }
}

// The places, read once: unit vectors, names, weights, and what to say of each.
type Places = {
  at: Float64Array
  name: string[]
  weight: Float64Array
  land: string[]
  zone: string[]
  pop: Float64Array
  capital: Uint8Array
  note: string[]
}
let places: Places | undefined

function readPlaces(): Places {
  if (places !== undefined) {
    return places
  }
  const lines = PLACES.split('\n')
  const zones = ZONES.split('\n')
  const p: Places = {
    at: new Float64Array(lines.length * 3),
    name: [],
    weight: new Float64Array(lines.length),
    land: [],
    zone: [],
    pop: new Float64Array(lines.length),
    capital: new Uint8Array(lines.length),
    note: [],
  }

  lines.forEach((line, i) => {
    const [zh, en, la, lo, wt, land, zi, pk, cap, note] = line.split('\t')
    const lat = (Number(la) / 100) * R
    const lon = (Number(lo) / 100) * R
    p.at.set([Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)], i * 3)
    p.weight[i] = Number(wt) / 10
    p.name.push(zh !== undefined && zh !== '' && zh !== en ? `${zh} ${en}` : (en ?? ''))
    p.land.push(land ?? '')
    p.zone.push(zi !== undefined && zi !== '' ? (zones[Number(zi)] ?? '') : '')
    p.pop[i] = pk !== undefined && pk !== '' ? Number(pk) : 0
    p.capital[i] = cap === 'c' ? 1 : 0
    p.note.push(note ?? '')
  })
  places = p

  return p
}

// The place to name at a point on the ground, `reach` km being about how far a click's place in the window can be
// off there: the largest town near enough, the nearest if they are alike; -1 for none.
function placeAt(Q: Vec, reach: number): number {
  const { at, weight } = readPlaces()
  let best = -1
  let bestScore = -Infinity

  for (let i = 0; i < weight.length; i++) {
    const c = Q[0] * (at[i * 3] ?? 0) + Q[1] * (at[i * 3 + 1] ?? 0) + Q[2] * (at[i * 3 + 2] ?? 0)
    const km = Math.acos(Math.min(1, c)) * EARTH_KM

    if (km < reach * 1.6) {
      const score = (weight[i] ?? 0) - 3 * (km / reach) ** 2

      if (score > bestScore) {
        bestScore = score
        best = i
      }
    }
  }

  return best
}

// A country by its ISO code, in Chinese and English (the app's own names for them); the three Natural Earth gives
// no code are named here.
const OTHER_LANDS: Record<string, string> = { Kosovo: '科索沃', Somaliland: '索馬利蘭', 'Northern Cyprus': '北賽普勒斯' }
let regions: { zh: Intl.DisplayNames; en: Intl.DisplayNames } | null | undefined

function landName(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) {
    const zh = OTHER_LANDS[code]

    return zh === undefined ? code : `${zh} ${code}`
  }
  if (regions === undefined) {
    try {
      regions = {
        zh: new Intl.DisplayNames(['zh-Hant-TW'], { type: 'region', style: 'short' }),
        en: new Intl.DisplayNames(['en'], { type: 'region', style: 'short' }),
      }
    } catch {
      regions = null
    }
  }
  const zh = regions?.zh.of(code)
  const en = regions?.en.of(code)

  if (en === undefined || en === code) {
    return code
  }

  return zh === undefined || zh === en ? en : `${zh} ${en}`
}

// The time there at `ms`, and the part of the day.
function localTime(zone: string, ms: number): string | undefined {
  if (zone === '') {
    return undefined
  }
  try {
    const hm = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms))
    const h = Number(hm.slice(0, 2))
    const part =
      h < 5 ? '凌晨'
      : h < 7 ? '清晨'
      : h < 11 ? '上午'
      : h < 13 ? '中午'
      : h < 17 ? '下午'
      : h < 19 ? '傍晚'
      : h < 23 ? '晚上'
      : '深夜'

    return `當地 ${hm} ${part}`
  } catch {
    return undefined
  }
}

const away = (km: number) => `距太空站 ${Math.round(km / 10) * 10} km`

// What to say of place `i`, `km` from the station: its country (and whether it is the capital), a line about it, how
// many live there, the time there at `ms` (none without it), how far it is.
function placeWords(i: number, km: number, ms: number | undefined): string {
  const p = readPlaces()
  const parts = [p.name[i] ?? '']
  const land = p.land[i] ?? ''
  const note = p.note[i] ?? ''
  const pop = p.pop[i] ?? 0

  if (land !== '') {
    parts.push(landName(land) + (p.capital[i] === 1 ? ' · 首都 capital' : ''))
  }
  if (note !== '') {
    parts.push(note)
  }
  if (pop > 0) {
    parts.push(`約 ${Number((pop / 10).toPrecision(2))} 萬人`)
  }
  const time = ms === undefined ? undefined : localTime(p.zone[i] ?? '', ms)

  if (time !== undefined) {
    parts.push(time)
  }
  parts.push(away(km))

  return parts.join(' · ')
}

// Open sea: the latitude and longitude, and the fishing fleets' lamps where they work.
function seaWords(Q: Vec, km: number): string {
  const lat = Math.asin(Q[2]) / R
  const lon = Math.atan2(Q[1], Q[0]) / R
  const fleet = FLEETS.some(([w, e, s, n]) => lon >= w && lon <= e && lat >= s && lat <= n)
  const at = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`

  return [fleet ? '漁火 Fishing lights · 夜裡點著集魚燈捕魷魚、秋刀魚的船隊' : '', at, away(km)].filter(s => s !== '').join(' · ')
}

function moonWords(sun: Vec, moon: Vec): string {
  const lit = (1 - dot(sun, moon)) / 2
  const waxing = sun[0] * moon[1] - sun[1] * moon[0] > 0
  const pct = Math.round(lit * 100)
  const phase =
    lit < 0.03 ? '新月 new moon'
    : lit > 0.97 ? '滿月 full moon'
    : Math.abs(lit - 0.5) < 0.06 ? (waxing ? '上弦月 first quarter' : '下弦月 last quarter')
    : lit < 0.5 ? (waxing ? '眉月 waxing crescent' : '殘月 waning crescent')
    : waxing ? '盈凸月 waxing gibbous' : '虧凸月 waning gibbous'

  return `月亮 The Moon · ${phase}, ${pct}% lit`
}

// active: whether this theme stands; sun, moon: where they stood at the last look; start, node: the orbit, laid
// once a session; speed, clouds, stay: what the buttons chose; aim: where double clicks turned the view; tap: the
// last click, waiting to see if a second follows; shown: the shader now drawn (its id, when it began, in
// performance.now() milliseconds) and how its speed has gone since (from `since`, eased from `from` toward `to`,
// `drift` seconds gained before that).
export type Show = {
  active: boolean
  sun: Vec
  moon: Vec
  start: number
  node: number
  speed: number
  clouds: boolean
  stay: boolean
  aim: Aim
  tap?: { at: number; x: number; y: number }
  shower?: string
  // the number drawn for this session's storms (0 to 255)
  seed?: number
  shown?: { id: string; t0: number; since: number; from: number; to: number; drift: number }
}

// How many times faster than life the station goes: none while it stays.
const pace = (st: Show) => (st.stay ? 0 : st.speed)

// Seconds the speed has carried the station beyond plain time, and the eased speed, at `now`.
function drive(s: NonNullable<Show['shown']>, now: number) {
  const dt = Math.max(0, (now - s.since) / 1000)
  const fade = Math.exp(-EASE * dt)

  return {
    drift: s.drift + (s.to - 1) * dt + ((s.from - s.to) * (1 - fade)) / EASE,
    rate: s.to + (s.from - s.to) * fade,
  }
}

// A new speed, or staying or flying on: the reckoning starts easing toward it from where it is now.
function steer($: EngineInterface, st: Show, change: { speed?: number; stay?: boolean }) {
  const s = st.shown

  st.speed = change.speed ?? st.speed
  st.stay = change.stay ?? st.stay
  if (s !== undefined) {
    const now = performance.now()
    const d = drive(s, now)
    st.shown = { ...s, since: now, from: d.rate, to: pace(st), drift: d.drift }
  }
  $.ui.invalidate('ui.render')
}

// What the shader is told besides the moon and the sun: where the view is aimed, the speed, and whether the clouds
// show (1) and it is a meteor shower's night (2), with 4 times the number drawn for the session's storms. Each lands on a whole step of its range: the speeds 1, 10 and 30 are
// 33, 330 and 990 steps of 31, and the aim is put on its step by the double click that sets it.
export function skyValues(st: Show) {
  return {
    yaw: onGrid(st.aim.yaw, RANGES.yaw),
    pitch: onGrid(st.aim.pitch, RANGES.pitch),
    rate: pace(st),
    cloud: (st.seed ?? 0) * 4 + (st.clouds ? 1 : 0) + (st.shower !== undefined ? 2 : 0),
  }
}

// What lies at x, y (fractions of the window, 0,0 top left) `tau` seconds into the shader, the speed having carried
// the station `drift` seconds on and the view turned by `aim`: a place (with the time there at `ms`), the sea, the
// moon's phase, the airglow, or nothing.
export function lookAt(
  sky: { start: number; node: number; sun: Vec; moon: Vec; storms?: readonly Storm[] },
  tau: number,
  drift: number,
  x: number,
  y: number,
  aim: Aim = AHEAD,
  ms?: number,
): string | undefined {
  const cam = camera(sky.start, sky.node, tau, drift, aim)
  const { d, b, t } = sight(cam, x, y)

  if (t !== undefined) {
    const Q = unit(add(cam.P, scale(d, t)))
    const mu = Math.max(-dot(Q, d), 0.1)
    // a click's place is known to a 64th of the window: that much of the view, at this distance and slant
    const reach = Math.max(12, (t * EARTH_KM * 0.02) / mu)
    const i = placeAt(Q, reach)

    const ground = i < 0 ? seaWords(Q, t * EARTH_KM) : placeWords(i, t * EARTH_KM, ms)
    const storm = sky.storms === undefined ? undefined : stormWords(Q, sky.storms)

    return storm === undefined ? ground : `${storm} · ${ground}`
  }
  // Off the Earth: the moon (drawn larger than life), or the green band of airglow on the limb.
  const M = unit(sky.moon)
  const bm = dot(cam.P, M)
  const behind = bm * bm - (ORBIT.radius * ORBIT.radius - 1) > 0 && bm < 0
  if (!behind && dot(d, M) > 0 && Math.hypot(...add(d, scale(M, -dot(d, M)))) < 0.04) {
    return moonWords(unit(sky.sun), M)
  }
  const height = (b < 0 ? Math.sqrt(Math.max(ORBIT.radius * ORBIT.radius - b * b, 0)) - 1 : ORBIT.radius - 1) * EARTH_KM
  if (height > 70 && height < 125) {
    return '氣輝 Airglow · 高空約 95 公里，氧原子發出的微光 · oxygen glowing about 95 km up'
  }

  return undefined
}

// Where a double click at x, y turns the view: onto the ground there (to the middle of the view, as far down as the
// horizon allows), or back ahead from the sky.
export function aimAt(sky: { start: number; node: number }, tau: number, drift: number, x: number, y: number, aim: Aim): Aim {
  const cam = camera(sky.start, sky.node, tau, drift, aim)
  const { d, t } = sight(cam, x, y)

  if (t === undefined) {
    return AHEAD
  }
  const yaw = (Math.atan2(dot(d, cam.w), dot(d, cam.V)) - CAM.yaw) / R
  const pitch = (Math.asin(Math.max(-1, Math.min(1, dot(d, cam.n)))) - CAM.pitch) / R

  return {
    yaw: onGrid((((yaw % 360) + 540) % 360) - 180, RANGES.yaw),
    pitch: onGrid(Math.max(PITCH_LO, Math.min(PITCH_HI, pitch)), RANGES.pitch),
  }
}

// Where the pad over the prompt left the view, from what it posted ({ aim: { yaw, pitch } }, degrees aside and down):
// put in bounds and on the shader's steps, or ahead when it came back near the middle; undefined for anything else
// (a post is code's word, not a fact).
export function aimFrom(data: unknown): Aim | undefined {
  const aim = typeof data === 'object' && data !== null && 'aim' in data ? (data as { aim: unknown }).aim : undefined

  if (typeof aim !== 'object' || aim === null) {
    return undefined
  }
  const { yaw, pitch } = aim as { yaw?: unknown; pitch?: unknown }

  if (typeof yaw !== 'number' || typeof pitch !== 'number' || !Number.isFinite(yaw) || !Number.isFinite(pitch)) {
    return undefined
  }
  const y = ((((yaw + 180) % 360) + 360) % 360) - 180
  const p = Math.max(PITCH_LO, Math.min(PITCH_HI, pitch))

  if (Math.abs(y) < 1 && Math.abs(p) < 1) {
    return AHEAD
  }

  return { yaw: onGrid(y, RANGES.yaw), pitch: onGrid(p, RANGES.pitch) }
}

const COMPASS = ['北 N', '東北 NE', '東 E', '東南 SE', '南 S', '西南 SW', '西 W', '西北 NW']

// Which way the middle of the view faces along the ground, by the compass, and what lies there, a moment after `now`
// (once the shader has turned): what is said when the pad is let go.
export function facing(st: Show, now: number, ms: number): string | undefined {
  const s = st.shown

  if (s === undefined) {
    return undefined
  }
  const later = now + 1500
  const tau = (later - s.t0) / 1000
  const drift = drive(s, later).drift
  const sky = { start: st.start, node: st.node, sun: st.sun, moon: st.moon, storms: st.clouds ? storms(st.seed ?? 0, tau + drift) : undefined }
  const cam = camera(sky.start, sky.node, tau, drift, st.aim)
  const up = unit(cam.P)
  const east = unit(cross([0, 0, 1], up))
  const north = cross(up, east)
  const deg = (Math.atan2(dot(cam.f, east), dot(cam.f, north)) / R + 360) % 360
  const way = `看向${COMPASS[Math.round(deg / 45) % 8]}`
  const there = lookAt(sky, tau, drift, 0.5, 0.5, st.aim, ms)

  return there === undefined ? way : `${way} · ${there}`
}

// A click on the bare backdrop at x, y, at `now` (performance.now()) and `ms` (the wall clock): one says what lies
// under it (the shader rings it); a second soon after, on the same spot, turns the view there instead. What to say.
export function click(st: Show, x: number, y: number, now: number, ms: number): string | undefined {
  const s = st.shown

  if (s === undefined) {
    return undefined
  }
  const tau = (now - s.t0) / 1000
  const drift = drive(s, now).drift
  const sky = { start: st.start, node: st.node, sun: st.sun, moon: st.moon, storms: st.clouds ? storms(st.seed ?? 0, tau + drift) : undefined }
  const prev = st.tap

  if (prev !== undefined && now - prev.at < TWICE.ms && Math.abs(x - prev.x) <= TWICE.near && Math.abs(y - prev.y) <= TWICE.near) {
    st.tap = undefined
    st.aim = aimAt(sky, tau, drift, x, y, st.aim)

    return undefined
  }
  st.tap = { at: now, x, y }

  return lookAt(sky, tau, drift, x, y, st.aim, ms)
}

// The great meteor showers at their peaks (month, day) and the nights either side: then the shader sends more
// shooting stars, all running one way.
const SHOWERS: readonly (readonly [number, number, string])[] = [
  [1, 3, '象限儀座流星雨 Quadrantids'],
  [4, 22, '天琴座流星雨 Lyrids'],
  [5, 6, '寶瓶座η流星雨 Eta Aquariids'],
  [8, 12, '英仙座流星雨 Perseids'],
  [10, 21, '獵戶座流星雨 Orionids'],
  [11, 17, '獅子座流星雨 Leonids'],
  [12, 14, '雙子座流星雨 Geminids'],
]

// The shower whose night it is at `ms` (by the local calendar), if any.
export function showerOn(ms: number): string | undefined {
  const year = new Date(ms).getFullYear()

  for (const [month, day, name] of SHOWERS) {
    const noon = new Date(year, month - 1, day, 12).getTime()

    if (Math.abs(ms - noon) <= 36 * 3_600_000) {
      return name
    }
  }

  return undefined
}

const isMine = (args: ThemeSetArgs) => {
  const b = args.backdrop

  return typeof b === 'object' && b !== null && 'scene' in b && b.scene === SCENE
}

function follow($: EngineInterface, st: Show, active: boolean) {
  if (st.active !== active) {
    st.active = active
    $.ui.invalidate('ui.render')
  }
}

async function lookUp($: EngineInterface, st: Show) {
  const ms = await $.clock.now()
  const now = sunAndMoon(ms)

  st.shower = showerOn(ms)

  st.sun = now.sun
  st.moon = now.moon
  $.ui.invalidate('ui.render')
}

const lonLat = (v: Vec) => {
  const u = unit(v)

  return { lon: Math.atan2(u[1], u[0]), lat: Math.asin(Math.max(-1, Math.min(1, u[2]))) }
}

export const register: Register = (on) => {
  const st: Show = { active: false, sun: [1, 0, 0], moon: [0, 1, 0], start: 0, node: 0, speed: 1, clouds: true, stay: false, aim: AHEAD }

  // Every theme set, heard or made, takes the next number, and only the newest one
  // that was not refused decides whether this theme stands: when two mods start at
  // once, the answer to an older set can come back after a newer one was heard.
  let sets = 0
  let decided = 0

  on('theme.set', async ($, e, next) => {
    const turn = ++sets
    const result = await next(e)

    if (!('deny' in result) && turn > decided) {
      decided = turn
      follow($, st, isMine(e))
    }

    return result
  })

  on('theme.clear', async ($, e, next) => {
    const turn = ++sets
    const result = await next(e)

    if (!('deny' in result) && turn > decided) {
      decided = turn
      follow($, st, false)
    }

    return result
  })

  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    await lookUp($, st)
    st.seed = stormSeed(await $.clock.now(), Math.random())
    const pass = passOver(HOME.lat, HOME.lon, HOME.at)
    st.node = pass.node
    st.start = pass.start
    const turn = ++sets
    const set = await $.theme.set(look)

    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }
    // The mod's own set may not pass through its own theme.set hook; if it did, or a newer set
    // was heard meanwhile, that one has decided already.
    if (turn > decided) {
      decided = turn
      follow($, st, set.isDrawn || set.requestId !== undefined)
    }
    // On a meteor shower's night, say so once.
    if (st.active && st.shower !== undefined) {
      $.ui.toast(`今晚是${st.shower}：從太空站往下看，流星在腳下燃燒 · tonight the meteors burn up below you`, { timeoutMs: 8000 })
    }

    // The moon and the sun move half a degree in two minutes over the turning Earth: look again that often.
    $.clock.every(120_000, () => {
      if (st.active) {
        void lookUp($, st)
      }
    })

    return next(e)
  })

  // Small buttons over the prompt: the orbit's speed (a new one flies on), the clouds, staying put, the pad that turns
  // the view (drag it, let go), and, while the view is turned, looking ahead again.
  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if (!st.active || e.surface !== 'desktop' || e.props.hasSurvey) {
      return next(e)
    }

    const { Box, Button, Client } = $.ui.resolve(e)
    const after = SPEEDS[(SPEEDS.indexOf(st.speed) + 1) % SPEEDS.length] ?? 1

    return (
      <Box flexDirection="row" gap="md">
        <Button key="earth-speed" label={`Speed ${st.speed}x`} onPress={() => steer($, st, { speed: after, stay: false })} />
        <Button
          key="earth-clouds"
          label={st.clouds ? 'Hide clouds' : 'Show clouds'}
          onPress={() => {
            st.clouds = !st.clouds
            $.ui.invalidate('ui.render')
          }}
        />
        <Button key="earth-stay" label={st.stay ? 'Fly on' : 'Stay'} onPress={() => steer($, st, { stay: !st.stay })} />
        <Client key="earth-pad" module="./pad.tsx" width={20} props={{ yaw: st.aim.yaw, pitch: st.aim.pitch, lo: PITCH_LO, hi: PITCH_HI, cols: typeof e.props.bodyColumns === 'number' ? e.props.bodyColumns : 0 }} />
        {st.aim === AHEAD ? null : (
          <Button
            key="earth-ahead"
            label="Look ahead"
            onPress={() => {
              st.aim = AHEAD
              st.tap = undefined
              $.ui.invalidate('ui.render')
            }}
          />
        )}
      </Box>
    )
  })

  // The pad over the prompt let go: turn the view where it was dragged and keep it there (one change of the shader's
  // values, which it glides through), and say which way it faces and what lies there.
  on('ui.message', async ($, e, next) => {
    if (e.element === 'earth-pad' && st.active) {
      const aim = aimFrom(e.data)

      if (aim !== undefined) {
        st.aim = aim
        st.tap = undefined
        $.ui.invalidate('ui.render')
        const ms = await $.clock.now()
        let words: string | undefined
        try {
          words = facing(st, performance.now(), ms)
        } catch {
          words = undefined
        }
        if (words !== undefined) {
          $.ui.toast(words, { timeoutMs: 6000 })
        }
      }
    }

    return next(e)
  })

  // A click on the bare backdrop: the shader rings the place itself; this names it, or, on a double click, turns
  // the view there (or back ahead from the sky).
  on('ui.pointer', async ($, e, next) => {
    if (e.surface === 'desktop' && e.scene === SCENE && st.active) {
      const now = performance.now()
      const ms = await $.clock.now()
      const before = st.aim
      let words: string | undefined
      try {
        words = click(st, e.x, e.y, now, ms)
      } catch (err) {
        words = `(這裡查不到：${String(err).slice(0, 80)})`
      }

      if (st.aim !== before) {
        $.ui.invalidate('ui.render')
      }
      if (words !== undefined) {
        $.ui.toast(words, { timeoutMs: 7000 })
      }
    }

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== SCENE) {
      return next(e)
    }

    const { Shader, Svg } = $.ui.resolve(e)
    const night = <Svg source={MOBILE} alt="世界的夜間燈火：北美、歐洲、印度、東亞的城市像點點星火，沿著海岸與道路串成光帶" />

    // Phones, and an app from before shaders, show the world at night on a map: the Earth is the shader's alone.
    if (e.surface === 'mobile' || Shader === undefined) {
      return night
    }
    // A new drawing starts the shader's clock and memory again: so does the reckoning of where it is.
    if (st.shown?.id !== e.requestId) {
      const now = performance.now()
      st.shown = { id: e.requestId, t0: now, since: now, from: pace(st), to: pace(st), drift: 0 }
    }
    const m = lonLat(st.moon)
    const s = lonLat(st.sun)

    return (
      <Shader
        module="./iss.ts"
        values={{
          mlon: m.lon,
          mlat: m.lat,
          slon: s.lon,
          slat: s.lat,
          ...skyValues(st),
        }}
      >
        <Svg source={NIGHT} alt="夜裡的世界地圖：深藍的陸地上，城市燈火像金色的細沙，沿著海岸與河流串成光帶；右邊金框裡是更細的台灣，下方題著「文明的星火 Sparks of Civilization」" />
      </Shader>
    )
  })
}
