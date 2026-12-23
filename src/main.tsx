import { createRoot } from 'react-dom/client'
import '@fontsource/marcellus/latin-400.css'
import '@fontsource/marcellus/latin-ext-400.css'
import '@fontsource-variable/hanken-grotesk/index.css'
import './styles.css'
import { App } from './App.tsx'
import { eyePose, pose, blinker, view } from './core/Director.tsx'
import { session } from './core/session.ts'
import { set, useStore } from './core/store.ts'
import { shared } from './core/uniforms.ts'
import { trace } from './core/trace.ts'
import { switchEye } from './fx/eyeLoader.ts'
import { planets } from './universe/catalog.ts'

let lang = navigator.language.startsWith('tr') ? 'tr' : 'en'
try {
  lang = localStorage.getItem('irisverse-lang') ?? lang
} catch {
  // Storage can be blocked. The browser language is a fine default.
}
set({ lang: lang === 'tr' ? 'tr' : 'en' })

// Read access for the browser tests. Nothing in the app depends on it.
if (new URLSearchParams(location.search).has('inspect'))
  Object.assign(window, { __irisverse: { session, eyePose, pose, blinker, view, shared, trace, planets, store: useStore, switchEye } })

createRoot(document.getElementById('root')!).render(<App />)
