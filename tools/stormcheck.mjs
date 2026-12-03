// The shader's storm() against the mod's storms(), for every number.
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
const [src] = process.argv.slice(2)
const S = await import(pathToFileURL(new URL('./shim.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')).href)
const code = fs.readFileSync(src, 'utf8')
const basins = code.slice(code.indexOf('const BASINS = table('), code.indexOf('])\n', code.indexOf('const BASINS = table(')) + 3)
const i = code.indexOf('const storm = (seed: number, which: number) => {')
const body = code.slice(i, code.indexOf('\n}\n', i) + 2).replace(/: number/g, '')
const f = new Function(...Object.keys(S), `${basins}\n${body}\nreturn storm`)
const storm = f(...Object.values(S))
// the mod's, read from register.tsx the same way
const reg = fs.readFileSync(src.replace('iss.ts', 'register.tsx'), 'utf8')
const b2 = reg.slice(reg.indexOf('const BASINS:'), reg.indexOf(']\n', reg.indexOf('const BASINS:')) + 2).replace(/: readonly \(readonly \[number, number, string, string\]\)\[\]/, '')
const j = reg.indexOf('export function storms(seed: number): Storm[] {')
const b3 = reg.slice(j, reg.indexOf('\n}\n', j) + 2).replace('export ', '').replace(': Storm[]', '').replace(/: number/g, '')
const storms = new Function(`${b2}\n${b3}\nreturn storms`)()
let worst = 0
for (let seed = 0; seed < 256; seed++) for (const w of [0, 1]) {
  const a = storm(seed, w), b = storms(seed)[w]
  worst = Math.max(worst, Math.abs(a.x * 180 / Math.PI - b.lon), Math.abs(a.y * 180 / Math.PI - b.lat), Math.abs(a.z - b.strong), Math.abs(a.w - b.large))
}
console.log('worst difference', worst)
