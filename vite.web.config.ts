/* Browser-only config. Used for the live demo build and for UI screenshots. */
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: resolve('src/renderer'),
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': resolve('shared'),
      '@renderer': resolve('src/renderer/src')
    }
  },
  server: {
    port: 5273,
    strictPort: true
  },
  build: {
    outDir: resolve('dist-web'),
    emptyOutDir: true
  }
})
