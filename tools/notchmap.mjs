// node notchmap.mjs <map.svg> <out.png> [W H]: the strip from Fujian to Taiwan, flat (lon 116-123.5, lat 21-27.5),
// sampled the way hooks/iss.ts does (Taiwan's map inside its box less 0.06 degrees, the world's outside).
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
const [svg, out, W = '1920', H = '1080'] = process.argv.slice(2)
const w = +W, h = +H
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'))
const png = path.join(here, `nm-${process.pid}.png`)
execFileSync('node', [path.join(here, 'shot.cjs'), path.resolve(svg), png, String(w), String(h)])
const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', png, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 })
fs.unlinkSync(png)
const sample = (u, v) => {
  const fx = Math.min(w - 1, Math.max(0, u * w - 0.5)), fy = Math.min(h - 1, Math.max(0, (1 - v) * h - 0.5))
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), tx = fx - x0, ty = fy - y0
  const at = (x, y, c) => raw[(y * w + x) * 3 + c] / 255
  return [0, 1, 2].map(c => (at(x0, y0, c) * (1 - tx) + at(x1, y0, c) * tx) * (1 - ty) + (at(x0, y1, c) * (1 - tx) + at(x1, y1, c) * tx) * ty)
}
const TW = { lon0: 119.3, lon1: 122.3, lat0: 21.8, lat1: 25.5, cut: +(process.env.CUT ?? 1e9) }
const L0 = 116, L1 = 123.5, B0 = 21, B1 = 27.5, P = 120
const ow = Math.round((L1 - L0) * P), oh = Math.round((B1 - B0) * P)
const buf = Buffer.alloc(ow * oh * 3)
for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) {
  const lonD = L0 + (i + 0.5) / P, latD = B1 - (j + 0.5) / P
  const inTw = Math.min(lonD - TW.lon0, TW.lon1 - lonD, latD - TW.lat0, TW.lat1 - latD, lonD - latD - (TW.cut ?? 1e9)) > 0.06 ? 1 : 0
  const u = inTw ? 0.75 + (lonD - TW.lon0) / 12 : (lonD + 180) / 480
  const v = inTw ? 1 - ((TW.lat1 - latD) * 300) / 1400 : (latD + 60) / 140
  const [r, g, b] = sample(u, Math.min(0.999, Math.max(0.001, v)))
  const L = Math.min(1, Math.max(0, (r - 0.06) / 0.94))
  const o = (j * ow + i) * 3
  buf[o] = Math.round(255 * Math.min(1, L * 1.6 + b * 0.6)); buf[o + 1] = Math.round(255 * Math.min(1, L * 1.1 + b * 0.6)); buf[o + 2] = Math.round(255 * Math.min(1, L * 0.5 + b * 1.6))
  // the box's edge, faint
  if (Math.abs(Math.min(lonD - TW.lon0, TW.lon1 - lonD, latD - TW.lat0, TW.lat1 - latD)) < 0.5 / P && lonD > TW.lon0 - 0.01 && lonD < TW.lon1 + 0.01 && latD > TW.lat0 - 0.01 && latD < TW.lat1 + 0.01) { buf[o] = 255; buf[o + 1] = 0; buf[o + 2] = 0 }
}
const ppm = out.replace(/\.png$/, '.ppm')
fs.writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${ow} ${oh}\n255\n`), buf]))
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', ppm, out])
console.log('ok', ow, oh)
