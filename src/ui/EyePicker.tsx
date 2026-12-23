import { EYE_IDS, realms } from '../core/realms.ts'
import { useStore } from '../core/store.ts'
import { prefetchEye, switchEye } from '../fx/eyeLoader.ts'
import { text } from './text.ts'

const base = import.meta.env.BASE_URL

/** Top-center glass bar letting visitors switch between 5 realistic macro human eyes & universes. */
export function EyePicker() {
  const { eye, eyeSwitching, chapter, lang } = useStore()
  const t = text[lang]
  const visible = chapter === 'eye'
  const active = realms[eye]

  return (
    <nav
      className="eye-picker"
      data-on={visible}
      data-busy={eyeSwitching}
      inert={!visible}
      aria-label={t.eyes}
    >
      <div className="eye-swatches" role="radiogroup" aria-label={t.eyes}>
        {EYE_IDS.map((id) => {
          const r = realms[id]
          const selected = id === eye
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${r.eyeName[lang]} — ${r.realmName[lang]}`}
              title={`${r.eyeName[lang]} · ${r.realmName[lang]}`}
              className="eye-swatch"
              onPointerEnter={() => prefetchEye(id)}
              onFocus={() => prefetchEye(id)}
              onClick={() => void switchEye(id)}
            >
              <img src={base + r.thumbFile} alt="" width={36} height={36} decoding="async" />
            </button>
          )
        })}
      </div>
      <p className="eye-label" aria-live="polite">
        <strong>{active.eyeName[lang]}</strong>
        <span>{active.realmName[lang]}</span>
      </p>
    </nav>
  )
}
