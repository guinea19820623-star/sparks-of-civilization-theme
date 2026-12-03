// Lights of Civilization: the night Earth from the International Space Station.
//
// The view rides a low orbit, 420 km up, round once in about 93 minutes, looking ahead and a little aside, so the
// curve of the Earth crosses the top of the window under a thin green band of airglow and the ground streams toward
// you underneath. It is always night down there: what turns into view are the world's cities, grains of gold and
// white along coasts, rivers and roads (NASA's Black Marble 2016), under clouds that the real moon lights as much as
// its phase allows tonight, with a glint of moonlight on the sea. Each session's first pass comes up over the South
// China Sea, toward Taiwan, with a typhoon turning off to the right in the Philippine Sea (its eye open, two rain bands
// winding out of its dense core, lightning all through them); another storm turns in a sea whose season it is. Both
// travel, west and then bending poleward, and in a few hours fade away, and new ones are born where storms are born.
//
// Out on the dark seas the squid and saury fleets burn in cold white (the Taiwan Strait, the East China Sea, Japan,
// the Gulf of Thailand, off Argentina and Peru). Toward the magnetic poles the aurora hangs its curtains between 100
// and 300 km up, rayed and drifting, in one of four palettes (green, violet, crimson, rainbow), chosen afresh each
// half orbit. Now and then a train of new Starlink satellites slides along above the horizon, and a meteor burns up
// below, many more on the nights of the great showers.
//
// The map is read from the Svg under this shader, stretched over the window: on the left three quarters the world at
// night from 80 N to 60 S, on the right Taiwan in finer detail. Land is a dark navy (the blue channel), its green
// channel the ground's brightness by day; the lights are warm, their red channel their strength (NASA Black Marble
// 2016: 3 km for the world, 500 m for Taiwan).
//
// The person can play with it: a click on the bare backdrop rings the place under it (the mod names it); the mod turns
// the view where a double click asks (onto the ground there, or back ahead from the sky), hides the clouds, speeds the
// orbit up or stops it; a drag on the mod's pad over the prompt turns the view as it goes and keeps it there; and a
// drag on the backdrop is a stick to peek aside, easing back to where the view is aimed when let go.
//
// Arithmetic is kept to plain numbers lane by lane, so tools/preview.mjs can run this file on the CPU.
import {
  PI, abs, atan, buffer, clamp, composer, cos, dt, exp, first, floor, fract, log, max, min, mix, mod, picture, pointers, pow, range,
  scene, shader, shapes, sin, size, smoothstep, sqrt, table, time, values, vec2, vec4,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// The moon and the sun, as longitude and latitude in Earth-fixed axes (the sun only gives the moon its phase: the
// ground is always seen by night); where the mod has the view turned, degrees aside (to the right) and down from the
// usual view; how many times faster than life it goes; whether the clouds are shown (0 or 1), and 2 more on a night of
// a meteor shower, and 4 times the number the mod drew for this session's storms (0 to 255, which stays put all
// session). The app rounds each to 10 bits of its range and glides from one to the next, so none packs two things that
// a glide would mix (the clouds' steps are whole numbers, and a glide of one step leaves the storms' number as it is),
// and the speeds (1, 10, 30) fall on whole steps of 31/1023.
const sky = values({
  mlon: [-3.1416, 3.1416], mlat: [-1.5708, 1.5708], slon: [-3.1416, 3.1416], slat: [-1.5708, 1.5708],
  yaw: [-180, 180], pitch: [-60, 60], rate: [0, 31], cloud: [0, 1023],
})

// The orbit (keep in step with the mod): radius in Earth radii (420 km up), inclination, period, the Earth's turn a
// second.
const RC = 1.0659
const INC = (51.6 * PI) / 180
const PERIOD = 92.7 * 60
const SPIN = (2 * PI) / 86164
// Where on its orbit the station starts (0 to 1) and the orbit's node, so that the first pass crosses Taiwan four
// minutes in, going north-east (the mod's passOver(23.7, 121.0, 240); keep in step).
const START = 0.04256243969116724
const NODE = 1.773994939413137
// The camera: how far below level it looks, how far aside from straight ahead, how much the picture leans, and half
// the height of the view as a tangent.
const PITCH = 0.62
const YAW = 0.42
const ROLL = 0.05
const FOV = 0.5
// How wide the view is for its height, whatever the window's shape (a little stretched in a window wider or narrower
// than this), so the mod can tell from a click's place in the window alone what lies under it.
const WIDE = 1.6
// The stick: its reach in points, the dead zone a click wobbles in, how fast it turns the view pushed all the way
// (radians a second, aside and up or down), and how far up and down the view may look (from level, down); let go, the
// peek eases back this fast.
const STICK = 64
const DEAD = 8
const TURN_X = 0.8
const TURN_Y = 0.5
const LOOK_UP = -0.35
const LOOK_DOWN = 1.45
const SETTLE = 2.5
// The pad over the prompt (the mod's ✥, 0.10.1): a press that starts over the app in this many points above the prompt
// box turns the view as far as it is dragged, this much for the box's width (radians; the pad counts the band's
// columns for the same width, so the two agree), and no further down or up than the mod lets the aim go (radians
// down: 7 and -55 degrees, keep in step with PITCH_HI and PITCH_LO). Let go, the view waits where it was let go (at
// most this long) until the mod's new aim arrives, then eases from one to the other this fast.
const PAD_BAND = 56
const PAD_TURN = 2.618
const PAD_HI = (7 * PI) / 180
const PAD_LO = (-55 * PI) / 180
const PAD_WAIT = 1.2
const PAD_SETTLE = 3
// How fast a new speed is taken up (keep in step with the mod).
const EASE = 1.5
// The map's latitudes, top and bottom.
const NORTH = (80 * PI) / 180
const SOUTH = (-60 * PI) / 180
// The finest grain of light, in Earth radii (about half a kilometre).
const BASE = 0.00008
// Taiwan's finer map, beside the world's in the Svg (degrees), less its north-west corner: where east longitude less
// north latitude is below `cut` (out in the strait), Fujian's coast stays on the world's map, so the change from one
// map to the other cuts through no lights, only their glow, which both maps carry (keep in step with tools/build6.mjs).
const TW = { lon0: 119.3, lon1: 122.3, lat0: 21.8, lat1: 25.5, cut: 95.1 }
// Where the fishing fleets work by night under lamps, as the space station sees them (west and east longitude,
// south and north latitude, in degrees): the squid and saury boats round Taiwan and off China, Korea and Japan,
// out in the north-west Pacific, in the Gulf of Tonkin, the Gulf of Thailand and the Java Sea, and the squid fleets
// off Argentina and Peru.
const FLEETS = table([
  [118.0, 121.3, 22.3, 26.5],
  [121.4, 123.2, 24.6, 26.2],
  [121.5, 127.0, 26.5, 33.0],
  [119.5, 126.0, 33.0, 38.5],
  [129.0, 139.5, 35.5, 42.0],
  [145.0, 158.0, 38.0, 45.0],
  [105.8, 109.0, 16.5, 21.0],
  [99.5, 105.0, 6.0, 12.5],
  [106.0, 116.0, -7.0, -3.0],
  [-62.5, -57.5, -47.5, -40.5],
  [-84.0, -78.0, -20.0, -10.0],
])
// The storms (keep in step with the mod's storms()): from the number the mod draws each session (128 and up from
// November to April, the southern seas' season), a typhoon in the Philippine Sea that the first pass sees off to the
// right, further south out of season, and one more in a sea whose season it is (longitude, latitude, degrees): the
// Atlantic east of the islands, the eastern Pacific, the Bay of Bengal, off the Bahamas; then the southern Indian
// Ocean, east of Madagascar, the Coral Sea, off north-west Australia.
const BASINS = table([
  [-60, 20], [-108, 15], [88, 16], [-72, 26],
  [70, -14], [54, -17], [155, -16], [117, -15],
])
// How fast a storm's clouds turn (radians a second: a turn in 25 minutes, faster than life so it shows), and how its
// rain bands wind (how far round they go for each doubling of the distance from the eye).
const STORM_SPIN = (2 * PI) / 1500
const WIND = 1.7
// How long a storm lives, in seconds of the Earth's own time (the speed hastens it, staying stops it): the typhoon five
// hours, the other four hours twenty. Each goes along its track in that time, about thirty times faster than life (a
// real one goes some 20 km an hour), forms, deepens, opens its eye, weakens and is gone, and the next is born where
// such storms are born; the first of each is already grown, a third of the way along, when the session opens.
const LIFE0 = 18000
const LIFE1 = 15600
// The aurora: the north geomagnetic pole (80.8 N, 72.7 W) and two directions square to it, for the magnetic
// latitude and longitude of a place; the ovals lie about 61.5 degrees from the magnetic equator, as on a stormy night,
// so the station sees them over Canada and the North Atlantic, and south of Australia and the Indian Ocean.
// the aurora's layer, 100 to 300 km up (Earth radii from the centre)
const AB = 1 + 100 / 6371
const AT = 1 + 300 / 6371
const GEO = { dx: 0.04755, dy: -0.15267, dz: 0.98714, ax: 0.95479, ay: 0.29737, bx: -0.29355, by: 0.9425, bz: 0.15991 }
// The four palettes of the aurora theme, green, violet, crimson and the rainbow (whose hue turns instead), each
// from the curtains' lower edge to their top at 0, 0.15, 0.45 and 1; one is drawn at random each time the station
// comes up toward the poles.
const AU0 = table([[0.3, 1.0, 0.5], [0.3, 0.95, 1.0], [1.0, 0.3, 0.28], [0, 0, 0]])
const AU1 = table([[0.16, 0.92, 0.48], [0.28, 0.58, 1.0], [0.9, 0.14, 0.2], [0, 0, 0]])
const AU2 = table([[0.1, 0.5, 0.42], [0.55, 0.3, 1.0], [0.62, 0.07, 0.22], [0, 0, 0]])
const AU3 = table([[0.55, 0.1, 0.32], [1.0, 0.3, 0.68], [0.38, 0.05, 0.36], [0, 0, 0]])
const grad = (f: number, a: number, b: number, c: number, d: number) =>
  f < 0.15 ? mix(a, b, f / 0.15) : f < 0.45 ? mix(b, c, (f - 0.15) / 0.3) : mix(c, d, (f - 0.45) / 0.55)
// a hue from 0 to 1 to one lane of its colour
const lane = (h: number) => clamp(abs(fract(h) * 6 - 3) - 1, 0, 1)
// The oval's magnetic latitude (radians) at magnetic longitude `mlon`, north or south (`ph` 0 or 2.1): it wanders
// and folds.
const ovalAt = (mlon: number, ph: number) =>
  ((61.5 + 2.2 * sin(3 * mlon + 0.012 * time + ph) + 1.1 * sin(8 * mlon - 0.035 * time + 1.3 + ph) + 0.5 * sin(19 * mlon + 0.09 * time + ph)) * PI) / 180
// The magnetic longitude of a point.
const magLon = (x: number, y: number, z: number) => atan(x * GEO.bx + y * GEO.by + z * GEO.bz, x * GEO.ax + y * GEO.ay)
// One leg of a sight line through the aurora's layer (from P along d, t0 to t1, its ends 300 and 100 km up or the
// other way round): where it crosses the curtain that stands on the oval, how high it is there, and how bright the
// curtain is, brighter the more nearly edge on the line meets it; `wide` (degrees) widens the curtain as far off it
// grows finer than the buffer. Answers vec4(brightness, height in the layer 0 to 1, magnetic longitude, 0).
const curtain = (
  Px: number, Py: number, Pz: number, dx: number, dy: number, dz: number, t0: number, t1: number, wide: number,
) => {
  const ax = Px + t0 * dx
  const ay = Py + t0 * dy
  const az = Pz + t0 * dz
  const bx = Px + t1 * dx
  const by = Py + t1 * dy
  const bz = Pz + t1 * dz
  // the sines of the magnetic latitude at the two ends
  const sa = (ax * GEO.dx + ay * GEO.dy + az * GEO.dz) / sqrt(ax * ax + ay * ay + az * az)
  const sb = (bx * GEO.dx + by * GEO.dy + bz * GEO.dz) / sqrt(bx * bx + by * by + bz * bz)
  const ph = sa + sb > 0 ? 0 : 2.1
  // the oval where the leg is, then again where it crosses
  const c0 = sin(ovalAt(magLon(ax + bx, ay + by, az + bz), ph))
  const k0 = clamp((abs(sa) - c0) / (abs(sa) - abs(sb) + 0.000001), 0, 1)
  const mlon = magLon(ax + (bx - ax) * k0, ay + (by - ay) * k0, az + (bz - az) * k0)
  const cen = ovalAt(mlon, ph)
  const sc = sin(cen)
  const ea = abs(sa) - sc
  const eb = abs(sb) - sc
  const k = clamp(ea / (ea - eb + 0.000001), 0, 1)
  const tc = t0 + (t1 - t0) * k
  const cx = Px + tc * dx
  const cy = Py + tc * dy
  const cz = Pz + tc * dz
  const hk = (sqrt(cx * cx + cy * cy + cz * cz) - 1) * 6371
  // how far the leg stays from the curtain where it does not cross it, and the curtain's width, as sines
  const off = ea * eb <= 0 ? 0 : min(abs(ea), abs(eb))
  const ws = cos(cen) * max(wide, 0.4) * 0.01745
  // the way through the curtain: its width over how fast the leg crosses it (km), as far as 240 km edge on
  const path = min(ws / max(abs(eb - ea) / max(abs(t1 - t0), 0.00001), 0.00001) * 6371, 240)
  // the curtain's rays, its breaks into bright stretches, and a fainter arc poleward of it
  const fine = smoothstep(1.4, 0.6, wide)
  const ray = 0.5 + 0.5 * sin(mlon * 90 + 3 * sin(mlon * 17 + 0.05 * time + ph) + 0.03 * time)
  const coarse = 0.5 + 0.5 * sin(mlon * 23 - 0.02 * time + ph * 3)
  const rays = mix(0.6, 0.25 + 0.75 * ray * ray, fine)
  const patch = smoothstep(-0.4, 0.7, sin(2 * mlon + 0.008 * time + ph) + 0.6 * sin(5 * mlon - 0.017 * time + 2 * ph))
  // the lower edge sharp near 100 km, dipping under the brighter rays; brighter rays reach higher
  const above = hk - 100 + 10 * (1 - ray)
  const high = 0.35 + 0.8 * coarse
  const glow = smoothstep(0, 6, above) * (0.9 * exp(-max(above, 0) / 28) + exp(-max(above, 0) / (high * 90)))
  const sheet = exp(-(off * off) / (ws * ws)) * (path / 60)
  return vec4(sheet * glow * rays * patch, clamp(above / 200, 0, 1), mlon, 0)
}

const hash = (n: number) => {
  let x = fract(n * 0.1031)
  x = x * (x + 33.33)
  x = x * (x + x)
  return fract(x)
}
const hash3 = (x: number, y: number, z: number) => hash(x * 17.17 + y * 131.3 + z * 1117.7 + hash(z * 0.37) * 53.1)
// The ray through the point of the view at tangents sx, sy, for a camera turned yaw aside and pitch down from the
// station's ahead (V), side (w) and down (n), its picture leaning ROLL: a direction of unit length.
const ray = (
  yaw: number, pitch: number, sx: number, sy: number,
  Vx: number, Vy: number, Vz: number, wx: number, wy: number, wz: number, nx: number, ny: number, nz: number,
) => {
  const hx = cos(yaw) * Vx + sin(yaw) * wx
  const hy = cos(yaw) * Vy + sin(yaw) * wy
  const hz = cos(yaw) * Vz + sin(yaw) * wz
  const fx = cos(pitch) * hx + sin(pitch) * nx
  const fy = cos(pitch) * hy + sin(pitch) * ny
  const fz = cos(pitch) * hz + sin(pitch) * nz
  const k0 = -(nx * fx + ny * fy + nz * fz)
  const ux0 = -nx - fx * k0
  const uy0 = -ny - fy * k0
  const uz0 = -nz - fz * k0
  const ul = max(sqrt(ux0 * ux0 + uy0 * uy0 + uz0 * uz0), 0.0001)
  const ux = ux0 / ul
  const uy = uy0 / ul
  const uz = uz0 / ul
  const rx0 = fy * uz - fz * uy
  const ry0 = fz * ux - fx * uz
  const rz0 = fx * uy - fy * ux
  const kx = fx + (cos(ROLL) * rx0 + sin(ROLL) * ux) * sx + (-sin(ROLL) * rx0 + cos(ROLL) * ux) * sy
  const ky = fy + (cos(ROLL) * ry0 + sin(ROLL) * uy) * sx + (-sin(ROLL) * ry0 + cos(ROLL) * uy) * sy
  const kz = fz + (cos(ROLL) * rz0 + sin(ROLL) * uz) * sx + (-sin(ROLL) * rz0 + cos(ROLL) * uz) * sy
  const kl = max(sqrt(kx * kx + ky * ky + kz * kz), 0.0001)
  return vec4(kx / kl, ky / kl, kz / kl, 0)
}
// Smooth noise in space.
const noise3 = (x: number, y: number, z: number) => {
  const ix = floor(x)
  const iy = floor(y)
  const iz = floor(z)
  const fx = fract(x)
  const fy = fract(y)
  const fz = fract(z)
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const uz = fz * fz * (3 - 2 * fz)
  const a = mix(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), ux)
  const b = mix(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), ux)
  const c = mix(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), ux)
  const d = mix(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), ux)
  return mix(mix(a, b, uy), mix(c, d, uy), uz)
}
// Smooth noise over the ground, half the work of the one in space; `seed` keeps each use apart.
const noise2 = (x: number, y: number, seed: number) => {
  const ix = floor(x)
  const iy = floor(y)
  const fx = fract(x)
  const fy = fract(y)
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const k = ix * 17.17 + iy * 131.3 + seed * 1117.7
  const a = mix(hash(k), hash(k + 17.17), ux)
  const b = mix(hash(k + 131.3), hash(k + 148.47), ux)
  return mix(a, b, uy)
}

