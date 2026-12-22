// Adapted from sonic-sculpture, src/events.ts.
export type Kind = 'music' | 'beat' | 'drop' | 'speech' | 'snap' | 'clap' | 'silence' | 'unknown'
export interface SoundEvent {
  kind: Kind
  level: number
  time: number
  db: number
}
