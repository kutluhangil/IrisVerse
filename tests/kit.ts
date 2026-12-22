import { readFileSync } from 'node:fs'
import { Ear, type EarMessage, type Hearing, type Hit } from '../src/audio/ear.ts'

export const hz = 48000
export function load(name: string): Float32Array {
  const b = readFileSync(new URL(`./fixtures/${name}.wav`, import.meta.url))
  const pcm = new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length - (b.length % 2)))
  return Float32Array.from(pcm, (v) => v / 32768)
}
/** Deterministic room tone at an RMS level in dBFS. */
export function room(seconds: number, db = -72, seed = 1) {
  const gain = 10 ** (db / 20) * Math.sqrt(12)
  return Float32Array.from(
    { length: Math.round(hz * seconds) },
    () => gain * ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 - 0.5),
  )
}
/** Adds a clip at a time and peak level. */
export function mix(bed: Float32Array, clip: Float32Array, at: number, peakDb: number, seconds = Infinity) {
  let top = 0
  for (const v of clip) top = Math.max(top, Math.abs(v))
  const gain = 10 ** (peakDb / 20) / top
  const start = Math.round(at * hz)
  const n = Math.min(clip.length, bed.length - start, Math.round(seconds * hz))
  for (let i = 0; i < n; i++) bed[start + i] += clip[i] * gain
  return bed
}
export function listen(pcm: Float32Array, packet = 128, rate = hz) {
  const log: EarMessage[] = []
  const ear = new Ear(rate, (m) => log.push(m))
  for (let i = 0; i < pcm.length; i += packet) ear.process(pcm.subarray(i, i + packet))
  return {
    frames: log.filter((m): m is Hearing => m.type === 'frame'),
    hits: log.filter((m): m is Hit => m.type === 'hit'),
  }
}
export const median = (v: number[]) => v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0