// Where a storm's track has taken it, s degrees along from where it set off (degrees): longitude and latitude.
const trackAt = (lon0: number, lat0: number, hem: number, th0: number, k: number, s: number) => {
  const latD = lat0 + (hem * (cos(th0 - k * s) - cos(th0))) / k
  const lonD = lon0 + (sin(th0) - sin(th0 - k * s)) / k / cos(((lat0 + latD) * PI) / 360)
  return vec2(lonD, latD)
}
// How much of the world map is land at a place (degrees), read as the view reads it (keep in step with the mod's
// LAND, which tools/landmask.mjs draws from the same map).
const shoreAt = (lonD: number, latD: number) => {
  const t = scene.sample(vec2(mod(lonD + 180, 360) / 480, clamp(((latD * PI) / 180 - SOUTH) / (NORTH - SOUTH), 0.001, 0.999)))
  return max(smoothstep(0.07, 0.12, t.b), smoothstep(0.15, 0.3, t.r))
}
// Storm `which` (0, the typhoon; 1, the other) from the session's number, `T` seconds of the Earth's time into the
// session: where it is now (longitude and latitude, radians), how strong (up to 0.6 to 1: the eye opens from about
// 0.7; less while it forms and as it dies, and over land) and how large (0.8 to 1.3; smaller while it forms and dies).
// Its track bends poleward and then east, as storms recurve round the subtropical high: it sets off toward the west,
// a little poleward (150 to 175 degrees from east, mirrored in the south), its heading turning 0.7 to 4 degrees for
// each degree it goes (some barely turn), over 20 to 32 degrees in a life. The first storm of each kind is where it
// always was at the start; the next ones are drawn afresh: typhoons east of the Philippines (128-146 E, 9-18 N), the
// other in any of the season's four seas.
const storm = (seed: number, which: number, T: number) => {
  const south = seed > 127.5 ? 1 : 0
  const r7 = seed - 128 * south
  const ph = T / (which < 0.5 ? LIFE0 : LIFE1) + 0.3
  const g = floor(ph)
  const f = ph - g
  const first = g < 0.5 ? 1 : 0
  const w = which * 0.5
  const j1 = fract(r7 * 0.618034 + g * 0.381966 + w)
  const j2 = fract(r7 * 0.754878 + g * 0.244949 + w)
  const j3 = fract(r7 * 0.56984 + g * 0.162278 + w)
  const j4 = fract(r7 * 0.414214 + g * 0.472136 + w)
  const j5 = fract(r7 * 0.732051 + g * 0.828427 + w)
  const j6 = fract(r7 * 0.236068 + g * 0.645751 + w)
  const j7 = fract(r7 * 0.645751 + g * 0.302776 + w)
  const j8 = fract(r7 * 0.162278 + g * 0.732051 + w)
  // (the first ones as they always were, from the number alone)
  const k1 = first > 0.5 ? fract(r7 * 0.618034) : j1
  const k2 = first > 0.5 ? fract(r7 * 0.754878) : j2
  const k3 = first > 0.5 ? fract(r7 * 0.56984) : j3
  const k4 = first > 0.5 ? fract(r7 * 0.414214) : j4
  const b = BASINS.at(south * 4 + (first > 0.5 ? mod(r7, 4) : floor(j8 * 4)))
  const lon0 = which < 0.5 ? (first > 0.5 ? (south > 0.5 ? 122.5 : 125.5) + 2.5 * k2 : 128 + 18 * k2) : b.x + (k4 - 0.5) * 8
  const lat0 = which < 0.5 ? (first > 0.5 ? (south > 0.5 ? 17 + 3 * k1 : 20 + 4 * k1) : 9 + 9 * k1) : b.y + (k3 - 0.5) * 5
  const strong = which < 0.5 ? 0.75 + 0.25 * k3 : 0.6 + 0.4 * k1
  const large = which < 0.5 ? 1 + 0.3 * k4 : 0.8 + 0.4 * k2
  // along its track: how far it has gone (degrees) from where it was at the start or was born
  const hem = lat0 > 0 ? 1 : -1
  const th0 = ((150 + 25 * j5) * PI) / 180
  const k = (0.7 + 3.3 * j6) * (PI / 180)
  const s = (20 + 12 * j7) * (f - 0.3 * first)
  const p = trackAt(lon0, lat0, hem, th0, k, s)
  // how much of the last two degrees of its track (about twenty minutes) lay over land: ashore it loses its warm sea,
  // fills its eye and frays; out over the sea again it slowly gathers itself
  let ashore = 0
  for (const m of range(4)) {
    const q = trackAt(lon0, lat0, hem, th0, k, s - 0.75 * m)
    ashore = ashore + shoreAt(q.x - 0.3, q.y - 0.3) + shoreAt(q.x + 0.3, q.y - 0.3) + shoreAt(q.x - 0.3, q.y + 0.3) + shoreAt(q.x + 0.3, q.y + 0.3)
  }
  const land = ashore / 16
  // it deepens in its first sixth and fades in its last third
  const live = smoothstep(0, 0.15, f) * smoothstep(1, 0.7, f)
  return vec4((p.x * PI) / 180, (p.y * PI) / 180, strong * live * (1 - 0.8 * land), large * (0.5 + 0.5 * live) * (1 - 0.2 * land))
}
// The same storm as the view reads it, worked out once a frame: its centre on the Earth (unit length) and how strong
// (`part` 0), or its east (x, y) with how large and which way it turns, 1 counterclockwise (north) or -1 (`part` 1).
const stormTexel = (seed: number, which: number, part: number, T: number) => {
  const s = storm(seed, which, T)
  return part < 0.5
    ? vec4(cos(s.y) * cos(s.x), cos(s.y) * sin(s.x), sin(s.y), s.z)
    : vec4(-sin(s.x), cos(s.x), s.w, s.y > 0 ? 1 : -1)
}
// A storm `s` seen at the point Q of the ground (unit length), the ground's own wisps `w1`, `w2` breaking it up, the
// moon across the ground there (east, north): how much cloud it lays there; how much of the ordinary clouds it leaves
// (the air sinks round it, clearing a ring); how much of it towers (for the lightning); and how brightly the moon lights
// the inner face of the eyewall there. Counterclockwise in the north, clockwise in the south.
const cyclone = (Qx: number, Qy: number, Qz: number, c: vec4, e: vec4, w1: number, w2: number, me: number, mn: number) => {
  // across the ground from the centre: east, and north (the centre crossed with its east)
  const u = Qx * e.x + Qy * e.y
  const v = -Qx * c.z * e.y + Qy * c.z * e.x + Qz * (c.x * e.y - c.y * e.x)
  const front = Qx * c.x + Qy * c.y + Qz * c.z
  const r = front > 0 ? max(sqrt(u * u + v * v), 0.00005) : 9
  const hem = e.w
  const strong = c.w
  // the eye about 20 km across, the dense overcast round it about 140 km, the bands out to about 550 km
  const eye = 0.0032 * (1.25 - 0.35 * strong)
  const rc = 0.022 * e.z
  const rb = 0.085 * e.z
  const th = atan(v, u) - hem * time * STORM_SPIN
  const psi = th + hem * WIND * log(r / eye)
  // how thick the cloud is, thinning outward: solid over the core, and beyond it two rain bands winding out of it,
  // broken by the ground's wisps
  const arm = 0.5 + 0.5 * cos(2 * psi + 0.9 * (w1 - 0.5))
  const env = smoothstep(rb, 0, r)
  const spiral = mix(1, smoothstep(0.52, 0.92, arm + 0.2 * (w2 - 0.5)), smoothstep(0.45 * rc, 1.2 * rc, r))
  const thick = clamp(env * 1.5, 0, 1) * spiral
  // the eye: open in a strong storm, ringed by its wall; filled with low cloud in a weaker one
  const opened = smoothstep(0.66, 0.86, strong)
  const hole = mix(1, mix(0.15, 1, smoothstep(eye * 0.6, eye * 1.3, r)), opened)
  const wall = smoothstep(eye * 1.1, 0, abs(r - 1.75 * eye)) * opened
  // a thin veil of cirrus spread over it all, frayed
  const veil = smoothstep(1.25 * rb, 0.5 * rb, r) * (0.06 + 0.2 * arm)
  // (a storm being born or dying is there only in part)
  const live = smoothstep(0.05, 0.4, strong)
  const cover = max(thick * (0.75 + 0.25 * w1), veil) * hole * live
  const keep = 1 - 0.85 * smoothstep(1.35 * rb, 0.95 * rb, r) * live
  // the inner face of the wall that looks toward the moon (the far side from it)
  const face = clamp(-(u * me + v * mn) / r, 0, 1)
  return vec4(cover, keep, thick * hole * live, wall * face)
}

