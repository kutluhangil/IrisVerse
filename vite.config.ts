import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * On a full disk iCloud empties files it has already uploaded and fetches them again later.
 * Nothing in them changes, but the watcher reports every one, and Vite restarts under an open page.
 * A file whose date and size are the same as before has not been edited, so its report is dropped.
 */
function editsOnly(): Plugin {
  const seen = new Map<string, string>()
  const stamp = (path: string) => {
    const file = statSync(path, { throwIfNoEntry: false })
    return file ? `${file.mtimeMs} ${file.size}` : ''
  }
  const remember = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (/^(node_modules|dist|\.git)$/.test(entry.name)) continue
      const path = join(folder, entry.name)
      if (entry.isDirectory()) remember(path)
      else seen.set(path, stamp(path))
    }
  }
  return {
    name: 'edits-only',
    apply: 'serve',
    configureServer({ config, watcher }) {
      remember(config.root)
      const emit = watcher.emit.bind(watcher) as (event: string, ...rest: unknown[]) => boolean
      watcher.emit = ((event: string, ...rest: unknown[]) => {
        if (event === 'change' && typeof rest[0] === 'string') {
          const path = join(rest[0])
          const now = stamp(path)
          if (now === seen.get(path)) return false
          seen.set(path, now)
        }
        return emit(event, ...rest)
      }) as typeof watcher.emit
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), editsOnly()],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three'
          if (id.includes('/node_modules/')) return 'vendor'
        },
      },
    },
  },
})
