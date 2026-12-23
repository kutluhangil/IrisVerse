import { Component, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { musicPlayer } from './audio/player.ts'
import { soundscape } from './audio/synth.ts'
import { Director } from './core/Director.tsx'
import { Governance } from './core/Governance.tsx'
import { closeMic, watchInputs } from './core/mic.ts'
import { guessTier, ratioFor, tiers, type QualityMode } from './core/quality.ts'
import { realms } from './core/realms.ts'
import { session } from './core/session.ts'
import { set, useStore } from './core/store.ts'
import { Eye } from './eye/Eye.tsx'
import { Assets } from './fx/Assets.tsx'
import { Post } from './fx/Post.tsx'
import { Atlas } from './ui/Atlas.tsx'
import { Dock } from './ui/Dock.tsx'
import { EyePicker } from './ui/EyePicker.tsx'
import { Rail } from './ui/Rail.tsx'
import { Scroller } from './ui/Scroller.tsx'
import { Settings } from './ui/Settings.tsx'
import { text } from './ui/text.ts'
import { usePointer } from './ui/usePointer.ts'
import { Passage } from './universe/Passage.tsx'
import { Universe } from './universe/Universe.tsx'

/** Reads the graphics card once, then lets go of the probe context. */
function probe() {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return name
}
function useWindow() {
  const read = () => ({ width: innerWidth, height: innerHeight, device: devicePixelRatio || 1 })
  const [size, setSize] = useState(read)
  useEffect(() => {
    const update = () => setSize(read())
    addEventListener('resize', update)
    return () => removeEventListener('resize', update)
  }, [])
  return size
}
class Boundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function Scene() {
  const tier = useStore((s) => s.tier)
  const scale = useStore((s) => s.scale)
  const { width, height, device } = useWindow()
  return (
    <Canvas flat dpr={ratioFor(tier, width, height, device, scale)}
      gl={{ antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        // Reloading is safer than rebuilding every render target by hand.
        gl.domElement.addEventListener('webglcontextlost', () => set({ lost: true }))
      }}>
      <color attach="background" args={['#000']} />
      <Suspense fallback={null}>
        <Assets>
          {(maps) => (
            <>
              <Director />
              <Eye tier={tier} {...maps} />
              <Passage tier={tier} />
              <Universe tier={tier} />
              <Post tier={tier} />
              <Governance />
            </>
          )}
        </Assets>
      </Suspense>
    </Canvas>
  )
}

export function App() {
  const { ready, lang, chapter, lost, planet, photoMode, eye } = useStore()
  const [draggingFile, setDraggingFile] = useState(false)
  const [gpu] = useState(() => {
    const name = probe()
    const wish = new URLSearchParams(location.search).get('quality') as QualityMode | null
    if (wish && wish !== 'auto' && tiers.includes(wish)) set({ quality: wish, tier: wish })
    else if (name) set({ tier: guessTier(name, navigator.hardwareConcurrency ?? 4, matchMedia('(pointer: coarse)').matches, (navigator as { deviceMemory?: number }).deviceMemory) })
    return name
  })
  const t = text[lang]
  usePointer()
  useEffect(() => {
    document.documentElement.lang = lang
    try {
      localStorage.setItem('irisverse-lang', lang)
    } catch {
      // Private windows may refuse storage. The choice then lasts one visit.
    }
  }, [lang])
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      session.calm = motion.matches
    }
    const cleanupAudio = () => {
      closeMic()
      soundscape.stop()
      musicPlayer.stop()
    }
    update()
    motion.addEventListener('change', update)
    addEventListener('pagehide', cleanupAudio)
    const unwatch = watchInputs()

    // Global drag-and-drop audio file support (MP3/WAV/OGG/M4A/FLAC).
    let dragDepth = 0
    const onEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      dragDepth++
      setDraggingFile(true)
    }
    const onOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
    }
    const onLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      dragDepth = Math.max(0, dragDepth - 1)
      if (dragDepth === 0) setDraggingFile(false)
    }
    const onDrop = (e: DragEvent) => {
      e.preventDefault()
      dragDepth = 0
      setDraggingFile(false)
      const file = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(f.name))
      if (file) void musicPlayer.load(file)
    }
    addEventListener('dragenter', onEnter)
    addEventListener('dragover', onOver)
    addEventListener('dragleave', onLeave)
    addEventListener('drop', onDrop)

    return () => {
      unwatch()
      motion.removeEventListener('change', update)
      removeEventListener('pagehide', cleanupAudio)
      removeEventListener('dragenter', onEnter)
      removeEventListener('dragover', onOver)
      removeEventListener('dragleave', onLeave)
      removeEventListener('drop', onDrop)
      cleanupAudio()
    }
  }, [])

  const stop = (message: string) => (
    <div className="halt" role="alert">
      <p>{message}</p>
      <button className="plain" onClick={() => location.reload()}>{t.reload}</button>
    </div>
  )
  if (!gpu) return stop(t.noWebgl)
  return (
    <>
      <div className="stage" data-focus={!!planet}>
        <Boundary fallback={stop(t.lost)}>
          <Scene />
        </Boundary>
      </div>
      <Scroller />
      <div className="hud" data-ready={ready} data-chapter={chapter} data-hidden={photoMode} inert={!ready || photoMode}>
        <div className="brand">
          <h1>IrisVerse</h1>
          {(chapter === 'universe' || chapter === 'core') && <p className="realm-sub">{realms[eye].realmName[lang]}</p>}
        </div>
        <EyePicker />
        <Settings />
        <Rail />
        <Atlas />
        <Dock />
        <p className="enter">{t.enter}</p>
      </div>
      {photoMode && (
        <div className="photo-bar">
          <button className="plain" onClick={() => { session.captureRequested = true }}>{t.capture} <kbd>P</kbd></button>
          <button className="plain" onClick={() => set({ photoMode: false })}>{t.showHud} <kbd>H</kbd></button>
        </div>
      )}
      {draggingFile && (
        <div className="drop-veil" aria-live="polite">
          <p>{t.dropAudio}</p>
        </div>
      )}
      <div className="veil" data-ready={ready} role="status">
        {!ready && <p>{t.loading}</p>}
      </div>
      {lost && stop(t.lost)}
    </>
  )
}
