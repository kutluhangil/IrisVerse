import { useEffect, useRef, useState } from 'react'
import { musicPlayer } from '../audio/player.ts'
import { soundscape } from '../audio/synth.ts'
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
      const { reactor, hearing, micLive, musicLive } = session
      const heardNow = (micLive || musicLive) && hearing ? Math.min(1, Math.max(0, (hearing.db - hearing.floor - 4) / 34)) : 0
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
  const { mic, demo, soundscape: ambientOn, music, panel, lang, inputs, input, inputName, silent } = useStore()
  const t = text[lang]
  const fileRef = useRef<HTMLInputElement>(null)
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
  const handleMic = () => {
    if (live || mic === 'asking') closeMic()
    else {
      musicPlayer.stop()
      void openMic()
    }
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
      {music.playing && (
        <div className="track-pill" role="status">
          <span className="track-name">{music.name}</span>
          <button onClick={() => musicPlayer.togglePause()}>{music.paused ? t.sounds.resumeMusic : t.sounds.pauseMusic}</button>
          <button onClick={() => musicPlayer.stop()}>{t.sounds.stopMusic}</button>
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
          <button className="wide" aria-pressed={ambientOn} onClick={() => soundscape.toggle()}>
            <span>{ambientOn ? t.sounds.soundscapeOn : t.sounds.soundscapeOff}</span>
            <kbd>M</kbd>
          </button>
          <button className="wide" onClick={() => fileRef.current?.click()}>
            {t.sounds.loadMusic}
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        className="sr"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void musicPlayer.load(f)
          e.target.value = ''
        }}
      />
      <div className="controls">
        <button className="mic" data-state={failed ? 'failed' : mic} data-heard={heard ?? undefined}
          aria-label={live ? t.micOff : label} title={live ? t.micOff : t.private}
          onClick={handleMic}>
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
        <button
          className="plain icon-pill"
          aria-pressed={ambientOn}
          aria-label={ambientOn ? t.sounds.soundscapeOn : t.sounds.soundscapeOff}
          title={`${ambientOn ? t.sounds.soundscapeOn : t.sounds.soundscapeOff} (M)`}
          onClick={() => soundscape.toggle()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 5L6 9H3v6h3l5 4V5z" />
            {ambientOn ? (
              <>
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M18.5 6a8.5 8.5 0 0 1 0 12" />
              </>
            ) : (
              <path d="M16 9l5 6m0-6l-5 6" />
            )}
          </svg>
        </button>
      </div>
      <span className="sr" role="status">{heard ? t.heard[heard] : ''}</span>
    </div>
  )
}
