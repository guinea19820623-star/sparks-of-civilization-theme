// node build6.mjs (build5, with the world's glow carried into Taiwan's map: 0.10, 2026-12-03)
// node build6.mjs <bm3k.raw 13500x6750> <d1tw.raw 4320x4800, 112-130E 15-35N> <day.rgb 5400x2700> <land.geojson> <out night.js>
// The Svg the ISS shader reads, stretched over the window (preserveAspectRatio none), in three parts:
//   the world  x 0-2700, y 0-1400: 180 W to 180 E, 80 N to 60 S. Sea near black; land a dark navy whose blue channel
//              tells land from sea and whose green channel is the ground's brightness under the moon (NASA Blue Marble,
//              December, in three steps); NASA Black Marble's lights (3 km) in warm colours, the red channel their
//              strength.
//   Taiwan     x 2700-3600, y 0-1110: 119.3-122.3 E, 25.5-21.8 N, the same, from Black Marble's 500 m tile.
//   (the rest, x 2700-3600, y 1110-1400, is left dark.)
//   Taiwan's map also carries the glow of the world's lights round it (Fujian's, across the strait), drawn from the
//   world's own lights, moved and scaled onto it, through the same blur: where the shader turns from the one map to
//   the other, the glow goes on instead of stopping square at the box's edge (else a square notch shows). And the box has
//   its north-west corner cut off (east longitude less north latitude above CUT, 95.1: a line through 119.3 E 24.2 N
//   and 120.6 E 25.5 N, out in the strait): Fujian's coast and its lights stay on the world's map whole, so no edge
//   cuts through a light, and only the glow crosses the line (keep CUT in step with TW.cut in hooks/iss.ts).
// Shown alone it reads as a map of the world at night with Taiwan beside it.
import fs from 'node:fs'
import path from 'node:path'

const [bmFile, twFile, dayFile, landFile, out] = process.argv.slice(2)
const env = (k, d) => +(process.env[k] ?? d)
const NORTH = 80
const SOUTH = -60
// the world
const WX = (lon) => (lon + 180) * 7.5
const WY = (lat) => (NORTH - lat) * 10
// Taiwan
const T = { lon0: 119.3, lon1: 122.3, lat0: 21.8, lat1: 25.5 }
// Taiwan's map holds where east longitude less north latitude is above this (its north-west corner cut off)
const CUT = 95.1
const TX = (lon) => 2700 + (lon - T.lon0) * 300
const TY = (lat) => (T.lat1 - lat) * 300
const r1 = (v) => Math.round(v * 10) / 10

// Runs along rows of a grid of classes: cls(ix, iy) -> class or -1; x0(ix), y(iy) in viewBox units; colours per class.
function runs(nx, ny, cls, X, Y, cw, cols, extra = '') {
  const lists = cols.map(() => [])
  for (let iy = 0; iy < ny; iy++) {
    let ix = 0
    while (ix < nx) {
      const k = cls(ix, iy)
      let e = ix + 1
      while (e < nx && cls(e, iy) === k) e++
      if (k >= 0) lists[k].push([r1(X(ix)), r1(Y(iy)), r1((e - ix) * cw)])
      ix = e
    }
  }
  let s = ''
  lists.forEach((list, k) => {
    if (!list.length) return
    let d = ''
    let lx = 0
    let ly = 0
    for (const [x, y, n] of list) {
      d += (d === '' ? `M${x} ${y}` : `m${r1(x - lx)} ${r1(y - ly)}`) + `h${n}`
      lx = x + n
      ly = y
    }
    s += `<path d="${d}" stroke="${cols[k]}"${extra}/>`
  })
  return { s, count: lists.reduce((a, l) => a + l.length, 0) }
}

// ---- The world's land: Natural Earth 110 m ----
const geo = JSON.parse(fs.readFileSync(landFile, 'utf8'))
let land = ''
for (const f of geo.features) {
  const g = f.geometry
  for (const p of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
    let d = ''
    let lx = null
    let ly = null
    let n = 0
    for (const [lon, lat] of p[0]) {
      const x = Math.round(WX(lon))
      const y = Math.round(WY(Math.max(SOUTH - 1, Math.min(NORTH + 1, lat))))
      if (lx !== null && Math.abs(x - lx) + Math.abs(y - ly) < env('SIMP', 6)) continue
      d += lx === null ? `M${x} ${y}` : `l${x - lx} ${y - ly}`
      lx = x
      ly = y
      n++
    }
    if (n > 2) land += d + 'z'
  }
}

