// node dress.mjs <night.js>
// What dresses the night map as a finished plate, for the times the app shows the Svg alone (an app that plays no
// shaders, Reduce Motion, or a shader the app has stopped for being slow or flashing). build6.mjs ends the map with
// it; run on its own, this swaps it in for whatever ended a built night.js before, so the look can change without
// building the map again (and writes night-preview.svg beside it, as build6 does).
//
// It is drawn only where the shader never reads: a gold hairline round Taiwan, inside Taiwan's own margin (the
// shader reads 119.36-122.24 E, 25.44-21.86 N there: x 2718-3582, y 18-1092), and the title in the empty corner
// below it (x 2700-3600, y 1110-1400). Nothing lies on the world's edge at 180 degrees, so the Pacific there stays
// sea. The plate is stretched to the window (preserveAspectRatio none), so the text is squeezed to 0.63 of its
// height, which looks upright on a window about 16:10.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const DRESS =
  '<path d="M2709 9H3591V1101H2709Z" fill="none" stroke="#a07a36" stroke-width="2"/>' +
  '<text x="2740" y="1146" font-family="serif" font-size="28" fill="#8f8264" letter-spacing="2" transform="matrix(1 0 0 .63 0 424)">台灣 Taiwan · 500 m</text>' +
  '<g fill="#e0b25a" font-family="serif" text-anchor="middle" transform="matrix(1 0 0 .63 3150 1262)">' +
  '<text y="-14" font-size="100" letter-spacing="16">文明的星火</text>' +
  '<path d="M-250 22H250" stroke="#a07a36" stroke-width="2"/>' +
  '<text y="80" font-size="34" letter-spacing="6" fill="#d7a84f">SPARKS OF CIVILIZATION</text>' +
  '<text y="140" font-size="27" letter-spacing="2" fill="#8f8264">the Earth at night · NASA Black Marble 2016</text></g>'

// the last thing the map itself draws: Taiwan's lights, blurred
export const MAP_END = '<use href="#T" filter="url(#g)" opacity="0.6"/></g>'

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const file = process.argv[2]
  const src = fs.readFileSync(file, 'utf8')
  const head = 'export const NIGHT = '
  const at = src.indexOf(head)
  const svg = JSON.parse(src.slice(at + head.length).trim())
  const end = svg.lastIndexOf(MAP_END)
  if (end < 0 || !svg.endsWith('</svg>')) throw new Error('not a built night map')
  const out = svg.slice(0, end + MAP_END.length) + DRESS + '</svg>'
  fs.writeFileSync(file, src.slice(0, at) + head + JSON.stringify(out) + '\n')
  fs.writeFileSync(path.join(path.dirname(file), 'night-preview.svg'), out)
  console.log('svg', svg.length, '->', out.length, 'of 131072')
}
