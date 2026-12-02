// node rigtrace.mjs <iss.ts> <seconds>: steps only the shader's memory row at 30 frames a second and prints the view's
// turn (degrees aside, down) every tenth of a second. PRESS as in issframes3 (fractions, y up, over 1 = on the app);
// YAW and PITCH as "t:value,t:value" (the mod's aim arriving).
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const [src, T = '5'] = process.argv.slice(2)
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'))
const S = await import(pathToFileURL(path.join(here, 'shim.mjs')).href)
const tmp = path.join(here, `rt-${process.pid}.ts`)
fs.writeFileSync(tmp, fs.readFileSync(src, 'utf8').replace(/from 'claude-code\/shader'/g, `from '${pathToFileURL(path.join(here, 'shim.mjs')).href}'`))
const mod = await import(pathToFileURL(tmp).href)
fs.unlinkSync(tmp)
const rig = mod.default.passes.find(b => b.kind === 'buffer' && b.opts.float)
;[rig.w, rig.h] = rig.opts.size
rig.data = new Float32Array(rig.w * rig.h * 4)
const w = 800, h = 500
const sched = (k) => (process.env[k] ?? '0:0').split(',').map(s => s.split(':').map(Number))
const at = (list, t) => list.filter(([t0]) => t0 <= t).at(-1)?.[1] ?? 0
const yaws = sched('YAW'), pits = sched('PITCH')
Object.assign(S.knobs, { mlon: 0, mlat: 0, slon: 1, slat: 0, rate: 1, cloud: 1, yaw: 0, pitch: 0 })
const presses = JSON.parse(process.env.PRESS ?? '[]')
const pointersAt = (t, step) => {
  const out = []
  for (const p of presses) {
    if (t < p.t0 || t > p.t1 + 1) continue
    const k = Math.min(1, (Math.min(t, p.t1) - p.t0) / 0.5)
    const a = S.vec2((p.x0 + (p.x1 - p.x0) * k) * w, (p.y0 + (p.y1 - p.y0) * k) * h)
    const firstFrame = step === Math.ceil(p.t0 * 30 - 1e-9)
    out.push({ at: a, was: a, where: S.vec4(a.x / w, a.y / h, a.x / w, a.y / h), age: firstFrame ? 0 : t - p.t0, down: 1, over: p.over ?? 0, gone: t > p.t1 ? t - p.t1 : 0 })
  }
  return out
}
const run = () => {
  const data = new Float32Array(rig.w * 4)
  for (let i = 0; i < rig.w; i++) {
    const c = rig.fn({ uv: S.vec2((i + 0.5) / rig.w, 0.5), point: S.vec2(0, 0), cell: S.vec2(i, 0), pixel: S.vec2(i + 0.5, 0.5), px: 1 })
    data.set([c.x, c.y, c.z, c.w], i * 4)
  }
  return data
}
const D = 180 / Math.PI
for (let step = 0; step / 30 <= +T + 1e-9; step++) {
  const t = step / 30
  S.knobs.yaw = at(yaws, t)
  S.knobs.pitch = at(pits, t)
  S.set({ size: S.vec2(w, h), time: t, dt: 1 / 30, first: step === 0, pointers: pointersAt(t, step) })
  rig.data = run()
  if (step % 3 === 0) {
    const c = (i) => rig.at(S.vec2(i, 0))
    console.log(`t ${t.toFixed(1)}  view ${(c(10).x * D).toFixed(1)}, ${(c(10).y * D).toFixed(1)}  pad ${c(16).x.toFixed(0)} ${(c(16).y * D).toFixed(1)},${(c(16).z * D).toFixed(1)} lift ${c(16).w.toFixed(1)}  w ${c(18).x.toFixed(2)} arr ${c(18).y.toFixed(0)}`)
  }
}
