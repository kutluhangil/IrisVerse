import { useEffect, useRef } from 'react'
import { stops } from '../core/journey.ts'
import { session } from '../core/session.ts'
import { useStore, type Chapter } from '../core/store.ts'
import { travelTo } from './Scroller.tsx'
import { text } from './text.ts'

const chapters = Object.keys(stops) as Chapter[]
/** Where the visitor is on the way in. Each mark can be travelled to. */
export function Rail() {
  const { chapter, lang } = useStore()
  const t = text[lang]
  const fill = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    let last = -1
    const tick = () => {
      frame = requestAnimationFrame(tick)
      if (session.progress === last) return
      last = session.progress
      if (fill.current) fill.current.style.transform = `scaleY(${last})`
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <nav className="rail" aria-label={t.journey}>
      <span className="line"><span ref={fill} /></span>
      {chapters.map((id) => (
        <button key={id} style={{ top: `${stops[id] * 100}%` }} aria-current={chapter === id ? 'step' : undefined} onClick={() => travelTo(stops[id])}>
          <span>{t.chapters[id]}</span>
        </button>
      ))}
    </nav>
  )
}
