/**
 * Frame times of the production build with the frame limit lifted.
 *   node tests/performance.ts high 1728x1117@2 [seconds per station]
 * Run it alone: anything else on the graphics card changes the result.
 */
import { chromium } from 'playwright'
import { preview } from 'vite'

const [tier = 'high', screen = '1728x1117@2', seconds = '2'] = process.argv.slice(2)
const [, width, height, ratio] = screen.match(/(\d+)x(\d+)@([\d.]+)/)!.map(Number)
const port = 4950 + Math.floor(Math.random() * 40)
const server = await preview({ preview: { port, strictPort: true }, logLevel: 'error' })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: ratio })
const from = Date.now()
await page.goto(`http://localhost:${port}/?inspect&quality=${tier}`)
await page.waitForSelector('.hud[data-ready=true]', { timeout: 30000 })
const boot = Date.now() - from
await page.waitForTimeout(2500)
declare const __irisverse: any
const stations: [string, number, string?][] = [
  ['eye', 0], ['iris', 0.3], ['passage', 0.44], ['pupil', 0.52], ['exit', 0.62], ['universe', 0.78], ['other eye', 1], ['planet', 0.76, 'viridian'],
]
const rows = []
for (const [name, p, planet] of stations)
  rows.push({ name, ...(await page.evaluate(async ([p, planet, seconds]) => {
    __irisverse.session.progress = p
    __irisverse.store.setState({ planet: planet ?? null })
    // Sound is on, since that is how the scene is used.
    __irisverse.session.demo.say('loud', 9)
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const times: number[] = []
    let last = performance.now()
    // Frames queue up without a limiter, so the queue is drained from the start.
    const start = last + (planet ? 2400 : 700)
    const until = start + (seconds as number) * 1000
    while (last < until) {
      await new Promise(requestAnimationFrame)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
      const now = performance.now()
      if (last > start) times.push(now - last)
      last = now
    }
    times.sort((a, b) => a - b)
    const at = (q: number) => +times[Math.floor((times.length - 1) * q)].toFixed(1)
    return { median: at(0.5), p95: at(0.95), worst: at(1), fps: Math.round(1000 / at(0.5)) }
  }, [p, planet ?? null, +seconds] as const)) })
const size = await page.evaluate(() => { const c = document.querySelector('canvas')!; return `${c.width}x${c.height}` })
console.log(`${tier}, window ${screen}, canvas ${size}, ready after ${boot} ms`)
console.table(rows)
await browser.close()
await server.close()
process.exit(0)
