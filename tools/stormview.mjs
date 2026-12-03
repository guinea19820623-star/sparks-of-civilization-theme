// node stormview.mjs <iss.ts> <out.ppm> [strong large lat]: one storm from straight above, its clouds white on a dark sea
// (the ground's wisps from the shader's own noise2), with the wall's moonlit face in yellow.
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
const [src, out, strong = '0.9', large = '1', latD = '20', T = '0'] = process.argv.slice(2)
const S = await import(pathToFileURL(new URL('./shim.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')).href)
const code = fs.readFileSync(src, 'utf8')
const grab = (name) => { const i = code.indexOf(`const ${name} = `); let j = code.indexOf('\n}\n', i); if (code.slice(i, j).split('\n')[0].endsWith(')')) j = code.indexOf('\n', i); return code.slice(i, j + 2) }
const strip = (t) => t.replace(/\(([^()]*)\) =>/g, (m, a) => `(${a.replace(/:\s*(number|vec4)/g, '')}) =>`)
const consts = ['STORM_SPIN', 'WIND'].map(n => code.match(new RegExp(`const ${n} = .*`))[0]).join('\n')
const body = [grab('hash'), grab('noise2'), grab('cyclone')].map(strip).join('\n')
const f = new Function(...Object.keys(S), 'time', `${consts}\n${body}\nreturn { cyclone, noise2 }`)
const { cyclone, noise2 } = f(...Object.values(S), +T)
const lat = (+latD * Math.PI) / 180
const c = S.vec4(Math.cos(lat), 0, Math.sin(lat), +strong)
const e = S.vec4(0, 1, +large, lat > 0 ? 1 : -1)
const N = 600, span = +(process.env.SPAN ?? 0.2)
const buf = Buffer.alloc(N * N * 3)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const u = ((i + 0.5) / N - 0.5) * span, v = (0.5 - (j + 0.5) / N) * span
  // the point east u, north v of the centre
  const Qx = Math.cos(lat) - v * Math.sin(lat), Qy = u, Qz = Math.sin(lat) + v * Math.cos(lat)
  const L = Math.hypot(Qx, Qy, Qz)
  const gx = Math.atan2(Qy, Qx) * Math.cos(Math.asin(Qz / L)), gy = Math.asin(Qz / L)
  const w1 = noise2(gx * 110, gy * 110, 5.5), w2 = noise2(gx * 350, gy * 350, 7.3)
  const r = cyclone(Qx / L, Qy / L, Qz / L, c, e, w1, w2, 0.6, 0.6)
  const k = (j * N + i) * 3
  const cl = r.x * (0.75 + 0.25 * r.z)
  buf[k] = Math.min(255, 10 + 235 * cl + 120 * r.w)
  buf[k + 1] = Math.min(255, 14 + 235 * cl + 110 * r.w)
  buf[k + 2] = Math.min(255, 30 + 225 * cl)
}
fs.writeFileSync(out, Buffer.concat([Buffer.from(`P6\n${N} ${N}\n255\n`), buf]))
console.log('ok')
