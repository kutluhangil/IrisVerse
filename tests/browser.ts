/**
 * Drives the production build in a real Chrome. Usage:
 *   npm run test:browser             all groups
 *   node tests/browser.ts eye mic    some groups
 * The microphone is Chrome's fake device playing recorded speech and gestures,
 * so the real getUserMedia, AudioWorklet and scene are under test.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright'
import { preview } from 'vite'
import { hz, load, mix, room } from './kit.ts'

const port = 4100 + Math.floor(Math.random() * 800)
const url = `http://localhost:${port}/?inspect&quality=${process.env.QUALITY ?? 'medium'}`
const flags = ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio']
const failures: string[] = []
let passed = 0
async function check(name: string, run: () => Promise<string | void> | string | void) {
  try {
    const note = await run()
    passed++
    console.log(`ok    ${name}${note ? `  (${note})` : ''}`)
  } catch (error) {
    failures.push(name)
    console.log(`FAIL  ${name}\n      ${String((error as Error).message).split('\n').slice(0, 6).join('\n      ')}`)
  }
}

/** Timeline of the fake microphone in seconds. Chrome loops the file. */
const script = { normal: [5, 7.5], again: [8.5, 11], loud: [12, 14.5], snap: 17, clap: 19.5, length: 23 } as const
function recording(dead = false) {
  const bed = dead ? new Float32Array(hz * 4) : room(script.length, -70)
  const voice = load('rev02/802089')
  if (!dead) {
    mix(bed, voice, script.normal[0], -24, 2.5)
    mix(bed, voice, script.again[0], -24, 2.5)
    mix(bed, voice, script.loud[0], -7, 2.5)
    mix(bed, load('validation/496088'), script.snap, -9, 1)
    mix(bed, load('validation/208875'), script.clap, -5, 1)
  }
  const wav = Buffer.alloc(44 + bed.length * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + bed.length * 2, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(hz, 24)
  wav.writeUInt32LE(hz * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(bed.length * 2, 40)
  bed.forEach((v, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2))
  return wav
}

declare const __irisverse: any
declare global {
  interface Window { __audio: { streams: MediaStream[]; contexts: AudioContext[] } }
}
async function open(browser: Browser, options: { query?: string; init?: () => void; reducedMotion?: 'reduce' } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', reducedMotion: options.reducedMotion })
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  await page.addInitScript(() => {
    // Remember every stream and context, to see whether they are released.
    window.__audio = { streams: [], contexts: [] }
    const media = navigator.mediaDevices
    const ask = media?.getUserMedia.bind(media)
    if (media) media.getUserMedia = async (c) => {
      const s = await ask(c)
      window.__audio.streams.push(s)
      return s
    }
    const Base = window.AudioContext
    window.AudioContext = class extends Base {
      constructor(o?: AudioContextOptions) {
        super(o)
        window.__audio.contexts.push(this)
      }
    }
  })
  if (options.init) await page.addInitScript(options.init)
  await page.goto(url + (options.query ?? ''))
  return { page, problems }
}
const ready = async (page: Page) => {
  await page.waitForSelector('.hud[data-ready=true]', { timeout: 30000 })
  await page.waitForTimeout(4400)
}
const read = <T>(page: Page, f: () => T) => page.evaluate(f)
/** Real scrolling, then a wait until the smoothing has caught up. */
async function scrollTo(page: Page, p: number) {
  // Chrome may still be easing out an earlier wheel turn, which would win.
  await page.waitForFunction(() => new Promise((done) => {
    const y = scrollY
    setTimeout(() => done(scrollY === y), 250)
  }))
  await page.evaluate((p) => scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)), p)
  try {
    await page.waitForFunction((p) => Math.abs(__irisverse.session.progress - p) < 0.002, p, { timeout: 8000 })
  } catch {
    throw new Error(`stuck at ${await page.evaluate(() => JSON.stringify([__irisverse.session.progress, scrollY, document.documentElement.scrollHeight]))}, wanted ${p}`)
  }
}
const released = () => window.__audio.streams.every((s) => s.getTracks().every((t) => t.readyState === 'ended')) &&
  window.__audio.contexts.every((c) => c.state === 'closed')
/** Decodes a screenshot in a page of its own and returns grey levels. */
async function pixels(browser: Browser, shots: Buffer[], w = 320, h = 180) {
  const page = await browser.newPage()
  const out: number[][] = []
  for (const shot of shots)
    out.push(await page.evaluate(async ([data, w, h]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const c = new OffscreenCanvas(w as number, h as number).getContext('2d')!
      c.imageSmoothingQuality = 'high'
      c.drawImage(bitmap, 0, 0, w as number, h as number)
      const d = c.getImageData(0, 0, w as number, h as number).data
      return Array.from({ length: d.length / 4 }, (_, i) => Math.round(d[i * 4] * 0.3 + d[i * 4 + 1] * 0.55 + d[i * 4 + 2] * 0.15))
    }, [shot.toString('base64'), w, h] as const))
  await page.close()
  return out
}
const canvas = (page: Page) => page.screenshot({ style: '.hud, .veil { display: none !important }' })
/**
 * Share of cool iris pixels (emerald/sage/slate-blue where G or B exceeds R,
 * unlike warm eyelid skin where R > G > B) in the open picture, and how many
 * of those very places still show through when the lids are closed.
 */
