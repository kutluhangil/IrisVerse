import { useEffect, useRef, useState } from 'react'
import { chooseMic, closeMic, openMic } from '../core/mic.ts'
import { session } from '../core/session.ts'
import { set, useStore } from '../core/store.ts'
import { text } from './text.ts'

/** Shows what the scene hears: the level as a ring, gestures by name. */
function useHearing(active: boolean) {
  const ring = useRef<HTMLSpanElement>(null)
  const [heard, setHeard] = useState<'snap' | 'clap' | 'beat' | 'loud' | null>(null)
  useEffect(() => {
    if (!active) return
    let frame = 0
    let hits = session.hits
    let until = 0
    let shown: typeof heard = null
    const show = (value: typeof heard) => {
      if (value !== shown) setHeard((shown = value))
    }
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      const { reactor, hearing, micLive } = session
      // Any sound moves the ring, recognised or not: proof that the input works.
      const heardNow = micLive && hearing ? Math.min(1, Math.max(0, (hearing.db - hearing.floor - 4) / 34)) : 0
      ring.current?.style.setProperty('--level', Math.max(reactor.level, heardNow).toFixed(3))
      if (session.hits !== hits) {
        hits = session.hits
        until = now + 1100
        show(session.lastHit ?? null)
      } else if (now > until) show(reactor.loud > 0.45 ? 'loud' : null)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      setHeard(null)
    }
  }, [active])
  return { ring, heard }
}

export function Dock() {
  const { mic, demo, panel, lang, inputs, input, inputName, silent } = useStore()
  const t = text[lang]
  const live = mic === 'live'
  const { ring, heard } = useHearing(true)
  const failed = mic !== 'off' && mic !== 'asking' && mic !== 'live'
  const label = heard ? t.heard[heard] : live ? t.micLive : mic === 'asking' ? t.micAsking : failed ? t.retry : t.micOn
  const open = panel === 'sounds'
  const device = live ? inputName : ''
  const auto = () => {
    session.demo.play(!demo)
    set({ demo: !demo })
  }
  return (
    <div className="dock">
      {failed && (
        <p className="notice" role="alert">
          {t.errors[mic]}
        </p>
      )}
      {live && silent && (
        <div className="notice" role="alert">
          <p>{t.silent(device || t.microphone)}</p>
          {inputs.length > 1 && (
            <>
              <p>{t.silentTry}</p>
              <div className="choices">
                {inputs.filter((d) => d.id !== input).map((d) => (
                  <button key={d.id} onClick={() => chooseMic(d.id)}>{d.label}</button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {open && (
        <div className="sheet" id="sounds">
          {(['soft', 'loud'] as const).map((kind, i) => (
            <button key={kind} onClick={() => session.demo.say(kind)}>
              {t.sounds[kind]} <kbd>{i + 1}</kbd>
            </button>
          ))}
          {(['snap', 'clap'] as const).map((kind, i) => (
            <button key={kind} onClick={() => session.demo.hit(kind)}>
              {t.sounds[kind]} <kbd>{i + 3}</kbd>
            </button>
          ))}
          <button className="wide" aria-pressed={demo} onClick={auto}>
            {demo ? t.sounds.stop : t.sounds.auto}
          </button>
        </div>
      )}
      <div className="controls">
        <button className="mic" data-state={failed ? 'failed' : mic} data-heard={heard ?? undefined}
          aria-label={live ? t.micOff : label} title={live ? t.micOff : t.private}
          onClick={() => (live || mic === 'asking' ? closeMic() : void openMic())}>
          <span className="ring" ref={ring}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="9" y="3.5" width="6" height="11" rx="3" />
              <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
            </svg>
          </span>
          <span className="label">{label}{device && <small>{device}</small>}</span>
        </button>
        <button className="plain" aria-expanded={open} aria-controls="sounds" onClick={() => set({ panel: open ? null : 'sounds' })}>
          {t.demo}
        </button>
      </div>
      <span className="sr" role="status">{heard ? t.heard[heard] : ''}</span>
    </div>
  )
}