// One layer of grains of light on cells `cs` across (ground units), a pixel being `pix` there: a point in each cell,
// lit with a chance `chance`; how much of it falls on this pixel, and how bright it is.
const grains = (gx: number, gy: number, cs: number, pix: number, chance: number, layer: number) => {
  const ix = floor(gx / cs)
  const iy = floor(gy / cs)
  const hh = hash(mod(ix, 2048) * 12.9898 + mod(iy, 2048) * 78.233 + layer * 37.71)
  const ox = (ix + 0.15 + 0.7 * hash(hh * 7.1 + 1.3)) * cs
  const oy = (iy + 0.15 + 0.7 * hash(hh * 3.3 + 2.9)) * cs
  const ddx = (gx - ox) / pix
  const ddy = (gy - oy) / pix
  const on = hash(hh * 5.7) < chance ? 1 : 0
  const bright = 0.35 + 0.65 * pow(hash(hh * 9.1), 2)
  // the brighter points a little larger
  return on * exp(-(ddx * ddx + ddy * ddy) / (0.55 + 1.2 * bright * bright)) * bright
}

// Clouds over the whole Earth, a longitude-latitude map about 31 km a texel, worked out once at the start (so they
// cost nothing a frame after): long fronts in the middle latitudes, clusters of storm cells over the tropics, broken
// fields elsewhere, about a third of the sky. Read at the level of detail a pixel covers, so far off they soften
// instead of shimmering; close by the view breaks them further into cells and wisps.
const clouds: Buffer = buffer({ size: [1280, 640], filter: 'mipmap', once: true }, p => {
  // (the pattern turned so the opening pass finds clouds over the South China Sea and the Pacific, Taiwan clear)
  const lon = (p.uv.x - 0.5) * 2 * PI + 2.67
  const lat = (p.uv.y - 0.5) * PI
  const x = cos(lat) * cos(lon)
  const y = cos(lat) * sin(lon)
  const z = sin(lat)
  const t = 0
  // the middle latitudes squeezed north-south, so their clouds run east-west in fronts
  const mid = smoothstep(0.35, 0.7, abs(lat)) * smoothstep(1.3, 1.0, abs(lat))
  const zs = z * (1 + 1.6 * mid)
  const w1 = noise3(x * 1.7 + 5.2, y * 1.7, zs * 1.7 + t) - 0.5
  const w2 = noise3(x * 1.7, y * 1.7 + 1.7 - t, zs * 1.7) - 0.5
  const ax = x + w1 * 0.55
  const ay = y + w2 * 0.55
  // finer and finer, down to about 80 km (finer than that the map cannot hold)
  const n =
    noise3(ax * 3 + t, ay * 3, zs * 3) * 0.43 +
    noise3(ax * 7, ay * 7 - t, zs * 7) * 0.26 +
    noise3(ax * 16 + t, ay * 16, zs * 16) * 0.16 +
    noise3(ax * 36, ay * 36 + t, zs * 36) * 0.09 +
    noise3(ax * 80 + 1.3, ay * 80, zs * 80) * 0.06
  // storm cells over the tropics: round towers in clusters
  const trop = exp(-(lat * lat) / 0.06)
  const cell = smoothstep(0.55, 0.8, noise3(x * 22 + 3.1, y * 22, z * 22 - t)) * smoothstep(0.45, 0.6, n)
  const belt = 0.535 + 0.06 * exp(-((abs(lat) - 0.4) * (abs(lat) - 0.4)) / 0.02) - 0.05 * mid - 0.04 * trop + 0.06 * smoothstep(1.1, 1.4, abs(lat))
  const cover = max(smoothstep(belt, belt + 0.14, n), cell * trop)

  // Beside the clouds, on the map as it lies (the clouds' own pattern is turned): the fishing fleets, in bunches
  // about a hundred and fifty kilometres across.
  const glon = (p.uv.x - 0.5) * 2 * PI
  const lonD = (glon * 180) / PI
  const latD = (lat * 180) / PI
  let fleet = 0
  for (const i of range(11)) {
    const f = FLEETS.at(i)
    fleet = max(fleet, smoothstep(0, 1.2, min(min(lonD - f.x, f.y - lonD), min(latD - f.z, f.w - latD))))
  }
  const boats = fleet * smoothstep(0.45, 0.75, noise2(glon * cos(lat) * 40, lat * 40, 2.6))
  return vec4(cover * (0.7 + 0.3 * smoothstep(belt + 0.05, belt + 0.22, n)), boats, smoothstep(belt + 0.08, belt + 0.3, n), 1)
})