// ---- Ground brightness under the moon: Blue Marble's land in three steps, on a grid of GB degrees ----
const day = fs.readFileSync(dayFile)
const DW = 5400
const dayAt = (lon, lat) => {
  const x = Math.min(DW - 1, Math.max(0, Math.floor(((lon + 180) / 360) * DW)))
  const y = Math.min(2699, Math.max(0, Math.floor(((90 - lat) / 180) * 2700)))
  const i = (y * DW + x) * 3
  return [day[i], day[i + 1], day[i + 2]]
}
const isSea = ([r, g, b]) => b > r + 12 && b >= g - 4
const lum = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b
// three steps: dark (forest), middle (grass, scrub), bright (desert, snow)
const GROUND = ['#0b1424', '#0d1e2a', '#123032']
const GB = env('GB', 1)
const groundCls = (lon, lat) => {
  let s = 0
  let n = 0
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    const c = dayAt(lon + ((a + 0.5) / 3) * GB, lat - ((b + 0.5) / 3) * GB)
    if (!isSea(c)) {
      s += lum(c)
      n++
    }
  }
  if (n < 5) return -1
  const v = s / n
  return v > 150 ? 2 : v > 70 ? 1 : -1
}
const gnx = 360 / GB
const gny = (NORTH - SOUTH) / GB
const gWorld = runs(gnx, gny, (ix, iy) => groundCls(-180 + ix * GB, NORTH - iy * GB), (ix) => WX(-180 + ix * GB), (iy) => WY(NORTH - (iy + 0.5) * GB), GB * 7.5, GROUND, ` stroke-width="${r1(GB * 10)}"`)

// ---- The world's lights: Black Marble 3 km, the brightest pixel of each block of WB pixels ----
const bm = fs.readFileSync(bmFile)
const BW = 13500
const WB = env('WB', 12)
const deg = WB / 37.5
const wnx = Math.floor(BW / WB)
const row0 = Math.round((90 - NORTH) * 37.5)
const wny = Math.floor(((NORTH - SOUTH) * 37.5) / WB)
const wv = new Uint8Array(wnx * wny)
for (let iy = 0; iy < wny; iy++) for (let ix = 0; ix < wnx; ix++) {
  // a mix of the block's brightest pixel and its mean: small towns stay, cities stand out
  let m = 0
  let sum = 0
  for (let y = 0; y < WB; y++) {
    const o = (row0 + iy * WB + y) * BW + ix * WB
    const plat = 90 - (row0 + iy * WB + y + 0.5) / 37.5
    for (let x = 0; x < WB; x++) {
      // Taiwan's own finer map covers its box (less the corner): the world's blocks leave out what lies inside it
      const plon = (ix * WB + x + 0.5) / 37.5 - 180
      if (plon > T.lon0 && plon < T.lon1 && plat > T.lat0 && plat < T.lat1 && plon - plat > CUT) continue
      if (bm[o + x] > m) m = bm[o + x]
      sum += bm[o + x]
    }
  }
  wv[iy * wnx + ix] = Math.round(m * env('MX', 0.3) + (sum / (WB * WB)) * (1 - env('MX', 0.3)))
}
const TH = env('TH', 30)
const sorted = Array.from(wv).filter(v => v > TH).sort((a, b) => a - b)
const q = (p) => sorted[Math.floor(p * (sorted.length - 1))]
const cuts = [TH, q(0.55), q(0.85), q(0.97)]
const cls = (v) => {
  let k = -1
  for (let i = 0; i < cuts.length; i++) if (v > cuts[i]) k = i
  return k
}
// red carries the strength; green and blue keep them warm when the map is shown alone (and blue marks them as land)
const LIGHT = ['#5a3618', '#9a6426', '#e0a24a', '#fff0c8']
const wLights = runs(wnx, wny, (ix, iy) => cls(wv[iy * wnx + ix]), (ix) => ix * WB * (2700 / BW), (iy) => WY(NORTH - (iy + 0.5) * deg), WB * (2700 / BW), LIGHT, ` stroke-width="${r1(deg * 10)}"`)

