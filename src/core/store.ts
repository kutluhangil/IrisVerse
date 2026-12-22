import { create } from 'zustand'
import type { MicError } from '../audio/engine.ts'
import type { QualityMode, Tier } from './quality.ts'
import type { Lang } from '../ui/text.ts'
import type { Calibration } from '../audio/voice.ts'
import type { PlanetId } from '../universe/catalog.ts'

export type MicState = 'off' | 'asking' | 'live' | MicError | 'lost'
export type Chapter = 'eye' | 'iris' | 'passage' | 'universe' | 'core'
interface State {
  ready: boolean
  mic: MicState
  /** Microphones to choose from, known once access is granted. */
  inputs: readonly { id: string; label: string }[]
  input: string
  inputName: string
  /** The open microphone delivers nothing at all: muted, or a closed laptop. */
  silent: boolean
  demo: boolean
  panel: 'sounds' | 'settings' | null
  lang: Lang
  quality: QualityMode
  tier: Tier
  /** Share of the tier's resolution, set by the governor. */
  scale: number
  chapter: Chapter
  planet: PlanetId | null
  hover: PlanetId | null
  tuning: Pick<Calibration, 'phase' | 'progress'>
  lost: boolean
}
export const useStore = create<State>(() => ({
  ready: false,
  mic: 'off',
  inputs: [],
  input: '',
  inputName: '',
  silent: false,
  demo: false,
  panel: null,
  lang: 'en',
  quality: 'auto',
  tier: 'high',
  scale: 1,
  chapter: 'eye',
  planet: null,
  hover: null,
  tuning: { phase: 'idle', progress: 0 },
  lost: false,
}))
export const set = useStore.setState
export const get = useStore.getState