// What the station knows from frame to frame, a row of texels worked out once a frame (the picture reads the first
// eight; the rest are the row's own memory):
//   0  where the station is; how much of the moon is lit   1  where it looks; how much of the clouds is shown
//   2  its right; how long ago the ground was clicked       3  its up; how strongly the stick shows
//   4  the moon; whether it is ahead                        5  the sun; the speed
//   6  the moon and the clicked place on the screen         7  the stick's ring and knob on the screen
//   8  how far the speed has carried the station off its plain course (a part of the orbit, an angle of the Earth's
//      turn), the speed and the clouds as eased
//   9  where the press began, whether it holds the stick, for how long
//   10 how far the view is turned now, how strongly the stick shows, how far the press has strayed
//   11 the place last clicked, on the ground, and how long ago   12 where the press is now
//   13 how far the stick's peek turns the view from where the mod aims it
//   14 which of the aurora's palettes shows on this half of the orbit (the picture reads it too)
//   15 the station's way ahead (for the satellites)
//   16 whether the pad is held, how far it turns the view (aside, down), how long ago it was let go
//   17 where the mod aimed the view when the pad was pressed, and where the press began
//   18 how much of the pad's turn still holds the view (1 till the mod's aim arrives), whether that aim has arrived,
//      and how many seconds the speed has carried the Earth on beyond plain time (for the storms' clock)
//   19, 20 the typhoon now (its centre and how strong; its east, how large, which way it turns), 21, 22 the other storm
const rig: Buffer = buffer({ size: [23, 1], float: 32, filter: 'nearest' }, p => {
  const i = p.cell.x
  const s7 = rig.at(vec2(7, 0))
  const s8 = rig.at(vec2(8, 0))
  const s9 = rig.at(vec2(9, 0))
  const s10 = rig.at(vec2(10, 0))
  const s11 = rig.at(vec2(11, 0))
  const s12 = rig.at(vec2(12, 0))
  const s13 = rig.at(vec2(13, 0))
  const s16 = rig.at(vec2(16, 0))
  const s17 = rig.at(vec2(17, 0))
  const s18 = rig.at(vec2(18, 0))

  // The speed and the clouds ease toward what the mod asks; the speed carries the station on along its orbit and
  // turns the Earth under it as much faster.
  const rateS = first ? sky.rate : s8.z + (sky.rate - s8.z) * (1 - exp(-dt * EASE))
  const cloudK = floor(sky.cloud + 0.5)
  const seed = floor(cloudK / 4)
  const cloudOn = mod(cloudK, 2)
  const cloudS = first ? cloudOn : s8.w + (cloudOn - s8.w) * (1 - exp(-dt * 2))
  const du = first ? 0 : fract(s8.x + (dt * (rateS - 1)) / PERIOD)
  const de = first ? 0 : mod(s8.y + dt * (rateS - 1) * SPIN, 2 * PI)
  // the seconds the speed has carried the Earth beyond plain time, unwrapped (the storms' clock is the time and this)
  const ahead = first ? 0 : s18.z + dt * (rateS - 1)

  // The press: one that starts on the bare backdrop takes the stick until it lifts; one over the app is the app's.
  let held = 0
  let atX = 0
  let atY = 0
  let fresh = 0
  let fx0 = 0
  let fy0 = 0
  let fover = 1
  for (const q of pointers) {
    if (q.down > 0.5 && q.gone < 0.0001) {
      held = 1
      atX = q.at.x
      atY = q.at.y
    }
    if (q.down > 0.5 && q.age < 0.0001) {
      fresh = 1
      fx0 = q.at.x
      fy0 = q.at.y
      fover = q.over
    }
  }
  const begin = fresh > 0.5 && fover < 0.5 ? 1 : 0
  const was = first ? 0 : s9.z
  const hold = begin > 0.5 ? 1 : was > 0.5 && held > 0.5 ? 1 : 0
  const ox0 = begin > 0.5 ? fx0 : s9.x
  const oy0 = begin > 0.5 ? fy0 : s9.y
  const curX = begin > 0.5 ? fx0 : held > 0.5 && hold > 0.5 ? atX : s12.x
  const curY = begin > 0.5 ? fy0 : held > 0.5 && hold > 0.5 ? atY : s12.y
  const ddx = curX - ox0
  const ddy = curY - oy0
  const dlen = sqrt(ddx * ddx + ddy * ddy)
  const holdT = begin > 0.5 ? 0 : hold > 0.5 ? s9.w + dt : s9.w
  const stray = begin > 0.5 ? 0 : hold > 0.5 ? max(s10.w, dlen) : s10.w
  // a press that lifts where it went down, soon, is a click on the ground
  const tap = was > 0.5 && hold < 0.5 && stray < DEAD && holdT < 0.8 ? 1 : 0
  // the stick past its dead zone, as far as its reach
  const reach = clamp((dlen - DEAD) / (STICK - DEAD), 0, 1) * hold
  const ux0 = ddx / max(dlen, 0.001)
  const uy0 = ddy / max(dlen, 0.001)
  // Where the mod has the view aimed (a double click turns it, a button looks ahead again).
  const aimYaw = (sky.yaw * PI) / 180
  const aimPit = clamp((sky.pitch * PI) / 180, LOOK_UP - PITCH, LOOK_DOWN - PITCH)
  // The stick peeks aside from there as fast as it is pushed; let go, the peek eases away, so the view rests where the
  // mod reckons it is, and the place it names is the place ringed.
  const settle = 1 - exp(-dt * SETTLE)
  const peekYaw = first ? 0 : hold > 0.5 ? s13.x + ux0 * reach * TURN_X * dt : s13.x * (1 - settle)
  const peekPit0 = first ? 0 : hold > 0.5 ? s13.y - uy0 * reach * TURN_Y * dt : s13.y * (1 - settle)
  const peekPit = clamp(peekPit0, LOOK_UP - PITCH - aimPit, LOOK_DOWN - PITCH - aimPit)
  // The pad: held, the view turns as far as it is dragged (right, right; down, down: y points up here), from where the
  // mod aimed it when pressed; let go, it stays there, and once the mod's new aim (the pad's own reckoning of the same
  // drag) arrives, what is left between the two eases away.
  const boxW = max((composer.z - composer.x) * size.x, 200)
  const bandLo = composer.w * size.y
  const padBegin =
    fresh > 0.5 && fover > 0.5 && fy0 > bandLo && fy0 < bandLo + PAD_BAND && fx0 > composer.x * size.x - 24 && fx0 < composer.z * size.x + 24 ? 1 : 0
  const padWas = first ? 0 : s16.x
  const padHold = padBegin > 0.5 ? 1 : padWas > 0.5 && held > 0.5 ? 1 : 0
  const pAimY = padBegin > 0.5 ? aimYaw : s17.x
  const pAimP = padBegin > 0.5 ? aimPit : s17.y
  const pox = padBegin > 0.5 ? fx0 : s17.z
  const poy = padBegin > 0.5 ? fy0 : s17.w
  const perPt = PAD_TURN / boxW
  const liveYaw = (atX - pox) * perPt
  const livePit = clamp(pAimP - (atY - poy) * perPt, PAD_LO, PAD_HI) - pAimP
  const padYaw = first ? 0 : padBegin > 0.5 ? 0 : padHold > 0.5 ? liveYaw : s16.y
  const padPit = first ? 0 : padBegin > 0.5 ? 0 : padHold > 0.5 ? livePit : s16.z
  const sinceLift = first ? 99 : padHold > 0.5 ? 0 : padWas > 0.5 ? 0 : min(s16.w + dt, 99)
  const ay0 = aimYaw - pAimY
  const aDiff = ay0 > PI ? ay0 - 2 * PI : ay0 < -PI ? ay0 + 2 * PI : ay0
  const moved = abs(aDiff) > 0.002 || abs(aimPit - pAimP) > 0.002 ? 1 : 0
  const arrived = padBegin > 0.5 || padHold > 0.5 ? 0 : s18.y > 0.5 || moved > 0.5 ? 1 : 0
  const padW0 = first ? 0 : padBegin > 0.5 || padHold > 0.5 ? 1 : arrived > 0.5 || sinceLift > PAD_WAIT ? s18.x * exp(-dt * PAD_SETTLE) : s18.x
  const padW = padW0 < 0.001 ? 0 : padW0
  // the view the pad left, less where the mod aims it now, as much as still holds
  const dY0 = pAimY + padYaw - aimYaw
  const dY = dY0 > PI ? dY0 - 2 * PI : dY0 < -PI ? dY0 + 2 * PI : dY0
  const padOffY = padW * dY
  const padOffP = padW * (pAimP + padPit - aimPit)
  const tYaw = aimYaw + peekYaw + padOffY
  const tPit = aimPit + peekPit + padOffP
  const ease = 1 - exp(-dt * (hold > 0.5 || padHold > 0.5 ? 8 : 3))
  // the short way round to where it is going, within a turn of ahead; at rest where it is aimed
  const yd0 = tYaw - s10.x
  const yd = yd0 > PI ? yd0 - 2 * PI : yd0 < -PI ? yd0 + 2 * PI : yd0
  const yawE = first ? aimYaw : abs(yd) < 0.0005 ? s10.x + yd : s10.x + yd * ease
  const yawO = yawE > PI ? yawE - 2 * PI : yawE < -PI ? yawE + 2 * PI : yawE
  const pd = tPit - s10.y
  const pitO = first ? aimPit : abs(pd) < 0.0005 ? tPit : s10.y + pd * ease
  const ringA = first ? 0 : s10.z + ((hold > 0.5 && stray > DEAD ? 1 : 0) - s10.z) * (1 - exp(-dt * 10))
  const ringX = hold > 0.5 ? ox0 : s7.x
  const ringY = hold > 0.5 ? oy0 : s7.y
  const back = 1 - exp(-dt * 10)
  const knobX = hold > 0.5 ? ox0 + ux0 * min(dlen, STICK) : s7.z + (s7.x - s7.z) * back
  const knobY = hold > 0.5 ? oy0 + uy0 * min(dlen, STICK) : s7.w + (s7.y - s7.w) * back

  // The moon and the sun; how much of the moon is lit tonight (0 new, 1 full).
  const Mx = cos(sky.mlat) * cos(sky.mlon)
  const My = cos(sky.mlat) * sin(sky.mlon)
  const Mz = sin(sky.mlat)
  const Sx = cos(sky.slat) * cos(sky.slon)
  const Sy = cos(sky.slat) * sin(sky.slon)
  const Sz = sin(sky.slat)
  const phase = (1 - (Mx * Sx + My * Sy + Mz * Sz)) * 0.5

  // Where the station is, and which way it goes.
  const u = 2 * PI * (START + time / PERIOD + du)
  const om = NODE - SPIN * time - de
  const ax = cos(om)
  const ay = sin(om)
  const bx = -sin(om) * cos(INC)
  const by = cos(om) * cos(INC)
  const bz = sin(INC)
  const Px = RC * (cos(u) * ax + sin(u) * bx)
  const Py = RC * (cos(u) * ay + sin(u) * by)
  const Pz = RC * sin(u) * bz
  const Vx = -sin(u) * ax + cos(u) * bx
  const Vy = -sin(u) * ay + cos(u) * by
  const Vz = cos(u) * bz
  // Down, ahead, and to the side.
  const nx = -Px / RC
  const ny = -Py / RC
  const nz = -Pz / RC
  const wx = ny * Vz - nz * Vy
  const wy = nz * Vx - nx * Vz
  const wz = nx * Vy - ny * Vx
  // Where the camera looks: aside from ahead, then down, as far again as the stick turns it.
  const yaw = YAW + yawO
  const pitch = PITCH + pitO
  const hx = cos(yaw) * Vx + sin(yaw) * wx
  const hy = cos(yaw) * Vy + sin(yaw) * wy
  const hz = cos(yaw) * Vz + sin(yaw) * wz
  const fx = cos(pitch) * hx + sin(pitch) * nx
  const fy = cos(pitch) * hy + sin(pitch) * ny
  const fz = cos(pitch) * hz + sin(pitch) * nz
  // Up is away from the Earth, square to the view; right completes the frame; then the picture leans.
  const k0 = -(nx * fx + ny * fy + nz * fz)
  let ux = -nx - fx * k0
  let uy = -ny - fy * k0
  let uz = -nz - fz * k0
  const ul = max(sqrt(ux * ux + uy * uy + uz * uz), 0.0001)
  ux = ux / ul
  uy = uy / ul
  uz = uz / ul
  const rx0 = fy * uz - fz * uy
  const ry0 = fz * ux - fx * uz
  const rz0 = fx * uy - fy * ux
  const rx = cos(ROLL) * rx0 + sin(ROLL) * ux
  const ry = cos(ROLL) * ry0 + sin(ROLL) * uy
  const rz = cos(ROLL) * rz0 + sin(ROLL) * uz
  const qx = -sin(ROLL) * rx0 + cos(ROLL) * ux
  const qy = -sin(ROLL) * ry0 + cos(ROLL) * uy
  const qz = -sin(ROLL) * rz0 + cos(ROLL) * uz

  // The click: the ground under where the press lifted, as seen where the mod has the view aimed, held there as the
  // ground streams by.
  const csx = (curX / size.x - 0.5) * 2 * FOV * WIDE
  const csy = (curY / size.y - 0.5) * 2 * FOV
  const k = ray(YAW + aimYaw, PITCH + aimPit, csx, csy, Vx, Vy, Vz, wx, wy, wz, nx, ny, nz)
  const kx = k.x
  const ky = k.y
  const kz = k.z
  const kb = Px * kx + Py * ky + Pz * kz
  const kd = kb * kb - (RC * RC - 1)
  const kt = -kb - sqrt(max(kd, 0))
  const struck = tap > 0.5 && kd > 0 && kb < 0 ? 1 : 0
  const Qx = struck > 0.5 ? Px + kt * kx : s11.x
  const Qy = struck > 0.5 ? Py + kt * ky : s11.y
  const Qz = struck > 0.5 ? Pz + kt * kz : s11.z
  const age = first ? 99 : struck > 0.5 ? 0 : min(s11.w + dt, 99)
  // where it is on the screen now, if it faces the station and lies ahead
  const vx = Qx - Px
  const vy = Qy - Py
  const vz = Qz - Pz
  const vf = vx * fx + vy * fy + vz * fz
  const seen = vf > 0.001 && Qx * Px + Qy * Py + Qz * Pz > 1 ? 1 : 0
  const pingX = ((vx * rx + vy * ry + vz * rz) / max(vf, 0.001) / (2 * FOV * WIDE) + 0.5) * size.x
  const pingY = ((vx * qx + vy * qy + vz * qz) / max(vf, 0.001) / (2 * FOV) + 0.5) * size.y
  // the moon on the screen, as the view's tangents
  const mf = Mx * fx + My * fy + Mz * fz
  const smx = (Mx * rx + My * ry + Mz * rz) / max(mf, 0.001)
  const smy = (Mx * qx + My * qy + Mz * qz) / max(mf, 0.001)

  if (i < 0.5) {
    return vec4(Px, Py, Pz, phase)
  }
  if (i < 1.5) {
    return vec4(fx, fy, fz, cloudS)
  }
  if (i < 2.5) {
    return vec4(rx, ry, rz, seen > 0.5 ? age : 99)
  }
  if (i < 3.5) {
    return vec4(qx, qy, qz, ringA)
  }
  if (i < 4.5) {
    return vec4(Mx, My, Mz, mf > 0.05 ? 1 : 0)
  }
  if (i < 5.5) {
    return vec4(Sx, Sy, Sz, rateS)
  }
  if (i < 6.5) {
    return vec4(smx, smy, pingX, pingY)
  }
  if (i < 7.5) {
    return vec4(ringX, ringY, knobX, knobY)
  }
  if (i < 8.5) {
    return vec4(du, de, rateS, cloudS)
  }
  if (i < 9.5) {
    return vec4(ox0, oy0, hold, holdT)
  }
  if (i < 10.5) {
    return vec4(yawO, pitO, ringA, stray)
  }
  if (i < 11.5) {
    return vec4(Qx, Qy, Qz, age)
  }
  if (i < 12.5) {
    return vec4(curX, curY, 0, 1)
  }
  if (i < 13.5) {
    return vec4(peekYaw, peekPit, 0, 1)
  }
  if (i > 15.5) {
    if (i < 16.5) {
      return vec4(padHold, padYaw, padPit, sinceLift)
    }
    if (i < 17.5) {
      return vec4(pAimY, pAimP, pox, poy)
    }
    if (i < 18.5) {
      return vec4(padW, arrived, ahead, 1)
    }
    return stormTexel(seed, i > 20.5 ? 1 : 0, mod(i - 19, 2), time + ahead)
  }
  // a new palette each time the station crosses the equator, toward the next pole's aurora
  if (i < 14.5) {
    return vec4(floor(hash(floor(u / PI) * 1.37 + NODE * 7.1) * 3.999), 0, 0, 1)
  }
  return vec4(Vx, Vy, Vz, 0)
})

