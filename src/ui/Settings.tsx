import { chooseMic, engine } from '../core/mic.ts'
import type { QualityMode } from '../core/quality.ts'
import { set, useStore } from '../core/store.ts'
import { text } from './text.ts'

const modes: readonly QualityMode[] = ['auto', 'low', 'medium', 'high', 'ultra']
export function Settings() {
  const { panel, lang, quality, tier, mic, tuning, inputs, input } = useStore()
  const t = text[lang]
  const open = panel === 'settings'
  const busy = tuning.phase === 'silence' || tuning.phase === 'speech'
  const says = { idle: t.tuneHint, silence: t.tuneQuiet, speech: t.tuneSpeak, done: t.tuneDone, failed: t.tuneFailed }
  const other = lang === 'tr' ? 'en' : 'tr'
  return (
    <div className="corner">
      <button className="plain" lang={other} aria-label={t.language} onClick={() => set({ lang: other })}>
        {other.toUpperCase()}
      </button>
      <button className="plain" aria-expanded={open} aria-controls="settings" onClick={() => set({ panel: open ? null : 'settings' })}>
        {t.settings}
      </button>
      {open && (
        <div className="sheet" id="settings">
          <fieldset>
            <legend>{t.quality}</legend>
            {modes.map((mode) => (
              <label key={mode}>
                <input type="radio" name="quality" checked={quality === mode}
                  onChange={() => set(mode === 'auto' ? { quality: mode } : { quality: mode, tier: mode, scale: 1 })} />
                {t.tiers[mode]}
                {mode === 'auto' && quality === 'auto' && <small>{t.tiers[tier]}</small>}
              </label>
            ))}
          </fieldset>
          {inputs.length > 0 && (
            <fieldset>
              <legend>{t.microphone}</legend>
              {inputs.map((d) => (
                <label key={d.id}>
                  <input type="radio" name="input" checked={input === d.id} onChange={() => chooseMic(d.id)} />
                  <span>{d.label}</span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="tune">
            <button disabled={mic !== 'live'} onClick={() => engine.send(busy ? 'cancel' : 'calibrate')}>
              {busy ? t.cancel : t.tune}
            </button>
            <p role="status">{says[tuning.phase]}</p>
            {busy && <progress value={tuning.progress} max={1} />}
          </div>
        </div>
      )}
    </div>
  )
}
