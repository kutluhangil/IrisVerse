import { useEffect, useRef } from 'react'
import { set, useStore } from '../core/store.ts'
import { planets } from '../universe/catalog.ts'
import { travelTo } from './Scroller.tsx'
import { text } from './text.ts'

/** The planets by name, and a caption for the one in focus. */
export function Atlas() {
  const { chapter, planet, hover, lang } = useStore()
  const t = text[lang]
  const tag = useRef<HTMLDivElement>(null)
  const inside = chapter === 'universe' || chapter === 'core'
  const current = planets.find((p) => p.id === planet)
  const pointed = planets.find((p) => p.id === hover)
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (tag.current) tag.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
    }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [])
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
              <p className="quiet">{t.drag}</p>
              <button className="plain" onClick={() => set({ planet: null })}>{t.leave}</button>
            </>
          )}
        </div>
        <ul>
          {planets.map((p) => (
            <li key={p.id}>
              <button aria-pressed={planet === p.id} onPointerEnter={() => set({ hover: p.id })} onPointerLeave={() => set({ hover: null })}
                onClick={() => set({ planet: planet === p.id ? null : p.id })}>
                {p.name[lang]}
              </button>
            </li>
          ))}
        </ul>
        <button className="plain home" onClick={() => { set({ planet: null }); travelTo(0) }}>{t.home}</button>
      </section>
    </>
  )
}