async function irisVisible(browser: Browser, open: Buffer, closed: Buffer) {
  const page = await browser.newPage()
  const result = await page.evaluate(async (shots) => {
    const masks = await Promise.all(shots.map(async (data) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
      c.drawImage(bitmap, 0, 0)
      const d = c.getImageData(0, 0, bitmap.width, bitmap.height).data
      return Array.from({ length: d.length / 4 }, (_, i) => {
        const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]
        return (g > r + 4 || b > r + 10) && g > 36 && r < 145
      })
    }))
    const seen = masks[0].filter(Boolean).length
    return [seen / masks[0].length, masks[0].filter((v, i) => v && masks[1][i]).length / Math.max(seen, 1)]
  }, [open.toString('base64'), closed.toString('base64')])
  await page.close()
  return result
}
/** Median distance from the centre of the pupil to its edge, halfway up to the bright collar. */
function pupilRadius(grey: number[], cx: number, cy: number, w = 640) {
  const reach: number[] = []
  const ring = (r: number) => {
    let sum = 0
    for (let k = 0; k < 96; k++) sum += grey[Math.round(cy + Math.sin((k / 96) * Math.PI * 2) * r) * w + Math.round(cx + Math.cos((k / 96) * Math.PI * 2) * r)] / 96
    return sum
  }
  const dark = ring(18)
  const edge = dark + 0.4 * (Math.max(...Array.from({ length: 60 }, (_, i) => ring(30 + i))) - dark)
  for (let k = 0; k < 96; k++) {
    const a = (k / 96) * Math.PI * 2
    const at = (r: number) => grey[Math.round(cy + Math.sin(a) * r) * w + Math.round(cx + Math.cos(a) * r)]
    let r = 24
    while (r < 140 && (at(r) + at(r + 1) + at(r + 2) + at(r + 3)) / 4 < edge) r += 0.5
    reach.push(r)
  }
  return reach.sort((a, b) => a - b)[48]
}

const gap = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length

