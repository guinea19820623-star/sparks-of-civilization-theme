// node shot.cjs <svg> <out.png> <width> <height>: the Svg drawn by a browser, stretched as the app stretches it.
// Needs playwright-core (npm i playwright-core) and Microsoft Edge or Chrome.
const { chromium } = require('playwright-core')
;(async () => {
  const [svg, out, w, h] = process.argv.slice(2)
  const b = await chromium.launch({ channel: process.env.BROWSER ?? 'msedge' })
  const p = await b.newPage({ viewport: { width: +w || 1600, height: +h || 900 } })
  await p.goto(require('node:url').pathToFileURL(require('node:path').resolve(svg)).href)
  await p.screenshot({ path: out })
  await b.close()
})()
