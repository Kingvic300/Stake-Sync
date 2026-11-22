import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { cpSync, existsSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

/**
 * pdf.js needs its font, character-map, colour-profile and wasm image decoders (JBIG2 / JPEG 2000,
 * common in scanned books) served next to the app. Copied from the installed pdfjs-dist, so they
 * always match its version. public/pdfjs is generated: it's in .gitignore.
 */
function pdfjsAssets(): Plugin {
  return {
    name: 'pdfjs-assets',
    config() {
      for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
        const from = `node_modules/pdfjs-dist/${dir}`
        if (existsSync(from)) cpSync(from, `public/pdfjs/${dir}`, { recursive: true })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [pdfjsAssets(), react(), tailwindcss()],
  // Veil only accepts its test page at exactly http://localhost:3000.
  server: { port: 3000, strictPort: true },
})
