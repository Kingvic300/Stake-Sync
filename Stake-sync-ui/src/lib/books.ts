import type { PDFDocumentProxy } from 'pdfjs-dist'
import { api, apiFile } from './api'

/*
 * Book loading shared by the reader and the challenge lists. The lists warm it in the background
 * (prefetchReading), so opening the reader finds the PDF engine and today's pages already here.
 */

/*
 * The legacy build: pdf.js 6 calls brand-new JavaScript (Map.getOrInsertComputed and others) that
 * most browsers don't have yet, which left pages stuck on "Drawing page 1". The legacy build carries
 * fallbacks for them, in both the page and the worker.
 */
let pdfjsReady: Promise<typeof import('pdfjs-dist')> | null = null
export function pdfjs() {
  pdfjsReady ??= Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]).then(([m, worker]) => {
    m.GlobalWorkerOptions.workerSrc = worker.default
    return m
  })
  return pdfjsReady
}

/** Open documents by key: a book's chunk ("id#3") or, for books that can't be chunked, the whole file. */
const docs = new Map<string, Promise<PDFDocumentProxy>>()
const KEEP = 8

function openPdf(key: string, path: string) {
  const hit = docs.get(key)
  if (hit) {
    // Most recently used goes last, so the oldest is dropped first.
    docs.delete(key)
    docs.set(key, hit)
    return hit
  }
  const doc = Promise.all([pdfjs(), apiFile(path)]).then(
    ([m, data]) =>
      m.getDocument({
        data: new Uint8Array(data),
        // Fonts, character maps, colour profiles and image decoders for scanned books (see vite.config.ts).
        cMapUrl: '/pdfjs/cmaps/',
        cMapPacked: true,
        standardFontDataUrl: '/pdfjs/standard_fonts/',
        wasmUrl: '/pdfjs/wasm/',
        iccUrl: '/pdfjs/iccs/',
      }).promise,
  )
  docs.set(key, doc)
  doc.catch(() => {
    if (docs.get(key) === doc) docs.delete(key)
  })
  while (docs.size > KEEP) docs.delete(docs.keys().next().value!)
  return doc
}

export const loadChunk = (id: string, index: number) => openPdf(`${id}#${index}`, `/reading/${encodeURIComponent(id)}/chunks/${index}`)
export const loadWhole = (id: string) => openPdf(`${id}#all`, `/reading/${encodeURIComponent(id)}/file`)

interface TodayPages {
  book: { format: string; chunkPages?: number }
  pages: [number, number]
  progress: unknown
}

const warmed = new Set<string>()

/**
 * Loads a reading challenge's book for today in the background: the PDF engine, then the chunk
 * holding today's first page (which also makes the API cache it for everyone). Once per challenge
 * per visit, when the browser is idle; a failure only means the reader loads it on open instead.
 */
export function prefetchReading(id: string) {
  if (warmed.has(id)) return
  warmed.add(id)
  const run = async () => {
    const t = await api<TodayPages>(`/reading/${encodeURIComponent(id)}/today`)
    if (t.book.format !== 'pdf' || !t.progress) return
    if (!t.book.chunkPages) return void loadWhole(id)
    await loadChunk(id, Math.floor((t.pages[0] - 1) / t.book.chunkPages))
  }
  const start = () => void run().catch(() => warmed.delete(id))
  if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 4000 })
  else setTimeout(start, 1500)
}
