import { AudioEngine, MicFailure } from '../audio/engine.ts'
import type { EarMessage } from '../audio/ear.ts'
import { session } from './session.ts'
import { get, set } from './store.ts'

/** Below this an input is not quiet but dead. Even a silent room is louder. */
const DEAD_DB = -92
const KEY = 'irisverse-mic'
let aliveAt = 0

/** Connects the microphone to the session. The scene never sees raw audio. */
function hear(message: EarMessage) {
  if (message.type === 'hit') {
    session.hits++
    session.lastHit = message.kind
    session.reactor.hit(message.kind, message.level)
    return
  }
  session.hearing = message
  if (message.db > DEAD_DB) aliveAt = message.time
  const silent = message.time - aliveAt > 2
  if (silent !== get().silent) set({ silent })
  const { phase, progress } = message.calibration
  const shown = get().tuning
  // Calibration is the only part React shows, so only its steps reach the store.
  if (phase !== shown.phase || Math.abs(progress - shown.progress) > 0.02) set({ tuning: { phase, progress } })
}
export const engine = new AudioEngine(hear, () => {
  release()
  set({ mic: 'lost' })
})
function release() {
  session.micLive = false
  session.hearing = undefined
  aliveAt = 0
  set({ tuning: { phase: 'idle', progress: 0 }, silent: false })
}
function remembered() {
  try {
    return localStorage.getItem(KEY) ?? undefined
  } catch {
    return undefined
  }
}

/** Names are only revealed after access was granted, so this runs once live. */
async function listInputs() {
  const all = await navigator.mediaDevices.enumerateDevices()
  const inputs = all
    // Chrome lists the system default twice, once under an alias.
    .filter((d) => d.kind === 'audioinput' && d.label && d.deviceId !== 'default' && d.deviceId !== 'communications')
    .map((d) => ({ id: d.deviceId, label: d.label.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') }))
  const { id, label } = engine.input
  const open = inputs.find((d) => d.id === id) ?? inputs.find((d) => label.includes(d.label))
  set({ inputs, input: open?.id ?? id, inputName: open?.label ?? label })
}
export function watchInputs() {
  const update = () => {
    if (session.micLive) void listInputs()
  }
  navigator.mediaDevices?.addEventListener('devicechange', update)
  return () => navigator.mediaDevices?.removeEventListener('devicechange', update)
}

export async function openMic(id = remembered()) {
  if (get().mic === 'asking') return
  release()
  set({ mic: 'asking' })
  try {
    if (!(await engine.start(id))) return
    session.demo.stop()
    session.micLive = true
    set({ mic: 'live', demo: false })
    await listInputs()
  } catch (error) {
    release()
    set({ mic: error instanceof MicFailure ? error.reason : 'failed' })
  }
}
export function chooseMic(id: string) {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // Without storage the choice lasts for this visit.
  }
  void openMic(id)
}
export function closeMic() {
  engine.stop()
  release()
  set({ mic: 'off' })
}
