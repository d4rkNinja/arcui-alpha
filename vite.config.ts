import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Parallel QA servers turn hot reload off so one person's edit does not reload another's page mid-test.
  server: { hmr: !process.env.NO_HMR },
  // Only the app page is an entry: screenshot sheets and scratch builds hold HTML the scanner should not crawl.
  optimizeDeps: { entries: ['index.html'] },
})