const groups: Record<string, () => Promise<void>> = {
  async eye() {
    const browser = await chromium.launch({ channel: 'chrome', args: flags })
    const { page, problems } = await open(browser)
    await page.waitForSelector('.hud[data-ready=true]', { timeout: 30000 })
    const waking = await page.evaluate(async () => {
      const veil = document.querySelector('.veil')!
      const rows: [number, number][] = []
      const until = performance.now() + 4400
      while (performance.now() < until) {
        await new Promise(requestAnimationFrame)
        rows.push([+getComputedStyle(veil).opacity, __irisverse.shared.uBlink.value])
      }
      return rows
    })
    await check('0  the eye is open from the first moment it is seen', () => {
      const early = waking.slice(0, waking.findIndex(([veil]) => veil < 0.02) + 45)
      assert.ok(early.every(([, lids]) => lids === 0), 'the lids moved while the picture appeared')
    })
    await check('1  the eye loads and looks at the viewer', async () => {
      const s = await read(page, () => ({ yaw: __irisverse.eyePose.yaw, pitch: __irisverse.eyePose.pitch, p: __irisverse.session.progress, chapter: __irisverse.store.getState().chapter }))
      assert.ok(Math.abs(s.yaw) < 0.02 && Math.abs(s.pitch) < 0.02)
      assert.equal(s.p, 0)
      assert.equal(s.chapter, 'eye')
    })
    await check('2a the gaze follows the mouse within its limits', async () => {
      const at = async (x: number, y: number) => {
        await page.mouse.move(x, y, { steps: 8 })
        await page.waitForTimeout(700)
        return read(page, () => ({ yaw: __irisverse.eyePose.yaw as number, pitch: __irisverse.eyePose.pitch as number }))
      }
      const left = await at(20, 400), right = await at(1260, 400), top = await at(700, 10), bottom = await at(700, 710)
      assert.ok(left.yaw < -0.08 && right.yaw > 0.08, `yaw ${left.yaw} ${right.yaw}`)
      assert.ok(top.pitch < -0.03 && bottom.pitch > 0.03, `pitch ${top.pitch} ${bottom.pitch}`)
      assert.ok([left, right, top, bottom].every((g) => Math.abs(g.yaw) <= 0.2151 && Math.abs(g.pitch) <= 0.1251))
      return `yaw ${left.yaw.toFixed(2)} to ${right.yaw.toFixed(2)} rad`
    })
    await check('2b every blink is quick and closes the eye completely', async () => {
      const tops = await page.evaluate(async () => {
        const tops: { by: string; top: number; frames: number; seconds: number }[] = []
        // Follows the lids from open to open and notes how far down they came.
        const next = async (by: string, seconds: number) => {
          let top = 0, frames = 0, began = 0
          const until = performance.now() + seconds * 1000
          // Do not count the end of a blink that is already under way.
          while (__irisverse.shared.uBlink.value > 0.001) await new Promise(requestAnimationFrame)
          while (performance.now() < until) {
            await new Promise(requestAnimationFrame)
            const v = __irisverse.shared.uBlink.value
            if (v > 0.001) { began ||= performance.now(); top = Math.max(top, v); frames += v > 0.99 ? 1 : 0 }
            else if (top) break
          }
          tops.push({ by, top, frames, seconds: (performance.now() - began) / 1000 })
        }
        await next('itself', 14)
        __irisverse.session.demo.hit('clap')
        await next('clap', 3)
        // A click during a blink does not start another one.
        await new Promise((r) => setTimeout(r, 600))
        __irisverse.blinker.next = 6
        const press = (type: string) => document.querySelector('canvas')!.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, clientX: 640, clientY: 300 }))
        press('pointerdown')
        press('pointerup')
        await next('click', 3)
        return tops
      })
      assert.ok(tops.every((t) => t.top > 0.99 && t.frames >= 2 && t.seconds < 0.42), JSON.stringify(tops))
      return tops.map((t) => `${t.by} ${Math.round(t.top * 100)} % in ${t.seconds.toFixed(2)} s`).join(', ')
    })
    await check('2c pixels: nothing of the eye shows through closed lids', async () => {
      const step = await page.evaluateHandle(() => __irisverse.blinker.step)
      const shoot = async (v: number) => {
        await page.evaluate((v) => { __irisverse.blinker.step = () => v }, v)
        await page.waitForTimeout(300)
        return canvas(page)
      }
      const [open, still] = await irisVisible(browser, await shoot(0), await shoot(1))
      await page.evaluate((step) => { __irisverse.blinker.step = step }, step)
      assert.ok(open > 0.05 && still < 0.01, `iris share ${open} open, ${still} of it left when closed`)
      return `${(open * 100).toFixed(1)} % of the picture is iris, ${(still * 100).toFixed(2)} % of that remains`
    })
    await check('2d pixels: only the lid moves, the skin around the eye stays still', async () => {
      const step = await page.evaluateHandle(() => __irisverse.blinker.step)
      const shots: Buffer[] = []
      for (const v of [0, 0.4, 1]) {
        await page.evaluate((v) => { __irisverse.blinker.step = () => v }, v)
        await page.waitForTimeout(300)
        shots.push(await canvas(page))
      }
      await page.evaluate((step) => { __irisverse.blinker.step = step }, step)
      const [open, half, shut] = await pixels(browser, shots, 320, 180)
      const change = (g: number[], x0: number, y0: number, x1: number, y1: number) => {
        let sum = 0, n = 0
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++, n++) sum += Math.abs(g[y * 320 + x] - open[y * 320 + x])
        return sum / n
      }
      const brow = [half, shut].map((g) => change(g, 0, 0, 26, 24)), cheek = [half, shut].map((g) => change(g, 0, 140, 30, 180))
      const lid = change(shut, 120, 40, 200, 100)
      assert.ok(Math.max(...brow, cheek[0]) < 6 && cheek[1] < 14, `brow ${brow}, cheek ${cheek}`)
      assert.ok(lid > 30, `lid changed by ${lid} only`)
      return `change beside the brow ${Math.max(...brow).toFixed(1)}, on the lid ${lid.toFixed(0)} of 255`
    })
    await check('2g looking down, the eye does not sink away from the lid and the lid stays up', async () => {
      const step = await page.evaluateHandle(() => __irisverse.blinker.step)
      await page.evaluate(() => { __irisverse.blinker.step = () => 0 })
      const lids: number[] = []
      for (const y of [12, 708]) {
        await page.mouse.move(600, y, { steps: 6 })
        await page.waitForTimeout(1000)
        lids.push(await read(page, () => __irisverse.shared.uLidUp.value as number))
      }
      const [g] = await pixels(browser, [await canvas(page)], 1068, 600)
      await page.evaluate((step) => { __irisverse.blinker.step = step }, step)
      const row = Array.from({ length: 256 }, (_, y) => g.slice(y * 1068 + 480, y * 1068 + 680).reduce((a, b) => a + b) / 200)
      // A dark band with light on both sides of it reads as the edge of a hole.
      let dip = 0
      for (let y = 130; y < 215; y++) dip = Math.max(dip, Math.min(Math.max(...row.slice(y - 40, y)), Math.max(...row.slice(y + 1, y + 40))) / Math.max(row[y], 1))
      assert.ok(dip < 1.7, `a dark step above the pupil, ${dip.toFixed(2)} times darker than its surroundings`)
      assert.ok(lids[0] - lids[1] < 0.07, `the lid travels ${lids[0] - lids[1]}`)
      return `step ${dip.toFixed(2)}, lid travels ${((lids[0] - lids[1]) * 50).toFixed(1)} % of the width of the iris`
    })
    await check('2f pixels: closed, the skin runs on in focus from the lid into the inner corner', async () => {
      const step = await page.evaluateHandle(() => __irisverse.blinker.step)
      await page.evaluate(() => { __irisverse.blinker.step = () => 1 })
      await page.waitForTimeout(300)
      const [g] = await pixels(browser, [await canvas(page)], 1280, 720)
      await page.evaluate((step) => { __irisverse.blinker.step = step }, step)
      const detail = (x0: number, y0: number, x1: number, y1: number) => {
        let sum = 0, n = 0
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++, n++) {
            const i = y * 1280 + x
            sum += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - 1280] - g[i + 1280])
          }
        return sum / n
      }
      const share = detail(110, 180, 250, 330) / detail(500, 180, 800, 330)
      assert.ok(share > 0.38, `the corner has ${(share * 100).toFixed(0)} % of the detail of the lid: a smudge`)
      return `${(share * 100).toFixed(0)} % of the detail of the lid`
    })
    await check('2e pixels: the pupil stays black wherever the eye looks', async () => {
      const step = await page.evaluateHandle(() => __irisverse.blinker.step)
      await page.evaluate(() => { __irisverse.blinker.step = () => 0 })
      let worst = 0
      for (const [x, y] of [[20, 360], [1260, 360], [640, 20], [640, 700], [30, 700], [1250, 20]]) {
        await page.mouse.move(x, y, { steps: 4 })
        await page.waitForTimeout(900)
        const c = await read(page, () => {
          const { view, eyePose } = __irisverse, v = view.camera.position.clone(), r = 1.66
          v.set(Math.sin(eyePose.yaw) * Math.cos(eyePose.pitch) * r, -Math.sin(eyePose.pitch) * r, Math.cos(eyePose.yaw) * Math.cos(eyePose.pitch) * r).project(view.camera)
          return { x: (v.x + 1) * 320, y: (1 - v.y) * 180 }
        })
        const [g] = await pixels(browser, [await canvas(page)], 640, 360)
        let lit = 0, n = 0
        // The lower two thirds, clear of the window mirrored in the cornea.
        for (let dy = -8; dy <= 28; dy++) for (let dx = -30; dx <= 30; dx++) if (dx * dx + dy * dy < 900) {
          n++
          if (g[Math.round(c.y + dy) * 640 + Math.round(c.x + dx)] > 58) lit++
        }
        worst = Math.max(worst, lit / n)
      }
      await page.evaluate((step) => { __irisverse.blinker.step = step }, step)
      assert.ok(worst < 0.03, `${worst} of the pupil is lit`)
      return `at most ${(worst * 100).toFixed(1)} % lit`
    })
    await check('3a pixels: speech widens the pupil, a raised voice widens it more', async () => {
      await page.mouse.move(640, 330)
      // Keep the lids open so that a blink cannot fall into a picture.
      await read(page, () => { __irisverse.blinker.step = () => 0 })
      await page.waitForTimeout(1200)
      const centre = await read(page, () => {
        const { camera } = __irisverse.view
        const v = camera.position.clone().set(0, 0, 1.66).project(camera)
        return { x: (v.x + 1) * 320, y: (1 - v.y) * 180 }
      })
      // One picture could fall into the gap between two syllables, so average five.
      const measure = async (voice?: 'soft' | 'loud') => {
        if (voice) await page.evaluate((voice) => __irisverse.session.demo.say(voice, 5), voice)
        await page.waitForTimeout(700)
        const shots: Buffer[] = []
        for (let i = 0; i < 5; i++) {
          shots.push(await canvas(page))
          await page.waitForTimeout(330)
        }
        await page.evaluate(() => __irisverse.session.demo.stop())
        await page.waitForTimeout(2200)
        const radii = (await pixels(browser, shots, 640, 360)).map((g) => pupilRadius(g, centre.x, centre.y))
        return radii.reduce((a, b) => a + b, 0) / radii.length
      }
      const rest = await measure(), soft = await measure('soft'), loud = await measure('loud')
      assert.ok(soft > rest * 1.04 && loud > soft * 1.08, `mean radii ${rest} ${soft} ${loud}`)
      return `mean radius ${rest.toFixed(1)}, ${soft.toFixed(1)}, ${loud.toFixed(1)} px`
    })
    await check('   no errors in the console', () => assert.deepEqual(problems, []))
    await browser.close()
  },

  async mic() {
    const folder = mkdtempSync(join(tmpdir(), 'irisverse-'))
    const file = join(folder, 'mic.wav')
    writeFileSync(file, recording())
    const browser = await chromium.launch({
      channel: 'chrome',
      args: [...flags, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${file}`],
    })
    const { page, problems } = await open(browser)
    await ready(page)
    /** Samples the scene every frame against the clock of the audio thread. */
    const record = (seconds: number) => page.evaluate(async (seconds) => {
      const { session, shared, store } = __irisverse
      const rows: Record<string, any>[] = []
      let hits = session.hits
      const until = performance.now() + seconds * 1000
      while (performance.now() < until) {
        await new Promise(requestAnimationFrame)
        const { reactor: r } = session
        rows.push({
          t: session.hearing?.time ?? -1, level: r.level, loud: r.loud, pupil: shared.uPupil.value, snap: r.snap, punch: r.punch, shake: r.shake,
          bands: [...r.bands], hit: session.hits !== hits ? session.lastHit : undefined, progress: session.progress, y: scrollY,
          chapter: store.getState().chapter, wave: Math.max(...r.waves.map((w: any) => (w.age >= 0 ? w.strength : 0))),
        })
        hits = session.hits
      }
      return rows
    }, seconds)
    await page.click('.mic')
    await page.waitForFunction(() => __irisverse.store.getState().mic === 'live', undefined, { timeout: 8000 })
    const rows = await record(script.length - 0.5)
    const during = ([a, b]: readonly [number, number]) => rows.filter((r) => r.t > a + 0.3 && r.t < b)
    const peak = (part: typeof rows, key: string) => Math.max(...part.map((r) => r[key]))
    const mean = (part: typeof rows, key: string) => part.reduce((s, r) => s + r[key], 0) / part.length
    const quiet = rows.filter((r) => r.t > 2 && r.t < 4.8)
    await check('3b live speech through the AudioWorklet moves pupil and iris', () => {
      const talk = during(script.again)
      assert.ok(quiet.length > 30 && peak(quiet, 'level') < 0.02, 'room tone moved the eye')
      assert.ok(peak(talk, 'pupil') > mean(quiet, 'pupil') * 1.08)
      assert.ok(Math.max(...talk.map((r) => Math.max(...r.bands))) > 0.2)
      return `pupil ${mean(quiet, 'pupil').toFixed(3)} to ${peak(talk, 'pupil').toFixed(3)}`
    })
    await check('4  louder speech is visibly stronger', () => {
      const soft = during(script.again), loud = during(script.loud)
      const rest = mean(quiet, 'pupil')
      const open = (part: typeof rows) => mean(part, 'pupil') - rest
      assert.ok(open(loud) > open(soft) * 1.5, `opening ${open(soft)} ${open(loud)}`)
      assert.ok(mean(loud, 'loud') > mean(soft, 'loud') + 0.3, `loudness ${mean(soft, 'loud')} ${mean(loud, 'loud')}`)
      assert.ok(peak(loud, 'wave') > 0, 'no visible waves')
      return `mean pupil ${mean(soft, 'pupil').toFixed(3)} against ${mean(loud, 'pupil').toFixed(3)}`
    })
    await check('5  a snap and a clap are told apart and look different', () => {
      const hits = rows.filter((r) => r.hit).map((r) => [r.hit, r.t] as const)
      assert.deepEqual(hits.map((h) => h[0]), ['snap', 'clap'], JSON.stringify(hits))
      const snap = rows.filter((r) => r.t > script.snap && r.t < script.snap + 1.5)
      const clap = rows.filter((r) => r.t > script.clap && r.t < script.clap + 1.5)
      assert.ok(peak(snap, 'snap') > 0.6 && peak(snap, 'punch') < 0.05 && peak(snap, 'shake') === 0)
      assert.ok(peak(clap, 'punch') > 0.6 && peak(clap, 'shake') > 0.4 && peak(clap, 'snap') < 0.05)
      return hits.map(([kind, t]) => `${kind} at ${t.toFixed(2)} s`).join(', ')
    })
    await check('6  no sound moves the visitor', () => {
      assert.ok(rows.every((r) => r.progress === 0 && r.y === 0 && r.chapter === 'eye'))
    })
    await scrollTo(page, 0.8)
    const inside = await record(script.length)
    await check('9  the microphone keeps working inside the universe', () => {
      assert.ok(inside.every((r) => r.chapter === 'universe' && Math.abs(r.progress - 0.8) < 0.01))
      const kinds = inside.filter((r) => r.hit).map((r) => r.hit)
      assert.ok(kinds.includes('snap') && kinds.includes('clap'), kinds.join())
      assert.ok(peak(inside, 'loud') > 0.5 && peak(inside, 'wave') > 0.6)
      return `heard ${kinds.join(', ')}`
    })
    await check('11a closing the microphone releases every resource', async () => {
      await page.click('.mic')
      await page.waitForFunction(released, undefined, { timeout: 4000 })
      const s = await read(page, () => ({ mic: __irisverse.store.getState().mic, live: __irisverse.session.micLive, streams: window.__audio.streams.length }))
      assert.deepEqual(s, { mic: 'off', live: false, streams: 1 })
    })
    await check('11b it can be opened again, and leaving the page closes it', async () => {
      await page.click('.mic')
      await page.waitForFunction(() => __irisverse.store.getState().mic === 'live')
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')))
      await page.waitForFunction(released, undefined, { timeout: 4000 })
    })
    await check('   no errors in the console', () => assert.deepEqual(problems, []))
    await browser.close()
    rmSync(folder, { recursive: true })
  },

  async inputs() {
    const folder = mkdtempSync(join(tmpdir(), 'irisverse-'))
    const file = join(folder, 'dead.wav')
    writeFileSync(file, recording(true))
    const launch = (extra: string[]) => chromium.launch({
      channel: 'chrome', args: [...flags, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...extra],
    })
    const dead = await launch([`--use-file-for-fake-audio-capture=${file}`])
    const { page } = await open(dead)
    await ready(page)
    await page.click('.mic')
    await check('12a a microphone without any signal is reported, with others to choose', async () => {
      await page.waitForSelector('.notice .choices button', { timeout: 8000 })
      assert.match((await page.textContent('.notice'))!, /sends no sound at all/)
      return `offers ${await page.locator('.notice .choices button').count()}`
    })
    await dead.close()
    const several = await launch([])
    const { page: other } = await open(several)
    await ready(other)
    await check('12b the open microphone is named and another one can be chosen', async () => {
      await other.click('.mic')
      await other.waitForSelector('.mic small')
      const first = await other.textContent('.mic small')
      await other.click('[aria-controls=settings]')
      await other.locator('label:has(input[name=input]:not(:checked))').first().click()
      await other.waitForFunction((name) => { const now = document.querySelector('.mic small')?.textContent; return now && now !== name }, first, { timeout: 6000 })
      const streams = await read(other, () => window.__audio.streams.map((s) => s.active))
      assert.deepEqual(streams, [false, true], 'the first microphone stayed open')
      return `${first} to ${await other.textContent('.mic small')}`
    })
    await check('12c any sound moves the ring, even one the eye does not react to', async () => {
      const top = await other.evaluate(async () => {
        let top = 0
        for (let i = 0; i < 180; i++) {
          await new Promise(requestAnimationFrame)
          top = Math.max(top, +document.querySelector<HTMLElement>('.ring')!.style.getPropertyValue('--level'))
        }
        return top
      })
      assert.ok(top > 0.2, `ring reached ${top}`)
    })
    await several.close()
    rmSync(folder, { recursive: true })
  },

  async denied() {
    const browser = await chromium.launch({ channel: 'chrome', args: [...flags, '--deny-permission-prompts', '--use-fake-device-for-media-stream'] })
    const { page } = await open(browser)
    await ready(page)
    await check('11c a denied microphone is explained and leaves nothing open', async () => {
      await page.click('.mic')
      await page.waitForSelector('.notice', { timeout: 8000 })
      const note = await page.textContent('.notice')
      assert.match(note!, /access is off/)
      assert.equal(await read(page, () => __irisverse.store.getState().mic), 'denied')
      await page.waitForFunction(released, undefined, { timeout: 4000 })
    })
    await check('11d everything else still works after a denial', async () => {
      await page.click('[aria-controls=sounds]')
      await page.click('#sounds button:nth-child(4)')
      await page.waitForFunction(() => __irisverse.session.reactor.punch > 0.3, undefined, { timeout: 2000 })
      await scrollTo(page, 0.76)
      assert.equal(await read(page, () => __irisverse.store.getState().chapter), 'universe')
    })
    await page.close()
    await browser.close()

    const slow = await chromium.launch({ channel: 'chrome', args: [...flags, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
    const { page: other } = await open(slow, {
      init: () => {
        const media = navigator.mediaDevices, ask = media.getUserMedia.bind(media)
        media.getUserMedia = async (c) => {
          await new Promise((done) => setTimeout(done, 900))
          return ask(c)
        }
      },
    })
    await ready(other)
    await check('11e cancelling while the browser asks releases the late stream', async () => {
      await other.click('.mic')
      await other.waitForTimeout(200)
      await other.click('.mic')
      await other.waitForFunction(() => window.__audio.streams.length === 1, undefined, { timeout: 4000 })
      await other.waitForFunction(released, undefined, { timeout: 4000 })
      assert.equal(await read(other, () => __irisverse.store.getState().mic), 'off')
    })
    await other.close()
    const { page: bare } = await open(slow, { init: () => {
      const get = HTMLCanvasElement.prototype.getContext as any
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: any[]) {
        return kind.startsWith('webgl') ? null : get.call(this, kind, ...rest)
      } as any
    } })
    await check('   without WebGL 2 there is a message instead of a blank page', async () => {
      assert.match((await bare.textContent('.halt'))!, /WebGL 2/)
    })
    await bare.close()
    const { page: weak } = await open(slow)
    await check('   automatic quality steps down on a slow device', async () => {
      await weak.goto(url.replace(/quality=\w+/, 'quality=auto'))
      await ready(weak)
      const from = await read(weak, () => ({ tier: __irisverse.store.getState().tier, width: document.querySelector('canvas')!.width }))
      // Forty extra milliseconds of work in every frame.
      await read(weak, () => {
        const load = () => {
          const until = performance.now() + 40
          while (performance.now() < until);
          requestAnimationFrame(load)
        }
        load()
      })
      await weak.waitForFunction((tier) => __irisverse.store.getState().tier !== tier, from.tier, { timeout: 12000 })
      const to = await read(weak, () => __irisverse.store.getState().tier)
      assert.equal(from.tier, 'high')
      assert.equal(to, 'medium')
      return `${from.tier} to ${to}`
    })
    await slow.close()
  },

  async journey() {
    const browser = await chromium.launch({ channel: 'chrome', args: flags })
    const { page, problems } = await open(browser)
    await ready(page)
    await page.mouse.move(640, 330)
    // Hold blinks and random glances, so that only the journey can leave a trace.
    await read(page, () => {
      __irisverse.blinker.step = () => 0
      __irisverse.view.gaze.jump = { x: 0, y: 0, wait: Infinity }
    })
    await page.waitForTimeout(1000)
    // Breath and pupil still move, over some twenty seconds. Sample that range.
    const before = [await canvas(page)]
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(2600)
      before.push(await canvas(page))
    }
    const place = () => page.evaluate(() => __irisverse.view.camera.position.toArray() as number[])
    const start = await place()
    /** Turns the wheel and logs the live camera on every frame. */
    const ride = async (direction: 1 | -1) => {
      const log = page.evaluate(async (direction) => {
        const { session, view, shared } = __irisverse
        const rows: { p: number; z: number; r: number; pupil: number }[] = []
        const end = direction > 0 ? 0.997 : 0.003
        const until = performance.now() + 25000
        while (performance.now() < until && (session.progress - end) * direction < 0) {
          await new Promise(requestAnimationFrame)
          const { x, y, z } = view.camera.position
          rows.push({ p: session.progress, z, r: Math.hypot(x, y), pupil: shared.uPupil.value })
        }
        return rows
      }, direction)
      for (let i = 0; i < 75; i++) {
        await page.mouse.wheel(0, direction * 110)
        await page.waitForTimeout(60)
      }
      await page.evaluate((d) => scrollTo(0, d > 0 ? document.documentElement.scrollHeight : 0), direction)
      return log
    }
    const inwards = await ride(1)
    await check('7  the wheel carries the camera continuously through the pupil', () => {
      const cross = inwards.findIndex((r) => r.z < 1.66)
      assert.ok(cross > 20)
      const at = inwards[cross]
      assert.ok(Math.abs(at.p - 0.5) < 0.03 && at.r < at.pupil, `crossed at ${at.p}, ${at.r} from the axis, pupil ${at.pupil}`)
      let worst = 0
      for (let i = 1; i < inwards.length; i++) {
        const [a, b] = [inwards[i - 1], inwards[i]]
        assert.ok(b.z <= a.z + 0.05, 'moved backwards')
        // Distance covered in one frame, relative to the distance to the iris.
        worst = Math.max(worst, Math.abs(b.z - a.z) / (0.25 + Math.abs(a.z - 1.66)))
      }
      assert.ok(worst < 0.35, `one frame covered ${worst}`)
      return `${inwards.length} frames, largest relative step ${worst.toFixed(3)}`
    })
    await scrollTo(page, 0.76)
    await page.waitForTimeout(500)
    const spot = (id: string) => page.evaluate((id) => {
      const { view, planets } = __irisverse
      const v = view.camera.position.clone().fromArray(planets.find((p: any) => p.id === id).position).project(view.camera)
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }
    }, id)
    await check('8a pointing at a planet marks it, a click travels there', async () => {
      let at = await spot('viridian')
      await page.mouse.move(at.x, at.y, { steps: 5 })
      await page.waitForTimeout(1500)
      at = await spot('viridian')
      await page.mouse.move(at.x, at.y, { steps: 3 })
      await page.waitForFunction(() => __irisverse.store.getState().hover === 'viridian', undefined, { timeout: 3000 })
      await page.mouse.click(at.x, at.y)
      await page.waitForFunction(() => __irisverse.store.getState().planet === 'viridian', undefined, { timeout: 2000 })
      await page.waitForTimeout(4000)
      const near = await page.evaluate(() => {
        const { view, planets } = __irisverse
        const p = planets.find((p: any) => p.id === 'viridian')
        return view.camera.position.distanceTo(view.camera.position.clone().fromArray(p.position)) / p.radius
      })
      assert.ok(near < 4.5, `${near} radii away`)
      assert.equal(await page.textContent('.caption h2'), 'Viridian')
      return `arrived ${near.toFixed(1)} radii away`
    })
    await check('8b dragging circles the planet', async () => {
      const where = () => page.evaluate(() => __irisverse.view.camera.position.toArray() as number[])
      const a = await where()
      await page.mouse.move(700, 300)
      await page.mouse.down()
      await page.mouse.move(980, 340, { steps: 12 })
      await page.mouse.up()
      await page.waitForTimeout(700)
      const b = await where()
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 15)
      assert.equal(await read(page, () => __irisverse.store.getState().planet), 'viridian')
    })
    await check('8c Escape leaves the planet, and so does scrolling', async () => {
      await page.keyboard.press('Escape')
      assert.equal(await read(page, () => __irisverse.store.getState().planet), null)
      await page.click('.atlas li:nth-child(3) button')
      assert.equal(await read(page, () => __irisverse.store.getState().planet), 'amethyst')
      await page.waitForTimeout(1500)
      await page.mouse.wheel(0, 260)
      await page.waitForFunction(() => __irisverse.store.getState().planet === null, undefined, { timeout: 3000 })
    })
    await check('8d a click in open space sends out a wave', async () => {
      await page.waitForTimeout(2500)
      await page.mouse.move(420, 60)
      await page.waitForTimeout(300)
      await page.mouse.click(420, 60)
      await page.waitForFunction(() => __irisverse.session.reactor.waves.some((w: any) => w.kind === 'touch' && w.age >= 0), undefined, { timeout: 1000 })
    })
    await page.mouse.move(640, 330)
    const space = await canvas(page)
    const outwards = await ride(-1)
    await check('10 scrolling back restores the original eye', async () => {
      await page.waitForFunction(() => __irisverse.session.progress < 0.0005, undefined, { timeout: 8000 })
      assert.ok(outwards.some((r) => r.z < 1.66) && outwards.at(-1)!.z > 1.66)
      await page.waitForTimeout(2500)
      const home = await place()
      assert.ok(home.every((v, i) => Math.abs(v - start[i]) < 0.002), `camera at ${home}, started at ${start}`)
      const [now, other, ...rest] = await pixels(browser, [await canvas(page), space, ...before])
      const nearest = (a: number[], from: number[][]) => Math.min(...from.filter((b) => b !== a).map((b) => gap(a, b)))
      const natural = Math.max(...rest.map((a) => nearest(a, rest))), after = nearest(now, rest), control = nearest(other, rest)
      assert.ok(after < natural + 2, `differs by ${after}, on its own by ${natural}`)
      assert.ok(control > after * 5, `another scene differs by ${control} only`)
      return `differs by ${after.toFixed(1)} of 255. At rest ${natural.toFixed(1)}, another scene ${control.toFixed(1)}`
    })
    await check('   no errors in the console', () => assert.deepEqual(problems, []))
    await page.close()

    const { page: still } = await open(browser, { reducedMotion: 'reduce' })
    await ready(still)
    await check('   reduced motion keeps a clap from shaking the camera', async () => {
      const moved = await still.evaluate(async () => {
        const { session, view } = __irisverse
        const roll = () => view.camera.rotation.z as number
        await new Promise((r) => setTimeout(r, 300))
        const a = roll()
        session.demo.hit('clap')
        let most = 0
        for (let i = 0; i < 40; i++) {
          await new Promise(requestAnimationFrame)
          most = Math.max(most, Math.abs(roll() - a))
        }
        return { calm: session.calm, most }
      })
      assert.ok(moved.calm && moved.most < 1e-4, JSON.stringify(moved))
    })
    await browser.close()
  },
}

const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(groups)
const server = await preview({ preview: { port, strictPort: true }, logLevel: 'error' })
for (const name of wanted) {
  try {
    await groups[name]()
  } catch (error) {
    failures.push(name)
    console.log(`FAIL  group ${name} stopped: ${(error as Error).message.split('\n')[0]}`)
  }
}
await server.close()
console.log(`${passed} passed, ${failures.length} failed`)
process.exit(failures.length ? 1 : 0)
