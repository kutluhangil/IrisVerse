import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Demo, showcase, showcaseLength } from '../src/audio/demo.ts'
import { irisZ, restZ, sampleJourney, stops, threshold, type Pose } from '../src/core/journey.ts'
import { Blinker, Gaze, maxPitch, maxYaw } from '../src/core/life.ts'
import { Governor, guessTier, ratioFor, settings, tiers } from '../src/core/quality.ts'
import { Reactor, restPupil } from '../src/core/reactor.ts'
import { VoiceTrace } from '../src/core/trace.ts'

const dt = 1 / 60
const talk = (level: number, loud: number) => ({
  level, loud, speaking: true, bands: [level, level, level * 0.5] as [number, number, number], bright: 0.4,
})
/** Runs the reactor for a while and returns the peaks. */
function run(r: Reactor, seconds: number) {
  const peak = { pupil: 0, snap: 0, punch: 0, shake: 0, waves: 0, level: 0 }
  for (let t = 0; t < seconds; t += dt) {
    r.step(dt)
    peak.pupil = Math.max(peak.pupil, r.pupil)
    peak.snap = Math.max(peak.snap, r.snap)
    peak.punch = Math.max(peak.punch, r.punch)
    peak.shake = Math.max(peak.shake, r.shake)
    peak.level = Math.max(peak.level, r.level)
    peak.waves = Math.max(peak.waves, r.waves.filter((w) => w.age >= 0).length)
  }
  return peak
}

test('speech opens the pupil, a raised voice opens it further, silence lets it rest', () => {
  const r = new Reactor()
  const rest = run(r, 2).pupil
  r.feed(talk(0.55, 0))
  const soft = run(r, 1.5).pupil
  r.feed(talk(0.95, 0.9))
  const loud = run(r, 1.5).pupil
  assert.ok(soft > rest * 1.08, `soft ${soft} against rest ${rest}`)
  assert.ok(loud - rest > (soft - rest) * 2, `loud ${loud}`)
  r.hush()
  run(r, 4)
  assert.ok(Math.abs(r.pupil - restPupil) < 0.006)
  assert.ok(r.level < 0.01 && r.loud < 0.01)
})
test('the way back to rest is gradual, never a jump', () => {
  const r = new Reactor()
  r.feed(talk(1, 1))
  run(r, 1)
  r.hush()
  let last = r.pupil
  for (let i = 0; i < 240; i++) {
    r.step(dt)
    assert.ok(Math.abs(r.pupil - last) < 0.008)
    last = r.pupil
  }
})
test('a snap flashes and a clap shocks. Only the clap moves the camera', () => {
  const a = new Reactor()
  a.hit('snap', 0.8)
  const snap = run(a, 1)
  const b = new Reactor()
  b.hit('clap', 0.8)
  const clap = run(b, 1)
  assert.ok(snap.snap > 0.8 && snap.punch === 0 && snap.shake === 0)
  assert.ok(clap.punch > 0.8 && clap.shake > 0.5 && clap.snap === 0)
  run(b, 4)
  assert.ok(b.punch < 0.01 && b.shake === 0 && b.waves.every((w) => w.age < 0))
})
test('ordinary speech sends no waves, a raised voice does', () => {
  const syllables = (level: number, loud: number) => {
    const r = new Reactor()
    let most = 0
    for (let i = 0; i < 180; i++) {
      const on = i % 18 < 10
      r.feed(talk(on ? level : 0.1, on ? loud : 0))
      r.step(dt)
      most = Math.max(most, r.waves.filter((w) => w.age >= 0).length)
    }
    return most
  }
  assert.equal(syllables(0.6, 0), 0)
  assert.ok(syllables(1, 0.9) >= 2)
})
test('a burst of hits stays within the wave slots and never drops the clap', () => {
  const r = new Reactor()
  r.hit('clap', 1)
  for (let i = 0; i < 30; i++) {
    r.hit('snap', 1)
    r.step(dt)
  }
  assert.equal(r.waves.length, 6)
  assert.ok(r.waves.some((w) => w.kind === 'clap' && w.age >= 0))
})
test('results are the same at 30 and 120 frames per second', () => {
  const at = (rate: number) => {
    const r = new Reactor()
    r.feed(talk(0.8, 0.5))
    for (let i = 0; i < rate; i++) r.step(1 / rate)
    return r
  }
  const [a, b] = [at(30), at(120)]
  assert.ok(Math.abs(a.level - b.level) < 0.01)
  assert.ok(Math.abs(a.pupil - b.pupil) < 0.004)
})