// The aurora over the window, coarser than the picture (it is soft): its curtains stand on the ovals from 100 to
// 300 km up, below the station, green at their lower edge and the palette's last colours at their top; each sight
// line finds where it crosses them on its way down through that layer, and, past the limb, on its way out again.
const aurora: Buffer = buffer({ size: [256, 160], float: 16, filter: 'linear' }, p => {
  const c0 = rig.at(vec2(0, 0))
  const c1 = rig.at(vec2(1, 0))
  const c2 = rig.at(vec2(2, 0))
  const c3 = rig.at(vec2(3, 0))
  const pal = rig.at(vec2(14, 0)).x
  const g3 = pal > 2.5 ? 1 : 0
  const a0 = AU0.at(pal)
  const a1 = AU1.at(pal)
  const a2 = AU2.at(pal)
  const a3 = AU3.at(pal)
  const sx = (p.uv.x - 0.5) * 2 * FOV * WIDE
  const sy = (p.uv.y - 0.5) * 2 * FOV
  let dx = c1.x + c2.x * sx + c3.x * sy
  let dy = c1.y + c2.y * sx + c3.y * sy
  let dz = c1.z + c2.z * sx + c3.z * sy
  const dl = sqrt(dx * dx + dy * dy + dz * dz)
  dx = dx / dl
  dy = dy / dl
  dz = dz / dl
  const b = c0.x * dx + c0.y * dy + c0.z * dz
  // the layer's top (300 km) and bottom (100 km), and the ground
  const dTop = b * b - (RC * RC - AT * AT)
  const dBot = b * b - (RC * RC - AB * AB)
  const dGround = b * b - (RC * RC - 1)
  const seen = dTop > 0 && b < 0 ? 1 : 0
  // on the way down, from the top to the bottom or to the nearest point; past that, up and out again (behind the
  // Earth, nothing)
  const tTop = -b - sqrt(max(dTop, 0))
  const tLow = dBot > 0 ? -b - sqrt(dBot) : -b
  const tUp = dBot > 0 ? -b + sqrt(dBot) : -b
  const tOut = -b + sqrt(max(dTop, 0))
  // how many degrees of the Earth a texel spans, as far off as the curtains stand
  const span = ((2 * FOV) / 160) * 57.3
  const down = curtain(c0.x, c0.y, c0.z, dx, dy, dz, tTop, tLow, span * (tTop + tLow) * 0.5)
  const up = curtain(c0.x, c0.y, c0.z, dx, dy, dz, tUp, tOut, span * (tUp + tOut) * 0.5)
  const behind = dGround > 0 ? 0 : 1
  const wd = down.x * seen * 0.4
  const wu = up.x * seen * behind * 0.4
  const td = 0.3 - 0.75 * sqrt(down.y) + (0.6 * down.z) / PI + 0.002 * time
  const tu = 0.3 - 0.75 * sqrt(up.y) + (0.6 * up.z) / PI + 0.002 * time
  const r =
    wd * (grad(down.y, a0.x, a1.x, a2.x, a3.x) + g3 * (0.82 * lane(td) + 0.18)) +
    wu * (grad(up.y, a0.x, a1.x, a2.x, a3.x) + g3 * (0.82 * lane(tu) + 0.18))
  const g =
    wd * (grad(down.y, a0.y, a1.y, a2.y, a3.y) + g3 * (0.82 * lane(td + 0.6667) + 0.18)) +
    wu * (grad(up.y, a0.y, a1.y, a2.y, a3.y) + g3 * (0.82 * lane(tu + 0.6667) + 0.18))
  const bl =
    wd * (grad(down.y, a0.z, a1.z, a2.z, a3.z) + g3 * (0.82 * lane(td + 0.3333) + 0.18)) +
    wu * (grad(up.y, a0.z, a1.z, a2.z, a3.z) + g3 * (0.82 * lane(tu + 0.3333) + 0.18))
  return vec4(r, g, bl, 1)
})

