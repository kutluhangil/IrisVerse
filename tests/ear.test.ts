// Real recordings through the same code that runs in the AudioWorklet.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Ear, type EarMessage } from '../src/audio/ear.ts'
import { hz, listen, load, median, mix, room } from './kit.ts'

const kinds = (hits: { kind: string }[]) => hits.map((h) => h.kind)
const gestures: [string, 'snap' | 'clap'][] = [
  ['validation/208875', 'clap'], ['validation/463685', 'clap'], ['validation/868384', 'clap'],
  ['validation/496088', 'snap'], ['validation/503122', 'snap'], ['validation/796088', 'snap'],
  ['validation/860147', 'snap'], ['blind/332604', 'snap'], ['blind/646704', 'snap'],
  ['blind/743671', 'snap'], ['blind/478657', 'clap'], ['blind/561089', 'clap'], ['blind/99026', 'clap'],
  ['unseen/106095', 'snap'], ['unseen/319812', 'snap'], ['unseen/789009', 'snap'],
  ['unseen/151219', 'clap'], ['unseen/213919', 'clap'], ['unseen/790714', 'clap'],
  ['rev02/734612', 'clap'], ['rev02/412060', 'clap'], ['rev02/753483', 'clap'],
  ['rev02/416928', 'snap'], ['rev02/416960', 'snap'], ['rev02/850533', 'snap'],
]

test('recognises recorded snaps and claps, one event each', () => {
  const rows = gestures.map(([name, want]) => {
    const clip = load(name)
    const { hits } = listen(mix(room(clip.length / hz + 2), clip, 1, -6))
    return { name, want, got: kinds(hits).join(' ') || 'none' }
  })
  const wrong = rows.filter((r) => r.got !== r.want)
  console.log(`  ${rows.length - wrong.length} of ${rows.length} gestures correct`, wrong)
  assert.ok(wrong.length <= 1, JSON.stringify(wrong))
})

test('ignores room tone, a fan, typing, desk knocks and paper', () => {
  const quiet = ['validation/709869', 'keyboard', 'wood', 'validation/244325', 'blind/63535', 'unseen/177611',
    'unseen/266323', 'unseen/541886', 'rustle/757230', 'rustle/511333']
  for (const name of quiet) {
    const clip = load(name)
    for (const db of [-8, -20, -32]) {
      const { hits } = listen(mix(room(clip.length / hz + 2), clip, 1, db))
      assert.deepEqual(kinds(hits), [], `${name} at ${db} dBFS`)
    }
  }
  for (const db of [-80, -60, -48]) {
    const { hits, frames } = listen(room(6, db))
    assert.deepEqual(hits, [])
    assert.ok(frames.every((f) => f.level === 0), `noise at ${db} dBFS moved the eye`)
  }
})

test('speech opens the gate quickly, follows it and closes in the pause', () => {
  const clip = load('rev02/802089')
  const { frames, hits } = listen(mix(room(6), clip, 1, -14, 2.5))
  assert.deepEqual(hits, [])
  const first = frames.find((f) => f.level > 0)!
  assert.ok(first.time > 1 && first.time < 1.16, `first response at ${first.time}`)
  assert.ok(frames.filter((f) => f.speaking && f.time < 3.4).length > 120)
  assert.ok(frames.filter((f) => f.time > 4.1).every((f) => f.level === 0 && !f.speaking))
})

test('a raised voice stands out from the same talker at a normal level', () => {
  const clip = load('rev02/802089')
  const bed = room(15)
  mix(bed, clip, 1, -22, 3); mix(bed, clip, 4.6, -22, 3); mix(bed, clip, 8.2, -6, 3); mix(bed, clip, 11.8, -22, 3)
  const { frames } = listen(bed)
  const part = (from: number, key: 'level' | 'loud') =>
    median(frames.filter((f) => f.time > from + 0.2 && f.time < from + 2.8 && f.level > 0).map((f) => f[key]))
  const normal = part(4.6, 'loud'), raised = part(8.2, 'loud'), after = part(11.8, 'loud')
  console.log('  loudness normal / raised / normal again', normal, raised, after)
  assert.ok(raised > normal + 0.35)
  assert.ok(after < 0.1)
  // Stressed syllables in normal speech may flicker, but not count as raised.
  const share = (from: number) => {
    const f = frames.filter((f) => f.time > from + 0.2 && f.time < from + 2.8)
    return f.filter((f) => f.loud > 0.3).length / f.length
  }
  assert.ok(share(4.6) < 0.2 && share(8.2) > 0.5, `share of loud frames ${share(4.6)} and ${share(8.2)}`)
  assert.ok(part(8.2, 'level') > part(4.6, 'level'))
})