// ---- Taiwan: Black Marble 500 m, blocks of TB pixels; its land from Blue Marble ----
const tw = fs.readFileSync(twFile)
const TWW = 4320
const TB = env('TB', 3)
const tdeg = TB / 240
const tnx = Math.floor(((T.lon1 - T.lon0) * 240) / TB)
const tny = Math.floor(((T.lat1 - T.lat0) * 240) / TB)
const tx0 = Math.round((T.lon0 - 112) * 240)
const ty0 = Math.round((35 - T.lat1) * 240)
const tv = new Uint8Array(tnx * tny)
for (let iy = 0; iy < tny; iy++) for (let ix = 0; ix < tnx; ix++) {
  let m = 0
  let sum = 0
  for (let y = 0; y < TB; y++) {
    const o = (ty0 + iy * TB + y) * TWW + tx0 + ix * TB
    for (let x = 0; x < TB; x++) {
      if (tw[o + x] > m) m = tw[o + x]
      sum += tw[o + x]
    }
  }
  tv[iy * tnx + ix] = Math.round(m * env('TMX', 0.3) + (sum / (TB * TB)) * (1 - env('TMX', 0.3)))
}
const TTH = env('TTH', 40)
const tsorted = Array.from(tv).filter(v => v > TTH).sort((a, b) => a - b)
const tq = (p) => tsorted[Math.floor(p * (tsorted.length - 1))]
const tcuts = [TTH, tq(0.5), tq(0.82), tq(0.96)]
const tcls = (v) => {
  let k = -1
  for (let i = 0; i < tcuts.length; i++) if (v > tcuts[i]) k = i
  return k
}
const tLights = runs(tnx, tny, (ix, iy) => tcls(tv[iy * tnx + ix]), (ix) => TX(T.lon0 + ix * tdeg), (iy) => TY(T.lat1 - (iy + 0.5) * tdeg), 300 * tdeg, LIGHT, ` stroke-width="${r1(300 * tdeg)}"`)
// Taiwan's land and ground on Blue Marble's own grid (1/15 degree)
const LB = 1 / 15
const lnx = Math.ceil((T.lon1 - T.lon0) / LB)
const lny = Math.ceil((T.lat1 - T.lat0) / LB)
const tGround = runs(lnx, lny, (ix, iy) => {
  const c = dayAt(T.lon0 + (ix + 0.5) * LB, T.lat1 - (iy + 0.5) * LB)
  if (isSea(c)) return -1
  const v = lum(c)
  return v > 150 ? 2 : v > 70 ? 1 : 0
}, (ix) => TX(T.lon0 + ix * LB), (iy) => TY(T.lat1 - (iy + 0.5) * LB), 300 * LB, GROUND, ` stroke-width="${r1(300 * LB + 1)}"`)

// The world's lights onto Taiwan's map: X = 40 x - 87090, Y = 30 y - 16350, and the blur worked out over the box and
// three of its widths round it (in the world's units), so it reaches only the lights that glow into the box.
const tf = [300 / 7.5, 300 / 10, 2700 - (T.lon0 + 180) * 300, (NORTH - T.lat1) * -300 + 0]
const near = 9
const hx = WX(T.lon0) - near
const hy = WY(T.lat1) - near
const hw = (T.lon1 - T.lon0) * 7.5 + 2 * near
const hh = (T.lat1 - T.lat0) * 10 + 2 * near
const glow = `<use href="#L" transform="matrix(${tf[0]} 0 0 ${tf[1]} ${r1(tf[2])} ${r1(tf[3])})" filter="url(#h)" opacity="0.6"/>`

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3600 1400" width="100%" height="100%" preserveAspectRatio="none">' +
  '<defs><filter id="s" x="0" y="0" width="100%" height="100%"><feGaussianBlur stdDeviation="1.2"/></filter>' +
  '<filter id="b" x="0" y="0" width="100%" height="100%"><feGaussianBlur stdDeviation="7"/></filter>' +
  '<clipPath id="c"><use href="#k"/></clipPath>' +
  '<filter id="g" x="-1%" y="-1%" width="102%" height="102%"><feGaussianBlur stdDeviation="3"/></filter>' +
  '<filter id="u"><feGaussianBlur stdDeviation="2"/></filter>' +
  `<filter id="h" filterUnits="userSpaceOnUse" x="${r1(hx)}" y="${r1(hy)}" width="${r1(hw)}" height="${r1(hh)}"><feGaussianBlur stdDeviation="3"/></filter>` +
  '<clipPath id="w"><rect width="2700" height="1400"/></clipPath><clipPath id="t"><rect x="2700" width="900" height="1110"/></clipPath></defs>' +
  '<rect width="3600" height="1400" fill="#02040a"/>' +
  `<g clip-path="url(#w)"><path id="k" d="${land}" fill="#0b1424" filter="url(#s)"/><g clip-path="url(#c)"><g fill="none" filter="url(#b)">${gWorld.s}</g></g>` +
  `<g id="L" fill="none">${wLights.s}</g><use href="#L" filter="url(#g)" opacity="0.6"/></g>` +
  `<g clip-path="url(#t)"><g fill="none" filter="url(#b)">${tGround.s}</g>${glow}` +
  `<g id="T" fill="none" filter="url(#u)">${tLights.s}</g><use href="#T" filter="url(#g)" opacity="0.6"/></g>` +
  '<path d="M2700 0V1400M2700 1110H3600" stroke="#1a2436" stroke-width="3"/></svg>'
console.log('svg', svg.length, '| land', land.length, 'ground', gWorld.s.length, `(${gWorld.count})`, 'lights', wLights.s.length, `(${wLights.count})`, 'tw ground', tGround.s.length, 'tw lights', tLights.s.length, `(${tLights.count})`, 'cuts', cuts.join(','), 'tcuts', tcuts.join(','))
fs.writeFileSync(out, "// The world at night the ISS shader reads (land, ground, and NASA Black Marble's lights), with Taiwan beside it, drawn by tools/build6.mjs. Do not edit by hand.\nexport const NIGHT = " + JSON.stringify(svg) + '\n')
fs.writeFileSync(out.replace(/\.js$/, '.d.ts'), 'export declare const NIGHT: string\n')
fs.writeFileSync(path.join(path.dirname(out), 'night-preview.svg'), svg)
