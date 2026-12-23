import { create } from 'zustand'
import type { MicError } from '../audio/engine.ts'
import type { QualityMode, Tier } from './quality.ts'
import type { Lang } from '../ui/text.ts'
import type { Calibration } from '../audio/voice.ts'
import type { FocusId } from '../universe/catalog.ts'
import type { EyeId } from './realms.ts'

export type MicState = 'off' | 'asking' | 'live' | MicError | 'lost'
export type Chapter = 'eye' | 'iris' | 'passage' | 'universe' | 'core'
export interface MusicState {
  playing: boolean
  paused: boolean
  name: string
}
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
  soundscape: boolean
  music: MusicState
  tour: boolean
  photoMode: boolean
  panel: 'sounds' | 'settings' | null
  lang: Lang
  quality: QualityMode
  tier: Tier
  /** Share of the tier's resolution, set by the governor. */
  scale: number
  chapter: Chapter
  eye: EyeId
  eyeSwitching: boolean
  planet: FocusId | null
  hover: FocusId | null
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
  soundscape: false,
  music: { playing: false, paused: false, name: '' },
  tour: false,
  photoMode: false,
  panel: null,
  lang: 'en',
  quality: 'auto',
  tier: 'high',
  scale: 1,
  chapter: 'eye',
  eye: 'hazel',
  eyeSwitching: false,
  planet: null,
  hover: null,
  tuning: { phase: 'idle', progress: 0 },
  lost: false,
}))
export const set = useStore.setState
export const get = useStore.getState
