import { useEffect, useRef } from 'react'
import { soundscape } from '../audio/synth.ts'
import { clamp } from '../core/math.ts'
import { realms } from '../core/realms.ts'
import { session } from '../core/session.ts'
import { set, useStore } from '../core/store.ts'
import { stopTour } from '../core/tour.ts'
import { planets, type FocusId } from '../universe/catalog.ts'
import { travelTo } from './Scroller.tsx'
import { text } from './text.ts'

const BARS = 12

/** Compact 12-bar live audio spectrum driven directly at 60fps with zero React re-renders. */
function MiniSpectrum({ active }: { active: boolean }) {
  const refs = useRef<(HTMLSpanElement | null)[]>([])
  useEffect(() => {
    if (!active) return
    let raf = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const { bands, level, snap, punch } = session.reactor
      const t = now * 0.004
      for (let i = 0; i < BARS; i++) {
        const el = refs.current[i]
        if (!el) continue
        const frac = i / (BARS - 1)
        const b = frac < 0.33 ? bands[0] : frac < 0.68 ? bands[1] : bands[2]
        const wave = 0.55 + 0.45 * Math.sin(t + i * 0.95)
        const h = clamp(0.10 + (b * 0.85 + level * 0.35 + snap * 0.4 + punch * 0.5) * wave, 0.08, 1)
        el.style.transform = `scaleY(${h.toFixed(3)})`
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active])
  return (
    <div className="spectrum" aria-hidden="true">
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} ref={(el) => { refs.current[i] = el }} />
      ))}
    </div>
  )
}

/** The worlds & cosmic core of the active eye, live telemetry, zoom controls, and a mini spectrum. */
export function Atlas() {
  const { chapter, planet, hover, lang, eye } = useStore()
  const t = text[lang]
  const realm = realms[eye]
  const tag = useRef<HTMLDivElement>(null)
  const inside = chapter === 'universe' || chapter === 'core'
  const items: readonly {
    id: FocusId
    name: typeof realm.core.name
    note: typeof realm.core.note
    telemetry: typeof realm.core.telemetry
  }[] = [
    ...planets.map((p) => ({ id: p.id as FocusId, ...realm.worlds[p.id] })),
    { id: 'core' as const, ...realm.core },
  ]
  const current = items.find((p) => p.id === planet)
  const pointed = items.find((p) => p.id === hover)

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (tag.current) tag.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
    }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [])

  const nudgeZoom = (delta: number) => {
    stopTour()
    const minZ = planet === 'core' ? 0.28 : 0.42
    session.orbit.zoom = clamp(session.orbit.zoom + delta, minZ, 1.35)
  }

  return (
    <>
      <div className="tag" ref={tag} data-on={!!pointed && pointed !== current && inside} aria-hidden="true">
        <span>{pointed?.name[lang]}</span>
      </div>
      <section className="atlas" data-on={inside} inert={!inside} aria-label={t.planets}>
        <div className="caption" data-on={!!current} aria-live="polite">
          {current && (
            <>
              <h2>{current.name[lang]}</h2>
              <p>{current.note[lang]}</p>
              <dl className="telemetry">
                {current.telemetry[lang].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="quiet">{t.drag}</p>
              <div className="caption-actions">
                <button className="plain" onClick={() => set({ planet: null })}>{t.leave}</button>
                <button className="plain icon" aria-label={t.zoomIn} title={`${t.zoomIn} (+)`} onClick={() => nudgeZoom(-0.18)}>+</button>
                <button className="plain icon" aria-label={t.zoomOut} title={`${t.zoomOut} (-)`} onClick={() => nudgeZoom(0.18)}>−</button>
                {current.id === 'echo' && (
                  <button className="plain" onClick={() => {
                    session.echoPulse = 1
                    session.reactor.emit('touch', 0.95)
                    soundscape.chime(0.75)
                  }}>
                    {t.echoPulse}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
        <ul>
          {items.map((p) => (
            <li key={p.id}>
              <button
                aria-pressed={planet === p.id}
                onPointerEnter={() => set({ hover: p.id })}
                onPointerLeave={() => set({ hover: null })}
                onClick={() => { stopTour(); set({ planet: planet === p.id ? null : p.id }) }}
              >
                {p.name[lang]}
              </button>
            </li>
          ))}
        </ul>
        <div className="atlas-foot">
          <button className="plain home" onClick={() => { set({ planet: null }); travelTo(0) }}>{t.home}</button>
          <MiniSpectrum active={inside} />
        </div>
      </section>
    </>
  )
}
