// The sun and the moon as directions from the Earth's centre, in Earth-fixed axes (x toward 0° longitude on the
// equator, y toward 90° east, z toward the north pole), and the orbit the view rides. Low-precision series, a few
// tenths of a degree. The same numbers live in hooks/register.tsx and hooks/orbit.ts.
const R = Math.PI / 180
const days = (ms) => ms / 86400000 + 2440587.5 - 2451545.0
const norm = (a) => ((a % 360) + 360) % 360
const sin = (d) => Math.sin(d * R)
const cos = (d) => Math.cos(d * R)

const LON = [
  [6.288774, 0, 0, 1, 0], [1.274027, 2, 0, -1, 0], [0.658314, 2, 0, 0, 0], [0.213618, 0, 0, 2, 0],
  [-0.185116, 0, 1, 0, 0], [-0.114332, 0, 0, 0, 2], [0.058793, 2, 0, -2, 0], [0.057066, 2, -1, -1, 0],
  [0.053322, 2, 0, 1, 0], [0.045758, 2, -1, 0, 0], [-0.040923, 0, 1, -1, 0], [-0.03472, 1, 0, 0, 0],
  [-0.030383, 0, 1, 1, 0], [0.015327, 2, 0, 0, -2], [-0.012528, 0, 0, 1, 2], [0.01098, 0, 0, 1, -2],
]
const LAT = [
  [5.128122, 0, 0, 0, 1], [0.280602, 0, 0, 1, 1], [0.277693, 0, 0, 1, -1], [0.173237, 2, 0, 0, -1],
  [0.055413, 2, 0, -1, 1], [0.046271, 2, 0, -1, -1], [0.032573, 2, 0, 0, 1], [0.017198, 0, 0, 2, 1],
]

// Ecliptic longitude and latitude (degrees) to an Earth-fixed unit vector at day d.
function fixed(lambda, beta, d) {
  const e = 23.439 - 0.00000036 * d
  const ra = Math.atan2(sin(lambda) * cos(e) - Math.tan(beta * R) * sin(e), cos(lambda)) / R
  const dec = Math.asin(sin(beta) * cos(e) + cos(beta) * sin(e) * sin(lambda)) / R
  const gmst = 280.46061837 + 360.98564736629 * d
  const lon = ra - gmst
  return [cos(dec) * cos(lon), cos(dec) * sin(lon), sin(dec)]
}

export function sunMoon(ms) {
  const d = days(ms)
  const g = 357.529 + 0.98560028 * d
  const q = 280.459 + 0.98564736 * d
  const sun = fixed(norm(q + 1.915 * sin(g) + 0.02 * sin(2 * g)), 0, d)
  const L = 218.3164477 + 13.17639648 * d
  const D = 297.8501921 + 12.19074912 * d
  const Ms = 357.5291092 + 0.98560028 * d
  const M = 134.9633964 + 13.06499295 * d
  const F = 93.272095 + 13.22935024 * d
  const arg = ([, a, b, c, e]) => a * D + b * Ms + c * M + e * F
  const lambda = L + LON.reduce((s, t) => s + t[0] * sin(arg(t)), 0)
  const beta = LAT.reduce((s, t) => s + t[0] * sin(arg(t)), 0)
  return { sun, moon: fixed(norm(lambda), beta, d) }
}

// The orbit: radius (Earth radii), inclination, period (s), the node's longitude at the start; the Earth turns
// under it once a sidereal day.
export const ORBIT = { radius: 1.6, inc: 51.6 * R, period: 92 * 60, spin: (2 * Math.PI) / 86164 }

// The node that puts the sun in the orbit's plane (the plane's normal square to the sun).
export function nodeFor(sun) {
  const [x, y, z] = sun
  const k = Math.hypot(x, y)
  // sin i (x sin O - y cos O) + cos i z = 0  ->  k sin(O - phi) = -z cot i, phi = atan2(y, x)
  const s = Math.max(-1, Math.min(1, (-z / Math.tan(ORBIT.inc)) / Math.max(k, 1e-9)))
  return Math.atan2(y, x) + Math.asin(s)
}

export function station(t, start, node) {
  const u = 2 * Math.PI * (start + t / ORBIT.period)
  const om = node - ORBIT.spin * t
  const a = [Math.cos(om), Math.sin(om), 0]
  const b = [-Math.sin(om) * Math.cos(ORBIT.inc), Math.cos(om) * Math.cos(ORBIT.inc), Math.sin(ORBIT.inc)]
  const P = a.map((x, i) => ORBIT.radius * (Math.cos(u) * x + Math.sin(u) * b[i]))
  const V = a.map((x, i) => -Math.sin(u) * x + Math.cos(u) * b[i])
  return { P, V }
}

// How far the sun stands above the Earth's limb seen from the station (radians; below 0 it is hidden).
export function sunOverLimb(sun, t, start, node) {
  const { P } = station(t, start, node)
  const r = Math.hypot(...P)
  const nadir = -(P[0] * sun[0] + P[1] * sun[1] + P[2] * sun[2]) / r
  return Math.acos(Math.max(-1, Math.min(1, nadir))) - Math.asin(1 / r)
}

// The orbit's starting place so that the sun rises over the limb `at` seconds in: where the sun's height over the
// limb goes from below to above zero as the start moves on, then narrowed by halving.
export function startForSunrise(sun, node, at) {
  const N = 720
  const g = (s) => sunOverLimb(sun, at, s, node)
  for (let i = 0; i < N; i++) {
    let lo = i / N
    let hi = (i + 1) / N
    if (g(lo) < 0 && g(hi) >= 0) {
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2
        if (g(mid) < 0) lo = mid
        else hi = mid
      }
      return hi
    }
  }
  return 0
}

// The ISS view (hooks/iss.ts): a low orbit, and the node and start that bring the station over a place `at` seconds
// in, going north-east (an ascending pass).
export const ISS = { radius: 1.0659, inc: 51.6 * R, period: 92.7 * 60, spin: (2 * Math.PI) / 86164 }
export function passOver(latDeg, lonDeg, at) {
  const u = Math.asin(Math.sin(latDeg * R) / Math.sin(ISS.inc))
  const dl = Math.atan2(Math.cos(ISS.inc) * Math.sin(u), Math.cos(u))
  const node = lonDeg * R - dl + ISS.spin * at
  const start = (((u / (2 * Math.PI) - at / ISS.period) % 1) + 1) % 1
  return { node: Math.atan2(Math.sin(node), Math.cos(node)), start }
}