test('bright sounds drive the top band and vowels drive the low band', () => {
  // A 160 Hz voice shaped by two formants, as in "u" and a very bright "i".
  const vowel = (f1: number, f2: number) => {
    const pcm = room(3)
    const harmonics = Array.from({ length: 40 }, (_, k) => {
      const f = 160 * (k + 1)
      const peak = (c: number, w: number) => 1 / (1 + ((f - c) / w) ** 2)
      return { f, a: peak(f1, 120) + peak(f2, 260) * 0.9 + 0.03 }
    })
    for (let i = hz; i < 2.5 * hz; i++)
      for (const { f, a } of harmonics) pcm[i] += 0.05 * a * Math.sin((2 * Math.PI * f * i) / hz + f)
    return listen(pcm).frames.filter((x) => x.time > 1.4 && x.time < 2.3 && x.level > 0)
  }
  const dark = vowel(320, 800), light = vowel(300, 4200)
  assert.ok(median(dark.map((f) => f.bands[0])) > median(light.map((f) => f.bands[0])))
  assert.ok(median(light.map((f) => f.bands[2])) > median(dark.map((f) => f.bands[2])) + 0.2)
  assert.ok(median(light.map((f) => f.bright)) > median(dark.map((f) => f.bright)))
})

test('snap and clap are reported within 110 ms, during speech as well', () => {
  const bed = room(9)
  mix(bed, load('rev02/802089'), 1, -24, 3)
  mix(bed, load('rev02/416928'), 5, -8)
  mix(bed, load('rev02/753483'), 7, -4)
  const { hits } = listen(bed)
  assert.deepEqual(kinds(hits), ['snap', 'clap'])
  const at = [load('rev02/416928'), load('rev02/753483')].map((c) => {
    let i = 0; c.forEach((v, k) => { if (Math.abs(v) > Math.abs(c[i])) i = k }); return i / hz
  })
  const delays = [hits[0].time - 5 - at[0], hits[1].time - 7 - at[1]]
  console.log('  delay after the peak (ms)', delays.map((d) => Math.round(d * 1000)))
  for (const d of delays) assert.ok(d > 0 && d < 0.11)
})

test('a quiet microphone and a noisy room both work without any setup', () => {
  const clip = load('rev02/802089')
  for (const [peak, floor] of [[-54, -84], [-42, -76], [-20, -50], [-20, -42]]) {
    const bed = room(14, floor)
    mix(bed, clip, 2, peak, 3); mix(bed, clip, 6, peak, 3)
    const talk = listen(bed).frames.filter((f) => f.time > 6.2 && f.time < 9)
    const active = talk.filter((f) => f.level > 0.1).length / talk.length
    assert.ok(active > 0.5, `active ${active} with speech at ${peak} and room at ${floor}`)
  }
})

test('results do not depend on packet size', () => {
  const bed = room(5)
  mix(bed, load('rev02/802089'), 0.8, -18, 2); mix(bed, load('clap'), 3.4, -6)
  assert.deepEqual(listen(bed, 128), listen(bed, 997))
})

test('calibration learns the room and the voice, and fails without speech', () => {
  const log: EarMessage[] = []
  const ear = new Ear(hz, (m) => log.push(m))
  const phase = () => { const f = log.findLast((m) => m.type === 'frame'); return f?.type === 'frame' ? f.calibration : undefined }
  ear.calibrate()
  ear.process(room(2.1, -66))
  assert.equal(phase()?.phase, 'speech')
  const talk = room(4.2, -66, 5)
  mix(talk, load('rev02/802089'), 0, -18); mix(talk, load('rev02/802089'), 2.2, -18)
  ear.process(talk)
  assert.equal(phase()?.phase, 'done')
  assert.ok(phase()!.snrDb! > 9)
  ear.calibrate(); ear.process(room(6.2, -66))
  assert.equal(phase()?.phase, 'failed')
})