const channels = Object.keys(sampleJourney(0)) as (keyof Pose)[]
test('the camera path is continuous and only ever moves inwards', () => {
  const n = 20000
  let last = sampleJourney(0)
  for (let i = 1; i <= n; i++) {
    const now = sampleJourney(i / n)
    assert.ok(now.z <= last.z + 1e-9, `turned back at ${i / n}`)
    for (const c of channels) {
      // Relative to what is in reach at that depth, a step stays small.
      const scale = c === 'tz' ? 380 : c === 'z' ? 0.25 + Math.abs(now.z - irisZ) : 40
      assert.ok(Math.abs(now[c] - last[c]) < scale * 0.01, `${c} jumps at ${i / n}`)
    }
    last = now
  }
})
test('the pupil is crossed exactly at the threshold, on the axis', () => {
  assert.ok(sampleJourney(threshold - 0.001).z > irisZ)
  assert.ok(sampleJourney(threshold + 0.001).z < irisZ)
  const at = sampleJourney(threshold)
  assert.ok(Math.hypot(at.x, at.y) < restPupil * 0.2)
  assert.ok(at.near < 0.01, 'the near plane would cut the iris')
  assert.equal(sampleJourney(0).z, restZ)
})
test('the universe is present before the pupil is crossed and the iris is gone after', () => {
  assert.ok(sampleJourney(threshold).cosmos > 0)
  assert.equal(sampleJourney(stops.universe).cosmos, 1)
  assert.equal(sampleJourney(0).cosmos, 0)
  assert.equal(sampleJourney(0).crystal, 0)
})
test('scrolling back retraces the way in', () => {
  const there = Array.from({ length: 101 }, (_, i) => ({ ...sampleJourney(i / 100) }))
  for (let i = 100; i >= 0; i--) assert.deepEqual({ ...sampleJourney(i / 100) }, there[i])
})

