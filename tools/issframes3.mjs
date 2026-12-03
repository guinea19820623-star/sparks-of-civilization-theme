// node issframes3.mjs (issframes2 that also draws the shapes passes: points as discs, lines a pixel wide)
// node issframes3.mjs <iss.ts> <map.svg> <outDir> <ISO time> <seconds,comma,list> [width height]
// Like issframes.mjs, but the shader's memory row lives from frame to frame: the run steps at 30 frames a second
// from 0 to each frame asked for, with presses from PRESS (JSON list of {t0, t1, x0, y0, x1, y1}: down at t0 at
// x0,y0 (fractions, 0,0 bottom left), moving straight to x1,y1 over half a second, lifted at t1).
// RATE and CLOUD set those values (RATE may be a list "t:rate,t:rate" of changes); ONCE keeps the clouds of the start.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { passOver, sunMoon } from './astro.mjs'

const [src, svgFile, outDir, when, list, W = '800', H = '500'] = process.argv.slice(2)
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'))
const w = +W
const h = +H
const png = path.join(here, `scene-${process.pid}.png`)
execFileSync('node', [path.join(here, 'shot.cjs'), path.resolve(svgFile), png, String(w), String(h)])
const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', png, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 })
fs.unlinkSync(png)
const S = await import(pathToFileURL(path.join(here, 'shim.mjs')).href)
S.scene.sample = (uv) => {
  const fx = Math.min(w - 1, Math.max(0, uv.x * w - 0.5))
  const fy = Math.min(h - 1, Math.max(0, (1 - uv.y) * h - 0.5))
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const x1 = Math.min(w - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const tx = fx - x0
  const ty = fy - y0
  const at = (x, y, c) => raw[(y * w + x) * 3 + c] / 255
  const ch = (c) => (at(x0, y0, c) * (1 - tx) + at(x1, y0, c) * tx) * (1 - ty) + (at(x0, y1, c) * (1 - tx) + at(x1, y1, c) * tx) * ty
  return S.vec4(ch(0), ch(1), ch(2), 1)
}
const tmp = path.join(here, `run-${process.pid}.ts`)
fs.writeFileSync(tmp, fs.readFileSync(src, 'utf8').replace(/from 'claude-code\/shader'/g, `from '${pathToFileURL(path.join(here, 'shim.mjs')).href}'`))
const mod = await import(pathToFileURL(tmp).href)
fs.unlinkSync(tmp)
const { passes } = mod.default
const ms = Date.parse(when)
const { sun, moon } = sunMoon(ms)
const { node, start } = passOver(23.7, 121.0, +(process.env.AT ?? 240))
const ang = (v) => [Math.atan2(v[1], v[0]), Math.asin(Math.max(-1, Math.min(1, v[2])))]
const [mlon, mlat] = ang(moon)
const [slon, slat] = ang(sun)
const rates = (process.env.RATE ?? '0:1').split(',').map(s => (s.includes(':') ? s.split(':').map(Number) : [0, +s]))
const rateAt = (t) => rates.filter(([t0]) => t0 <= t).at(-1)?.[1] ?? 1
Object.assign(S.knobs, { mlon, mlat, slon, slat, start, node, rate: rateAt(0), cloud: +(process.env.CLOUD ?? 1) + 4 * +(process.env.SEED ?? 0), yaw: +(process.env.YAW ?? 0), pitch: +(process.env.PITCH ?? 0) })
const presses = JSON.parse(process.env.PRESS ?? '[]')
const pointersAt = (t, step) => {
  const out = []
  for (const p of presses) {
    if (t < p.t0 || t > p.t1 + 1) continue
    const k = Math.min(1, (Math.min(t, p.t1) - p.t0) / 0.5)
    const at = S.vec2((p.x0 + (p.x1 - p.x0) * k) * w, (p.y0 + (p.y1 - p.y0) * k) * h)
    const firstFrame = step === Math.ceil(p.t0 * 30 - 1e-9)
    out.push({ at, was: at, where: S.vec4(at.x / w, at.y / h, at.x / w, at.y / h), age: firstFrame ? 0 : t - p.t0, down: 1, over: p.over ?? 0, gone: t > p.t1 ? t - p.t1 : 0 })
  }
  return out
}
const run = (pass, ow, oh) => {
  const data = new Float32Array(ow * oh * 4)
  for (let j = 0; j < oh; j++) {
    for (let i = 0; i < ow; i++) {
      const uv = S.vec2((i + 0.5) / ow, (j + 0.5) / oh)
      const c = pass.fn({ uv, point: S.vec2(uv.x * w, uv.y * h), cell: S.vec2(i, j), pixel: S.vec2(i + 0.5, j + 0.5), px: 1 })
      data.set([c.x, c.y, c.z, c.w], (j * ow + i) * 4)
    }
  }
  return data
}
const rig = passes.find(b => b.kind === 'buffer' && b.opts.float)
;[rig.w, rig.h] = rig.opts.size
rig.data = new Float32Array(rig.w * rig.h * 4)
let step = 0
const advance = (t) => {
  // the memory row, stepped at 30 frames a second up to t
  while (step / 30 <= t + 1e-9) {
    const tt = step / 30
    S.knobs.rate = rateAt(tt)
    S.set({ size: S.vec2(w, h), time: tt, dt: 1 / 30, first: step === 0, pointers: pointersAt(tt, step) })
    rig.data = run(rig, rig.w, rig.h)
    step++
  }
}
fs.mkdirSync(outDir, { recursive: true })
for (const [n, t] of list.split(',').map(Number).entries()) {
  advance(t)
  S.set({ size: S.vec2(w, h), time: t, dt: 1 / 30, first: false, pointers: pointersAt(t, step - 1) })
  const r = rig.at(S.vec2(8, 0))
  const look = rig.at(S.vec2(10, 0))
  const pg = rig.at(S.vec2(6, 0))
  console.log(`t${t} rate ${r.z.toFixed(2)} cloud ${r.w.toFixed(2)} du ${r.x.toFixed(5)} look ${look.x.toFixed(3)},${look.y.toFixed(3)} ring ${look.z.toFixed(2)} ping ${pg.z.toFixed(0)},${pg.w.toFixed(0)} age ${rig.at(S.vec2(2, 0)).w.toFixed(2)}`)
  let pic
  for (const b of passes) {
    if (b === rig) continue
    if (b.kind === 'buffer' && !((process.env.ONCE || b.opts.once) && b.once)) {
      b.once = true
      ;[b.w, b.h] = b.opts.size
      b.data = new Float32Array(b.w * b.h * 4)
      b.data = run(b, b.w, b.h)
    }
    if (b.kind === 'picture') pic = run(b, w, h)
  }
  // the shapes, added over the picture
  for (const sh of passes.filter(b => b.kind === 'shapes' && b.place)) {
    const n = sh.opts.count
    const inst = sh.opts.instances ?? 1
    for (let m = 0; m < inst; m++) {
      const vs = []
      for (let v = 0; v < n; v++) vs.push(sh.place(v, m))
      const px = (q) => [((q.at.x / q.at.w + 1) / 2) * w, ((q.at.y / q.at.w + 1) / 2) * h]
      const put = (i, j, c) => { if (i < 0 || j < 0 || i >= w || j >= h) return; const k = (j * w + i) * 4; pic[k] += c.x; pic[k + 1] += c.y; pic[k + 2] += c.z }
      const lanes4 = (a) => a ?? S.vec4(0, 0, 0, 0)
      if (sh.opts.draw === 'points') {
        for (const q of vs) {
          if (q.hide) continue
          const [cx, cy] = px(q)
          const sz = q.size ?? 1
          for (let j = Math.floor(cy - sz); j <= cy + sz; j++) for (let i = Math.floor(cx - sz); i <= cx + sz; i++) {
            const co = S.vec2((i + 0.5 - cx) / sz + 0.5, (j + 0.5 - cy) / sz + 0.5)
            if (co.x < 0 || co.y < 0 || co.x > 1 || co.y > 1) continue
            put(i, j, sh.paint({ coord: co, a: lanes4(q.a), b: lanes4(q.b) }))
          }
        }
      } else if (sh.opts.draw === 'lines') {
        for (let v = 0; v + 1 < vs.length; v += 2) {
          const p0 = vs[v], p1 = vs[v + 1]
          if (p0.hide || p1.hide) continue
          const [x0, y0] = px(p0), [x1, y1] = px(p1)
          const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)))
          for (let t = 0; t <= steps; t++) {
            const f = t / steps
            const a0 = lanes4(p0.a), a1 = lanes4(p1.a)
            const a = S.vec4(a0.x + (a1.x - a0.x) * f, a0.y + (a1.y - a0.y) * f, a0.z + (a1.z - a0.z) * f, a0.w + (a1.w - a0.w) * f)
            put(Math.floor(x0 + (x1 - x0) * f), Math.floor(y0 + (y1 - y0) * f), sh.paint({ coord: S.vec2(0.5, 0.5), a, b: a }))
          }
        }
      }
    }
  }
  const buf = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = ((h - 1 - y) * w + x) * 4
      const o = (y * w + x) * 3
      for (let ch = 0; ch < 3; ch++) buf[o + ch] = Math.round(255 * Math.min(1, Math.max(0, pic[k + ch])))
    }
  }
  fs.writeFileSync(path.join(outDir, `f${String(n).padStart(3, '0')}.ppm`), Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), buf]))
}
console.log('done')