const view = picture(p => {
  const c0 = rig.at(vec2(0, 0))
  const c1 = rig.at(vec2(1, 0))
  const c2 = rig.at(vec2(2, 0))
  const c3 = rig.at(vec2(3, 0))
  const c4 = rig.at(vec2(4, 0))
  const c5 = rig.at(vec2(5, 0))
  const c6 = rig.at(vec2(6, 0))
  const c7 = rig.at(vec2(7, 0))
  const s19 = rig.at(vec2(19, 0))
  const s20 = rig.at(vec2(20, 0))
  const s21 = rig.at(vec2(21, 0))
  const s22 = rig.at(vec2(22, 0))
  const Px = c0.x
  const Py = c0.y
  const Pz = c0.z
  const phase = c0.w
  const fx = c1.x
  const fy = c1.y
  const fz = c1.z
  const shown = c1.w
  const rx = c2.x
  const ry = c2.y
  const rz = c2.z
  const pingAge = c2.w
  const qx = c3.x
  const qy = c3.y
  const qz = c3.z
  const ringA = c3.w
  const Mx = c4.x
  const My = c4.y
  const Mz = c4.z
  const ahead = c4.w
  const Sx = c5.x
  const Sy = c5.y
  const Sz = c5.z
  const rateS = c5.w

  // This pixel's ray.
  const sx = (p.point.x / size.x - 0.5) * 2 * FOV * WIDE
  const sy = (p.point.y / size.y - 0.5) * 2 * FOV
  let dx = fx + rx * sx + qx * sy
  let dy = fy + ry * sx + qy * sy
  let dz = fz + rz * sx + qz * sy
  const dl = sqrt(dx * dx + dy * dy + dz * dz)
  dx = dx / dl
  dy = dy / dl
  dz = dz / dl

  // The Earth.
  const b = Px * dx + Py * dy + Pz * dz
  const c = RC * RC - 1
  const disc = b * b - c
  const hit = disc > 0 && b < 0 ? 1 : 0
  const t = -b - sqrt(max(disc, 0))
  const Qx = Px + t * dx
  const Qy = Py + t * dy
  const Qz = Pz + t * dz

  let r = 0
  let g = 0
  let bl = 0

  if (hit > 0.5) {
    const lat = atan(Qz, sqrt(Qx * Qx + Qy * Qy))
    const lon = atan(Qy, Qx)
    const lonD = (lon * 180) / PI
    const latD = (lat * 180) / PI
    // The world map, or Taiwan's finer one beside it where this place is in it (its edges lie out at sea).
    const inTw = min(min(min(lonD - TW.lon0, TW.lon1 - lonD), min(latD - TW.lat0, TW.lat1 - latD)), lonD - latD - TW.cut) > 0.06 ? 1 : 0
    const mapX = mix((lonD + 180) / 480, 0.75 + (lonD - TW.lon0) / 12, inTw)
    const mapY = mix((lat - SOUTH) / (NORTH - SOUTH), 1 - ((TW.lat1 - latD) * 300) / 1400, inTw)
    const tex = scene.sample(vec2(mapX, clamp(mapY, 0.001, 0.999)))
    const tw = inTw
    const tr = tex.r
    const tg = tex.g
    const tb = tex.b
    const L = clamp((tr - 0.06) / 0.94, 0, 1)
    const land = max(smoothstep(0.07, 0.12, tb), smoothstep(0.15, 0.3, tr))
    // How bright the ground is by day (forest, grass, desert or snow), where no light covers it.
    const ground = smoothstep(0.08, 0.19, tg) * (1 - smoothstep(0.12, 0.3, tr))

    // Light from above: the moon as bright as its phase, and a faint light from the north-west (stars and airglow)
    // so the land keeps some shape even with no moon.
    const mu = -(Qx * dx + Qy * dy + Qz * dz)
    const md = Qx * Mx + Qy * My + Qz * Mz
    const moon = max(md, 0) * phase
    const ex = -sin(lon)
    const ey = cos(lon)
    const nx0 = -sin(lat) * cos(lon)
    const ny0 = -sin(lat) * sin(lon)
    const nz0 = cos(lat)
    const me = Mx * ex + My * ey
    const mn = Mx * nx0 + My * ny0 + Mz * nz0
    // The lie of the land: a ridged noise for hills and mountains, stronger on bright ground (deserts, snow) and in
    // Taiwan's dark mountains, lit by the moon and by the faint north-west light.
    const gx = lon * cos(lat)
    const gy = lat
    // How much ground one pixel covers (in Earth radii): detail finer than that fades out, so nothing far off
    // shimmers as it streams past; sped up, the ground slides further each frame, and blurs as much.
    const pix = max(((t * 2 * FOV) / size.y / max(mu, 0.12)) * p.px, rateS * 0.00002)
    const d110 = 1 - smoothstep(0.25, 0.8, pix * 110)
    const d220 = 1 - smoothstep(0.25, 0.8, pix * 220)
    const d350 = 1 - smoothstep(0.25, 0.8, pix * 350)
    const d600 = 1 - smoothstep(0.25, 0.8, pix * 600)
    // The light's way across the ground: the moon's where it is up, else the north-west.
    const mh = sqrt(me * me + mn * mn)
    const up = smoothstep(0, 0.15, md * phase)
    const lx = mix(-0.7, me / max(mh, 0.0001), up)
    const ly = mix(0.7, mn / max(mh, 0.0001), up)
    const h0 = 1 - abs(2 * noise2(gx * 220, gy * 220, 3.3) - 1)
    // a finer noise: smaller ridges here, towns further down
    const t600 = mix(0.5, noise2(gx * 600, gy * 600, 1.7), d600)
    const he = 0.0011
    // how the ground rises toward the light: a slope facing it is brighter, one facing away darker
    const rise = (1 - abs(2 * noise2((gx + lx * he) * 220, (gy + ly * he) * 220, 3.3) - 1) - h0) * 0.6 * d220
    const rug = mix(0.4 + 0.6 * ground, 1 - smoothstep(0.04, 0.25, L), tw)
    const facing = clamp(1 + rise * rug * 2.2, 0.15, 2)
    const lit = moon * facing
    const sky0 = 0.55 * mix(facing, 1, up)
    const albedo = mix(0.12, 0.3, ground) * (0.8 + (0.25 * mix(0.5, h0, d220) + 0.35 * (1 - abs(2 * t600 - 1)) * d600 - 0.25) * rug)
    const light = lit * 1.1 + sky0 * 0.6 + 0.15
    // The sea's glint of moonlight.
    const rfx = 2 * md * Qx - Mx
    const rfy = 2 * md * Qy - My
    const rfz = 2 * md * Qz - Mz

    // Clouds: the map, read as finely as this pixel covers the ground, broken up close by into cells and wisps.
    const clod = clamp(log(pix / 0.00491) / log(2), 0, 10)
    const cmap = clouds.sample(vec2(lon / (2 * PI) + 0.5, lat / PI + 0.5), clod)
    const c1 = mix(0.5, noise2(gx * 110 + time * 0.0004, gy * 110, 5.5), d110)
    // finer folds, from the same noise that strings the lights along roads
    const n2 = noise2(gx * 350, gy * 350, 7.3)
    const c2 = mix(0.5, n2, d350)
    // The nearer storm (they lie thousands of kilometres apart), clearing the ordinary clouds round it.
    const nearA = Qx * s19.x + Qy * s19.y + Qz * s19.z > Qx * s21.x + Qy * s21.y + Qz * s21.z ? 1 : 0
    const st = cyclone(Qx, Qy, Qz, nearA > 0.5 ? s19 : s21, nearA > 0.5 ? s20 : s22, c1, c2, me, mn)
    const base = cmap.x * st.y
    const tower = st.z
    const cloud = max(smoothstep(0.2, 0.6, base * (0.6 + 0.5 * c1 + 0.25 * (c2 - 0.5))), st.x) * shown
    const glint = pow(max(-(rfx * dx + rfy * dy + rfz * dz), 0), 120) * (1 - land) * (1 - cloud) * moon * 1.4
    r = mix(0.003 + moon * 0.02, albedo * light * mix(0.82, 1.05, ground), land) + glint * 0.85
    g = mix(0.007 + moon * 0.03, albedo * light * mix(0.9, 1, ground), land) + glint * 0.9
    bl = mix(0.02 + moon * 0.05, albedo * light * mix(1.05, 0.9, ground), land) + glint
    // the storms' towering tops a little brighter, the eyewall's face toward the moon brighter still
    const cl = (moon * 0.9 + 0.16) * (0.75 + 0.5 * c2) * (1 + 0.8 * tower + 0.12 * cmap.z) + st.w * moon * 0.8
    r = mix(r, cl * 0.62, cloud * 0.92)
    g = mix(g, cl * 0.66, cloud * 0.92)
    bl = mix(bl, cl * 0.76, cloud * 0.92)

    // Lightning, now and then, inside the thicker clouds, more over the tropics: one soft glow at a time in a
    // stretch of sky, swelling and fading in a quarter of a second (never a hard blink), each place glowing again
    // only after half a minute or more (in a storm's bands ten to twenty seconds): one every few seconds somewhere in view.
    const LC = 0.035
    const lcx = floor(gx / LC)
    const lcy = floor(gy / LC)
    const hl = hash(mod(lcx, 512) * 7.7 + mod(lcy, 512) * 91.3 + 0.5)
    // (in a storm's bands and round its eye, most places, and more often)
    const stormy = hl < 0.16 + 0.2 * smoothstep(0.55, 0.2, abs(lat)) + tower ? 1 : 0
    const every = mix(25 + 50 * hash(hl * 3.1), 9 + 12 * hash(hl * 3.1), smoothstep(0.2, 0.7, tower))
    const tt = mod(time + hl * 97, every)
    const turn = floor((time + hl * 97) / every)
    const fcx = (lcx + 0.3 + 0.4 * hash(hl * 5.3 + turn * 0.71)) * LC
    const fcy = (lcy + 0.3 + 0.4 * hash(hl * 2.9 + turn * 1.37)) * LC
    const fd = ((gx - fcx) * (gx - fcx) + (gy - fcy) * (gy - fcy)) / (0.0055 * 0.0055)
    const flash = stormy * smoothstep(0, 0.06, tt) * exp(-tt / 0.1) * (tt < 0.6 ? 1 : 0) * exp(-fd) * smoothstep(0.15, 0.6, cloud)
    r = r + flash * 1.1
    g = g + flash * 1.15
    bl = bl + flash * 1.4

    // The cities: grains a pixel or so across, a few pixels apart wherever the map is lit, more where it is
    // brighter, gathered into towns and strung along roads (two slow noises; in Taiwan the map itself is fine
    // enough); two sizes of grain blend as the ground comes closer.
    const town = smoothstep(0.32, 0.78, t600)
    const road = pow(1 - abs(2 * n2 - 1), 6) * d350
    const gather = mix(0.25 + 1.1 * town + 0.9 * road, 0.55 + 0.7 * town, tw)
    // the edge of a lit patch frayed by the same noises, so no square of the map shows
    const town0 = clamp(L * gather + L * L * 0.8, 0, 0.97) * smoothstep(0.03, 0.12, L + (town - 0.5) * 0.06 + (n2 - 0.5) * 0.04)
    // Out at sea in the fleets' waters, boats in bunches, each lamp a hard white point a few kilometres from the next.
    const boats = cmap.y * (1 - land)
    const chance = max(town0, boats * 0.07)
    const lod = clamp(log((pix * 3) / BASE) / log(2), 0, 10)
    const l0 = floor(lod)
    const cs = BASE * pow(2, l0)
    const grain = mix(grains(gx, gy, cs, pix, chance, l0), grains(gx, gy, cs * 2, pix, chance, l0 + 1), lod - l0)
    const shimmer = 0.9 + 0.1 * sin(time * 0.7 + hash(floor(gx / cs) + floor(gy / cs) * 3.7) * 40)
    // Under a cloud the points blur into a glow.
    const sharp = grain * shimmer * (0.7 + 2.2 * L + 1.5 * boats) * (1 - 0.8 * cloud)
    // far off the points merge into a glow; close by the glow steps back and the points carry the light
    const glow = (pow(L, 1.4) * (0.5 + 0.35 * cloud) + L * 0.06 + boats * 0.012) * mix(0.35, 1, smoothstep(2, 5.5, lod))
    const white = clamp(smoothstep(0.4, 1, L) * 0.85 + grain * 0.3, 0, 1)
    // the boats' lamps a cold white, a touch green, where no town is
    const sea = smoothstep(0.02, 0, L) * smoothstep(0, 0.05, boats)
    r = r + (sharp + glow) * mix(1, 0.78, sea)
    g = g + (sharp + glow) * mix(mix(0.56, 0.86, white), 1, sea)
    bl = bl + (sharp + glow) * mix(mix(0.2, 0.62, white), 0.88, sea)

    // Toward the limb the air glows faintly green, and the moon lights its edge.
    const rim = pow(1 - clamp(mu, 0, 1), 6)
    r = r + rim * (0.03 + 0.05 * moon)
    g = g + rim * (0.12 + 0.08 * moon)
    bl = bl + rim * (0.05 + 0.14 * moon)
  } else {
    // Space: stars, the moon, and the airglow seen edge on over the limb.
    const lon = atan(dy, dx)
    const lat = atan(dz, sqrt(dx * dx + dy * dy))
    // one star at most in each cell, kept clear of the cell's edges and a pixel across, so none flickers as it drifts
    const cx = floor(lon * 120)
    const cy = floor(lat * 120)
    const hs = hash(cx * 7.31 + cy * 113.9)
    const ox = (cx + 0.25 + 0.5 * hash(cx * 3.1 + cy * 7.7)) / 120
    const oy = (cy + 0.25 + 0.5 * hash(cx * 5.3 + cy * 2.9)) / 120
    const sdist = (sqrt((lon - ox) * (lon - ox) * cos(lat) * cos(lat) + (lat - oy) * (lat - oy)) * size.y) / (2 * FOV) / p.px
    const star = (hs > 0.926 ? 1 : 0) * clamp(1.2 - sdist, 0, 1) * (0.25 + 0.75 * pow(hash(hs * 91.7), 2))
    r = star * 0.85
    g = star * 0.88
    bl = star * 0.95

    // The moon, drawn larger than life, its phase from the sun; round on the screen whatever the window's shape.
    const mox = ((sx - c6.x) * size.x) / size.y / WIDE
    const moy = sy - c6.y
    const MR = 0.03
    const er = sqrt(mox * mox + moy * moy) / MR
    const bM = Px * Mx + Py * My + Pz * Mz
    const moonHidden = bM * bM - c > 0 && bM < 0 ? 1 : 0
    const onMoon = smoothstep(1.02, 0.97, er) * ahead * (1 - moonHidden)
    const zz = sqrt(max(1 - er * er, 0))
    const nmx = (mox * rx + moy * qx) / MR - Mx * zz
    const nmy = (mox * ry + moy * qy) / MR - My * zz
    const nmz = (mox * rz + moy * qz) / MR - Mz * zz
    const moonLit = clamp((nmx * Sx + nmy * Sy + nmz * Sz) * 2.5, 0, 1)
    const maria = 0.85 + 0.15 * noise2(nmx * 4 + 3, nmy * 4 + nmz * 2, 9.1)
    const halo = exp(-(er * er) / 9) * 0.06 * phase * ahead * (1 - moonHidden)
    r = mix(r, 0.82 * moonLit * maria + 0.02, onMoon) + halo
    g = mix(g, 0.8 * moonLit * maria + 0.02, onMoon) + halo
    bl = mix(bl, 0.75 * moonLit * maria + 0.025, onMoon) + halo

    // How high over the ground the ray passes: a thin dark-blue shell on the limb, then the green airglow about
    // 95 km up, gold at its lower edge, and a faint red one far above it.
    const lift = sqrt(max(RC * RC - b * b, 0))
    const h = b < 0 ? max(lift - 1, 0) : RC - 1
    const shell = exp(-h / 0.0025) * (0.05 + 0.25 * phase)
    const band = exp(-((h - 0.0149) * (h - 0.0149)) / (0.0019 * 0.0019))
    const low = smoothstep(0.0175, 0.011, h)
    const high = exp(-((h - 0.03) * (h - 0.03)) / (0.008 * 0.008)) * 0.012
    r = r + shell * 0.3 + band * (0.08 + 0.14 * low) + high
    g = g + shell * 0.45 + band * (0.24 + 0.04 * low) + high * 0.25
    bl = bl + shell * 0.9 + band * 0.07 + high * 0.15

  }

  // The aurora, drawn coarser beside the picture (it is soft), over all the rest.
  const au = aurora.sample(p.uv)
  r = r + au.x
  g = g + au.y
  bl = bl + au.z

  // The stick, while it is held: a faint ring where the press began and a knob where it is.
  const rdx = p.point.x - c7.x
  const rdy = p.point.y - c7.y
  const rd = sqrt(rdx * rdx + rdy * rdy)
  const kdx = p.point.x - c7.z
  const kdy = p.point.y - c7.w
  const kd = sqrt(kdx * kdx + kdy * kdy)
  const stick =
    ringA *
    (smoothstep(p.px * 1.5, 0, abs(rd - STICK)) * 0.3 +
      smoothstep(STICK, STICK - 24, rd) * 0.035 +
      smoothstep(11 + p.px, 11 - p.px, kd) * 0.3)
  r = r + stick * 0.72
  g = g + stick * 0.84
  bl = bl + stick
  // The place clicked: a gold ring on the ground that opens, rides along with it, and fades.
  const pdx = p.point.x - c6.z
  const pdy = p.point.y - c6.w
  const pd = sqrt(pdx * pdx + pdy * pdy)
  const pr = 9 + 9 * smoothstep(0, 0.6, pingAge)
  const ping = smoothstep(0, 0.15, pingAge) * smoothstep(5.5, 4, pingAge) * smoothstep(p.px * 1.6, 0, abs(pd - pr)) * 0.75
  r = r + ping
  g = g + ping * 0.78
  bl = bl + ping * 0.4

  // Bright parts ease toward white, keeping their hue.
  const top = max(max(r, g), max(bl, 1))
  return vec4(r / top, g / top, bl / top, 1)
})

