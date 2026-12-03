// node landmask.mjs <map.rgb> <out land.js>
// The land the storms feel, for the mod: the night map (hooks/night.js) drawn 3600 by 1400 (shot.cjs, then
// `ffmpeg -i map.png -f rawvideo -pix_fmt rgb24 map.rgb`), read as the shader reads it (land where blue is over 0.07
// to 0.12, or the lights are strong), averaged over cells half a degree square from 80 N to 60 S, each kept as a digit
// 0 (sea) to 9 (land), the digits run-length coded: a digit, then how many more follow in two base-36 places.
// The shader reads the map itself; the mod reads this, so a click on a storm says what the shader shows, near enough.
import fs from 'node:fs'
import path from 'node:path'

const [src, out] = process.argv.slice(2)
const W = 3600
const H = 1400
const raw = fs.readFileSync(src)
if (raw.length !== W * H * 3) throw new Error('want a 3600x1400 rgb24 map')
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const NX = 720
const NY = 280
const sum = new Float64Array(NX * NY)
const cnt = new Float64Array(NX * NY)
// the world is the left 2700: 7.5 a degree across, 10 a degree down
for (let y = 0; y < H; y++) {
  for (let x = 0; x < 2700; x++) {
    const o = (y * W + x) * 3
    const land = Math.max(smooth(0.07, 0.12, raw[o + 2] / 255), smooth(0.15, 0.3, raw[o] / 255))
    const i = Math.min(NX - 1, Math.floor(((x + 0.5) / 7.5) * 2))
    const j = Math.min(NY - 1, Math.floor(((y + 0.5) / 10) * 2))
    sum[j * NX + i] += land
    cnt[j * NX + i] += 1
  }
}
const digits = Array.from(sum, (s, k) => Math.round((s / cnt[k]) * 9))
let code = ''
for (let k = 0; k < digits.length; ) {
  let n = 1
  while (k + n < digits.length && digits[k + n] === digits[k] && n < 1296) n++
  code += digits[k] + (n - 1).toString(36).padStart(2, '0')
  k += n
}
fs.writeFileSync(out, `// The land the storms feel (0 sea to 9 land, half a degree square, 80 N to 60 S, west to east from 180 W), from the night map, drawn by tools/landmask.mjs. Do not edit by hand.\nexport const LAND = ${JSON.stringify(code)}\n`)
fs.writeFileSync(path.join(path.dirname(out), 'land.d.ts'), 'export declare const LAND: string\n')
console.log('cells', digits.length, 'land', digits.filter(d => d > 4).length, 'code', code.length)