test('the gaze follows the pointer and stays within anatomical limits', () => {
  const gaze = new Gaze()
  const settle = (x: number, y: number) => {
    for (let i = 0; i < 90; i++) {
      const { yaw, pitch } = gaze.step(dt, x, y, 1)
      assert.ok(Math.abs(yaw) <= maxYaw + 1e-6 && Math.abs(pitch) <= maxPitch + 1e-6)
    }
    return { ...gaze.look }
  }
  assert.ok(settle(1, 0).yaw > 0.1)
  assert.ok(settle(-1, 0).yaw < -0.1)
  assert.ok(settle(0, 1).pitch < -0.05)
  settle(50, -50)
})
test('every blink closes the eye completely, at any frame rate', () => {
  for (const rate of [24, 30, 60, 144]) {
    const lids = new Blinker()
    let top = 0
    let blinks = 0
    for (let i = 0; i < rate * 60; i++) {
      const v = lids.step(1 / rate, true)
      if (v > 0) top = Math.max(top, v)
      else if (top > 0) {
        assert.ok(top > 0.99, `only ${top} at ${rate} frames per second`)
        top = 0
        blinks++
      }
    }
    assert.ok(blinks > 6)
  }
})
test('a clap is followed by exactly one reflexive blink, after the shock', () => {
  const r = new Reactor()
  r.hit('clap', 0.9)
  const at: number[] = []
  for (let t = 0; t < 3; t += dt) {
    r.step(dt)
    if (r.flinch) at.push(t)
  }
  assert.equal(at.length, 1)
  assert.ok(at[0] > 0.35 && at[0] < 0.7)
})
test('blinks come at human intervals and always end open', () => {
  const lids = new Blinker()
  let closed = 0
  for (let t = 0; t < 120; t += dt) closed += lids.step(dt, true) > 0.9 ? dt : 0
  assert.ok(lids.count > 14 && lids.count < 45, `${lids.count} in two minutes`)
  assert.ok(closed / lids.count < 0.12)
  const still = new Blinker()
  for (let t = 0; t < 30; t += dt) assert.equal(still.step(dt, false), 0)
})
test('quality drops on slow frames, ignores hitches and does not oscillate', () => {
  const slow = new Governor('high')
  let at = 0
  for (let i = 0; i < 400 && slow.tier === 'high'; i++) {
    slow.sample(1 / 24)
    at += 1 / 24
  }
  assert.equal(slow.tier, 'medium')
  assert.ok(at < 5, `took ${at} s`)
  const hitch = new Governor('high')
  for (let i = 0; i < 600; i++) hitch.sample(i % 200 === 0 ? 0.6 : 1 / 60)
  assert.equal(hitch.tier, 'high')
  // This device manages medium only. It may try high once, then settles.
  const edge = new Governor('medium')
  let changes = 0
  for (let i = 0; i < 60 * 180; i++) if (edge.sample(tiers.indexOf(edge.tier) > 1 ? 1 / 30 : 1 / 60)) changes++
  assert.equal(edge.tier, 'medium')
  assert.ok(changes <= 2, `${changes} changes`)
})
test('a device that is a little too slow loses resolution first and keeps its tier', () => {
  const g = new Governor('high')
  let first
  for (let i = 0; i < 400 && !first; i++) first = g.sample(1 / 38)
  assert.deepEqual(first, { tier: 'high', scale: 0.8 })
  // And a very weak one ends on the last step instead of stuttering on.
  const weak = new Governor('low')
  for (let i = 0; i < 600; i++) weak.sample(1 / 20)
  assert.deepEqual([weak.tier, weak.scale], ['low', 0.55])
})
test('the first guess fits the graphics card', () => {
  assert.equal(guessTier('ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro)', 12, false), 'high')
  assert.equal(guessTier('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', 8, false), 'low')
  assert.equal(guessTier('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 8, false), 'medium')
  assert.equal(guessTier('Apple GPU', 6, true), 'medium')
  assert.equal(guessTier('Mali-G57', 8, true, 4), 'low')
})
test('the pixel ratio respects the device and the budget', () => {
  assert.equal(ratioFor('high', 1280, 720, 1), 1)
  assert.equal(ratioFor('ultra', 1280, 720, 2), 2)
  const big = ratioFor('high', 3840, 2160, 2)
  assert.ok(3840 * 2160 * big * big <= settings.high.pixels * 1.01)
})

test('the demo enters through the same door as the microphone', () => {
  const r = new Reactor()
  const hits: string[] = []
  const demo = new Demo((kind, level) => {
    hits.push(kind)
    r.hit(kind, level)
  }, () => 0.5)
  demo.play(true)
  let soft = 0
  let loud = 0
  for (let t = 0; t < showcaseLength; t += dt) {
    const frame = demo.step(dt)
    if (t < 4) soft = Math.max(soft, frame.level)
    else loud = Math.max(loud, frame.loud)
  }
  assert.deepEqual(hits, showcase.flatMap((c) => ('hit' in c ? [c.hit] : [])))
  assert.ok(soft > 0.2 && loud > 0.4)
  demo.stop()
  assert.equal(demo.step(dt).level, 0)
  assert.equal(demo.busy, false)
})
test('the voice ring stores envelopes only, and nothing while it is quiet', () => {
  const v = new VoiceTrace()
  for (let i = 0; i < 300; i++) v.step(dt, i * dt, 0, 0.4)
  assert.equal(v.written, 0)
  for (let i = 0; i < 300; i++) v.step(dt, 5 + i * dt, 0.6, 0.4)
  assert.ok(v.written > 100 && v.written < 260)
})