// A train of Starlink satellites now and then, newly launched and still close together: two dozen points in a row
// gliding along the sky just over the limb as the sun catches them, a minute in and every four minutes after.
const TRAIN = 24
const trains = shapes(
  { count: TRAIN, cover: 0.05, draw: 'points', blend: 'add' },
  v => {
    const c1 = rig.at(vec2(1, 0))
    const c2 = rig.at(vec2(2, 0))
    const c3 = rig.at(vec2(3, 0))
    const c0 = rig.at(vec2(0, 0))
    const cv = rig.at(vec2(15, 0))
    const k = floor((time - 60) / 240)
    const age = time - 60 - k * 240
    const dur = 30
    const way = hash(k * 3.17 + 0.5) < 0.5 ? 1 : -1
    // along the sky aside from ahead (as the camera turns), a little above the airglow, leaning a little
    const az = YAW + way * (-1.0 + (2.0 * age) / dur) - way * v * 0.013
    const el = -0.29 + 0.07 * hash(k * 1.7 + 0.2) + (az - YAW) * 0.1 * (hash(k * 2.3 + 0.4) - 0.5)
    const nl = sqrt(c0.x * c0.x + c0.y * c0.y + c0.z * c0.z)
    const nx = -c0.x / nl
    const ny = -c0.y / nl
    const nz = -c0.z / nl
    const wx = ny * cv.z - nz * cv.y
    const wy = nz * cv.x - nx * cv.z
    const wz = nx * cv.y - ny * cv.x
    const ox = cos(el) * (cos(az) * cv.x + sin(az) * wx) - sin(el) * nx
    const oy = cos(el) * (cos(az) * cv.y + sin(az) * wy) - sin(el) * ny
    const oz = cos(el) * (cos(az) * cv.z + sin(az) * wz) - sin(el) * nz
    const df = ox * c1.x + oy * c1.y + oz * c1.z
    const sx = (ox * c2.x + oy * c2.y + oz * c2.z) / max(df, 0.001)
    const sy = (ox * c3.x + oy * c3.y + oz * c3.z) / max(df, 0.001)
    const lit = smoothstep(0, 4, age) * smoothstep(dur, dur - 4, age) * (0.6 + 0.4 * hash(v * 1.31 + k * 7.7))
    return { at: vec4(sx / (FOV * WIDE), sy / FOV, 0, 1), size: 3, a: vec4(lit, 0, 0, 0), hide: age > dur || df < 0.05 }
  },
  sp => {
    const ex = sp.coord.x - 0.5
    const ey = sp.coord.y - 0.5
    const c = sp.a.x * smoothstep(0.5, 0.12, sqrt(ex * ex + ey * ey))
    return vec4(c * 0.9, c * 0.93, c, c)
  },
)

