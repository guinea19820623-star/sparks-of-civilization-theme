// node stormcheck.mjs <iss.ts> [map.rgb width height]
// The shader's storm() against the mod's storms() (register.tsx and land.js beside it), for every number and at times
// through several lives (the storms travel, fade, are born again, and weaken over land): the worst difference in
// place (degrees), which should be next to nothing, and in strength and size, which differ a little near coasts
// (the shader reads the map as the app draws it, here `map.rgb`, the night map drawn at the window's size with
// shot.cjs and turned to rgb24 with ffmpeg; the mod reads LAND, half a degree square). With no map, all is sea.
import fs from 'node:fs'
const [src, mapFile, MW, MH] = process.argv.slice(2)
const S = await import(new URL('./shim.mjs', import.meta.url).href)
if (mapFile) {
  const w = +MW
  const h = +MH
  const raw = fs.readFileSync(mapFile)
  S.scene.sample = uv => {
    const fx = Math.min(w - 1, Math.max(0, uv.x * w - 0.5))
    const fy = Math.min(h - 1, Math.max(0, (1 - uv.y) * h - 0.5))
    const x0 = Math.floor(fx)
    const y0 = Math.floor(fy)
    const x1 = Math.min(w - 1, x0 + 1)
    const y1 = Math.min(h - 1, y0 + 1)
    const tx = fx - x0
    const ty = fy - y0
    const at = (x, y, c) => raw[(y * w + x) * 3 + c] / 255
    const ch = c => (at(x0, y0, c) * (1 - tx) + at(x1, y0, c) * tx) * (1 - ty) + (at(x0, y1, c) * (1 - tx) + at(x1, y1, c) * tx) * ty
    return S.vec4(ch(0), ch(1), ch(2), 1)
  }
} else {
  S.scene.sample = () => S.vec4(0, 0, 0, 1)
}
const code = fs.readFileSync(src, 'utf8')
const cut = (text, from, to) => {
  const i = text.indexOf(from)
  if (i < 0) throw new Error('missing: ' + from)
  return text.slice(i, text.indexOf(to, i) + to.length)
}
const consts = ['const NORTH =', 'const SOUTH =', 'const LIFE0 =', 'const LIFE1 ='].map(c => cut(code, c, '\n')).join('')
const basins = cut(code, 'const BASINS = table(', '])\n')
const helpers = [cut(code, 'const trackAt = (', '\n}\n'), cut(code, 'const shoreAt = (', '\n}\n')].join('').replace(/: number/g, '')
const body = cut(code, 'const storm = (seed: number, which: number, T: number) => {', '\n}\n').replace(/: number/g, '')
const storm = new Function(...Object.keys(S), `${consts}\n${basins}\n${helpers}\n${body}\nreturn storm`)(...Object.values(S))
// the mod's, read from register.tsx and land.js the same way
const reg = fs.readFileSync(src.replace('iss.ts', 'register.tsx'), 'utf8')
const landJs = fs.readFileSync(src.replace('iss.ts', 'land.js'), 'utf8')
const LAND = JSON.parse(landJs.slice(landJs.indexOf('export const LAND = ') + 20).trim())
const b2 = cut(reg, 'const BASINS:', ']\n').replace(/: readonly \(readonly \[number, number, string, string\]\)\[\]/, '')
const life = cut(reg, 'const LIFE = ', '\n').replace(' as const', '')
const strip = t =>
  t.replace('export ', '').replace(/\): (Storm(\[\])?|number) \{/g, ') {').replace(/: number/g, '').replace(/ as const/g, '').replace(': Uint8Array | undefined', '')
const b3 = strip(cut(reg, 'export function storms(', '\n}\n'))
const b4 = strip(cut(reg, 'function stormAt(', '\n}\n'))
const b5 = strip(cut(reg, 'let shore:', '\n') + cut(reg, 'function landAt(', '\n}\n'))
const storms = new Function('LAND', `const R = Math.PI / 180\n${b2}\n${life}\n${b5}\n${b3}\n${b4}\nreturn storms`)(LAND)
let place = 0
let strength = 0
let size = 0
let n = 0
let ashore = 0
for (const T of [0, 600, 3000, 9000, 12600, 15000, 17999, 18001, 30000, 47000, 90000, 250000]) {
  for (let seed = 0; seed < 256; seed++) {
    for (const w of [0, 1]) {
      const a = storm(seed, w, T)
      const b = storms(seed, T)[w]
      place = Math.max(place, Math.abs(a.x * 180 / Math.PI - b.lon), Math.abs(a.y * 180 / Math.PI - b.lat))
      strength = Math.max(strength, Math.abs(a.z - b.strong))
      size = Math.max(size, Math.abs(a.w - b.large))
      if (b.land > 0.3) ashore++
      n++
    }
  }
}
console.log('compared', n, '| worst place', place.toExponential(2), 'strength', strength.toFixed(3), 'size', size.toFixed(3), '| ashore', ashore)