// Shooting stars, seen from above: they burn up 80 to 100 km over the ground, below the station, so each is a short
// streak over the dark Earth, green-white, gone in half a second; one every dozen seconds somewhere in view, and on
// the night of a meteor shower one every few seconds, all running the same way, away from the shower's radiant.
const METEORS = 3
const TRAIL = 32
const meteors = shapes(
  { count: TRAIL, instances: METEORS, cover: 0.05, draw: 'points', blend: 'add' },
  (v, m) => {
    const c0 = rig.at(vec2(0, 0))
    const c1 = rig.at(vec2(1, 0))
    const c2 = rig.at(vec2(2, 0))
    const c3 = rig.at(vec2(3, 0))
    const shower = mod(floor(sky.cloud + 0.5), 4) > 1.5 ? 1 : 0
    const every = shower > 0.5 ? 8 : 36
    const tt = time + m * 11.3
    const k = floor(tt / every)
    const age = tt - k * every - hash(k * 1.31 + m * 0.71) * (every - 1)
    const h1 = hash(k * 7.13 + m * 3.31)
    const h2 = hash(k * 5.71 + m * 1.93 + 0.4)
    const h3 = hash(k * 2.39 + m * 6.07 + 0.8)
    const h4 = hash(k * 9.17 + m * 4.43 + 0.2)
    // where on the view it flares, on the ground only
    const sx0 = (-0.85 + 1.7 * h1) * FOV * WIDE
    const sy0 = (-0.95 + 1.2 * h2) * FOV
    let dx = c1.x + c2.x * sx0 + c3.x * sy0
    let dy = c1.y + c2.y * sx0 + c3.y * sy0
    let dz = c1.z + c2.z * sx0 + c3.z * sy0
    const dl = sqrt(dx * dx + dy * dy + dz * dz)
    dx = dx / dl
    dy = dy / dl
    dz = dz / dl
    const b = c0.x * dx + c0.y * dy + c0.z * dz
    const onEarth = b * b - (RC * RC - 1) > 0 && b < 0 ? 1 : 0
    const ang = shower > 0.5 ? 2.3 + 0.35 * (h3 - 0.5) : 6.283 * h3
    const len = (0.16 + 0.16 * h4) * FOV
    // the head runs on; the trail of points behind it reaches back to where it flared, fading
    const run = clamp(age / 0.45, 0, 1)
    const back = v / (TRAIL - 1)
    const at = run * (1 - back)
    const sx = sx0 + cos(ang) * len * at
    const sy = sy0 + sin(ang) * len * at
    const glow = smoothstep(0, 0.05, age) * smoothstep(0.7, 0.35, age) * (0.7 + 0.3 * h4) * pow(1 - back, 1.3)
    return { at: vec4(sx / (FOV * WIDE), sy / FOV, 0, 1), size: 4 - 2 * back, a: vec4(glow, 0, 0, 0), hide: age < 0 || age > 0.7 || onEarth < 0.5 }
  },
  sp => {
    const ex = sp.coord.x - 0.5
    const ey = sp.coord.y - 0.5
    const c = sp.a.x * smoothstep(0.5, 0.1, sqrt(ex * ex + ey * ey))
    return vec4(c * 0.8, c, c * 0.85, c)
  },
)

export default shader({ fps: 30, passes: [rig, clouds, aurora, view, trains, meteors] })
