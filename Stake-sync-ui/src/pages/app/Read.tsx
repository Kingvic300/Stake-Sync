import { ArrowLeft, BookOpen, Check, ChevronLeft, ChevronRight, Clock, Eye, Loader2, Minus, Plus, Trophy, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Assistant } from '../../components/Assistant'
import { Logo } from '../../components/Logo'
import { Bone } from '../../components/Skeleton'
import { ThemeToggle } from '../../components/ThemeToggle'
import { RetryPanel } from '../../components/RetryPanel'
import { Button } from '../../components/ui'
import { api, ApiError } from '../../lib/api'
import { cx } from '../../lib/format'
import { gsap, prefersMotion, useGSAP } from '../../lib/gsap'
import { loadChunk, loadWhole } from '../../lib/books'
import { useApiData } from '../../lib/useApiData'
import { useToast } from '../../toast/context'

interface Progress {
  activeSecs: number
  pagesSeen: number[]
  pagesLeft: number
  checksPassed: number
  checksMissed: number
  quiz: 'locked' | 'ready' | 'passed' | 'failed'
  attemptsLeft: number
  bestScore: number | null
}

interface Today {
  /** PDFs come in chunks of chunkPages pages; chunk n holds pages n × chunkPages + 1 onwards */
  book: { title: string; format: 'pdf' | 'docx' | 'txt' | 'md'; pageCount: number; chunkPages?: number }
  minMinutes: number
  checkEverySecs: number
  checkAnswerSecs: number
  plan: [number, number][]
  quiz: { passPercent: number; attempts: number }
  day: number | null
  started: boolean
  endsAt?: string
  pages: [number, number]
  progress: Progress | null
}

interface CheckAsk {
  token: string
  askedAt: string
  overdue: boolean
}

interface PingResult {
  progress: Progress
  check: CheckAsk | null
}

/** The reader pings this often while it's open and visible. */
const PING_MS = 30_000
/** Page turns ping too, but no more often than this. */
const TURN_PING_MS = 10_000
/** The longest gap between pings the server still counts as reading (MAX_PING_GAP_SECS in the API). */
const MAX_GAP_SECS = 75
/** A page counts as opened after it's been on screen this long, so a fast flick-through doesn't count. */
const DWELL_MS = 2000

const mins = (secs: number) => Math.floor(secs / 60)

/**
 * The in-app reader for reading challenges: today's pages of the host's book, active reading time
 * (only while open, with a "still reading?" check every 10 minutes), then the day's quiz.
 */
export function Read() {
  const { id = '' } = useParams()
  const src = useApiData<Today>(`/reading/${encodeURIComponent(id)}/today`)
  const t = src.data

  if (src.error) {
    return (
      <Frame id={id}>
        {src.status === 403 || src.status === 404 ? (
          <Notice title={src.status === 403 ? 'Join to read this book' : 'Book not found'} body={src.error} id={id} />
        ) : (
          <RetryPanel onRetry={src.refresh} className="mx-auto mt-10 max-w-xl" />
        )}
      </Frame>
    )
  }
  if (!t) {
    return (
      <Frame id={id}>
        <div role="status" aria-busy="true" className="mx-auto mt-6 max-w-3xl space-y-4 px-4">
          <span className="sr-only">Loading the book</span>
          <Bone className="h-20 w-full rounded-2xl" />
          <Bone className="h-[70vh] w-full rounded-2xl" />
        </div>
      </Frame>
    )
  }
  if (t.day === null) {
    return (
      <Frame id={id} title={t.book.title}>
        <Notice
          id={id}
          title={t.started ? 'This challenge has ended' : 'Reading starts on day 1'}
          body={t.started ? 'There’s nothing left to read for it.' : `On day 1 you’ll read pages ${t.plan[0][0]}–${t.plan[0][1]}. Come back when the challenge starts.`}
        />
      </Frame>
    )
  }
  return <Reader id={id} t={t} />
}

function Frame({
  id,
  title,
  subtitle,
  progress,
  children,
  right,
  help = true,
  fit = false,
}: {
  id: string
  title?: string
  subtitle?: string
  /** 0–1: how far through today's pages (or the book) the reader is */
  progress?: number
  children: React.ReactNode
  right?: React.ReactNode
  /** The help assistant; off while a quiz is open */
  help?: boolean
  /** Exactly the window's height: the page never scrolls, only the reading area inside it can. */
  fit?: boolean
}) {
  return (
    <div className={cx('flex flex-col bg-ground', fit ? 'h-dvh overflow-hidden' : 'min-h-dvh')}>
      <header className="sticky top-0 z-30 shrink-0 border-b border-line bg-ground">
        <div className="flex h-16 w-full items-center gap-2 px-4 sm:gap-3 sm:px-6">
          <Logo to="/overview" compact />
          <span className="mx-1 hidden h-7 w-px bg-line sm:block" aria-hidden />
          <Link to={`/c/${encodeURIComponent(id)}`} aria-label="Back to the challenge" className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-tile">
            <ArrowLeft size={20} />
          </Link>
          <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-cobalt-soft text-cobalt-deep md:grid" aria-hidden>
            <BookOpen size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate leading-tight font-semibold">{title ?? 'Reading'}</p>
            {subtitle && <p className="truncate text-sm leading-tight text-slate">{subtitle}</p>}
          </div>
          {right}
          <ThemeToggle />
        </div>
        {progress !== undefined && (
          <div className="h-[3px] w-full bg-line/60" role="progressbar" aria-label="Reading position" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className="h-full bg-cobalt transition-[width] duration-300 ease-out" style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }} />
          </div>
        )}
      </header>
      <main id="main" className={cx('flex-1', fit ? 'flex min-h-0 flex-col' : 'pb-16')}>
        {children}
      </main>
      {help && <Assistant />}
    </div>
  )
}

function Notice({ title, body, id }: { title: string; body: string; id: string }) {
  return (
    <div className="mx-auto mt-16 max-w-md px-4 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-cobalt-soft text-cobalt">
        <BookOpen size={26} />
      </span>
      <h1 className="mt-5 text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-slate">{body}</p>
      <Button to={`/c/${encodeURIComponent(id)}`} variant="secondary" className="mt-6">
        Back to the challenge
      </Button>
    </div>
  )
}

function Reader({ id, t }: { id: string; t: Today }) {
  const toast = useToast()
  // Hosts (not taking part) can look through the whole book; nothing is tracked for them.
  const preview = t.progress === null
  const [first, last] = preview ? [1, t.book.pageCount] : t.pages
  const [page, setPage] = useState(first)
  const [progress, setProgress] = useState<Progress | null>(t.progress)
  const [check, setCheck] = useState<(CheckAsk & { receivedAt: number }) | null>(null)
  const [quizOpen, setQuizOpen] = useState(false)
  const [synced, setSynced] = useState(() => Date.now())
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  const [now, setNow] = useState(() => Date.now())
  const pageRef = useRef(page)
  const lastPing = useRef(0)
  /** Pages shown long enough since the last answered ping, still to be reported. */
  const unsent = useRef(new Set<number>())
  /** Every page counted on this visit, so the count moves the moment a page qualifies. */
  const [opened, setOpened] = useState<Set<number>>(() => new Set())
  const turnTimer = useRef<number | undefined>(undefined)

  const ping = useCallback(async () => {
    if (preview || document.visibilityState !== 'visible') return
    lastPing.current = Date.now()
    try {
      const sent = [...unsent.current]
      const r = await api<PingResult>(`/reading/${encodeURIComponent(id)}/ping`, { method: 'POST', body: { page: pageRef.current, pages: sent } })
      for (const n of sent) unsent.current.delete(n)
      setProgress(r.progress)
      setSynced(Date.now())
      setCheck((c) => (r.check ? (c?.token === r.check.token ? { ...c, overdue: r.check.overdue } : { ...r.check, receivedAt: Date.now() }) : null))
    } catch (e) {
      // Closed day or a lost connection: say so once; the next ping tries again.
      if (e instanceof ApiError && e.code === 'not_running') toast({ tone: 'info', title: 'Today’s reading has closed', body: e.message, inbox: false })
    }
  }, [id, preview, toast])

  /**
   * Hidden, closed or left: count the time read so far and stop the server's clock, so time away is
   * never counted. The next visible ping starts a new stretch.
   */
  const pause = useCallback(() => {
    if (preview) return
    const sent = [...unsent.current]
    void api<PingResult>(`/reading/${encodeURIComponent(id)}/ping`, { method: 'POST', body: { page: pageRef.current, pause: true, pages: sent }, keepalive: true })
      .then((r) => {
        for (const n of sent) unsent.current.delete(n)
        setProgress(r.progress)
      })
      .catch(() => {})
  }, [id, preview])

  // Steady pings while open, one as soon as the tab is visible again, and a pause when it isn't.
  useEffect(() => {
    if (preview) return
    void ping()
    const every = window.setInterval(() => void ping(), PING_MS)
    const onVis = () => {
      setVisible(document.visibilityState === 'visible')
      if (document.visibilityState === 'visible') {
        setSynced(Date.now()) // the on-screen clock restarts here, like the server's
        void ping()
      } else pause()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', pause)
    return () => {
      window.clearInterval(every)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', pause)
      pause() // leaving the reader inside the app
    }
  }, [ping, pause, preview])

  // Page turns are reported quickly so the pages-read count keeps up.
  useEffect(() => {
    pageRef.current = page
    if (preview) return
    window.clearTimeout(turnTimer.current)
    const wait = Math.max(0, TURN_PING_MS - (Date.now() - lastPing.current))
    turnTimer.current = window.setTimeout(() => void ping(), wait)
    return () => window.clearTimeout(turnTimer.current)
  }, [page, ping, preview])

  // The on-screen timer runs between pings.
  useEffect(() => {
    const t1 = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t1)
  }, [])

  const checkLeft = check ? Math.max(0, t.checkAnswerSecs - Math.round((now - check.receivedAt) / 1000)) : null
  const overdue = Boolean(check && (check.overdue || checkLeft === 0))
  const running = !preview && visible && !overdue && progress?.quiz !== 'passed'
  // Between pings the clock runs on from the last answer, but never past what the server will count
  // for one gap (MAX_PING_GAP_SECS there), so it doesn't jump back when the next answer arrives.
  const secs = (progress?.activeSecs ?? 0) + (running ? Math.min(MAX_GAP_SECS, Math.max(0, Math.round((now - synced) / 1000))) : 0)
  const goal = t.minMinutes * 60
  const total = last - first + 1
  // A page shown for DWELL_MS while the clock runs is opened: reported with the next ping, counted now.
  useEffect(() => {
    if (!running) return
    const t = window.setTimeout(() => {
      unsent.current.add(page)
      setOpened((o) => (o.has(page) ? o : new Set(o).add(page)))
    }, DWELL_MS)
    return () => window.clearTimeout(t)
  }, [page, running])
  const seenPages = new Set([...(progress?.pagesSeen ?? []), ...[...opened].filter((n) => n >= first && n <= last)])
  const seen = seenPages.size

  useEffect(() => {
    if (check && !check.overdue) navigator.vibrate?.(200)
  }, [check?.token]) // eslint-disable-line react-hooks/exhaustive-deps

  async function answer() {
    if (!check) return
    try {
      const r = await api<PingResult>(`/reading/${encodeURIComponent(id)}/check`, { method: 'POST', body: { token: check.token } })
      setProgress(r.progress)
      setSynced(Date.now())
      lastPing.current = Date.now()
      setCheck(null)
      if (overdue) toast({ tone: 'info', title: 'Timer running again', body: 'The time while the check was unanswered didn’t count.', inbox: false })
    } catch (e) {
      toast({ tone: 'error', title: 'That didn’t go through', body: e instanceof ApiError ? e.message : 'Please try again.', inbox: false })
    }
  }

  const go = (n: number) => setPage(Math.min(last, Math.max(first, n)))
  const [zoom, setZoom] = useState(() => {
    try {
      const z = Number(localStorage.getItem('stakesync.readerZoom'))
      return z >= 0 && z < ZOOMS.length ? z : 1
    } catch {
      return 1
    }
  })
  const setZoomSaved = (z: number) => {
    const next = Math.min(ZOOMS.length - 1, Math.max(0, z))
    setZoom(next)
    try {
      localStorage.setItem('stakesync.readerZoom', String(next))
    } catch {
      // per-browser convenience only
    }
  }
  const [jump, setJump] = useState('')
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (quizOpen || check || (e.target as HTMLElement).closest('input, textarea')) return
      if (e.key === 'ArrowRight') setPage((p) => Math.min(last, p + 1))
      if (e.key === 'ArrowLeft') setPage((p) => Math.max(first, p - 1))
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))
      if (e.key === '-') setZoom((z) => Math.max(0, z - 1))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [first, last, quizOpen, check])

  return (
    <Frame
      id={id}
      title={t.book.title}
      subtitle={preview ? `Host preview · ${t.book.pageCount} pages` : `Day ${t.day} · pages ${first}–${last}`}
      progress={total > 1 ? (page - first) / (total - 1) : 1}
      help={!quizOpen}
      fit
      right={
        preview ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <Eye size={15} /> Host preview
          </span>
        ) : (
          <span className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold tabular', overdue ? 'bg-miss-soft text-miss' : 'bg-cobalt-soft text-cobalt-deep')}>
            <Clock size={15} /> {mins(secs)}/{t.minMinutes} min
          </span>
        )
      }
    >
      {/* Phones: progress on top, then the page. Desktop: progress in a side column, so the page gets the full height. */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:gap-6 lg:px-6 lg:pt-4">
        {!preview && progress && (
          <section className="mx-auto mt-3 w-full max-w-3xl shrink-0 px-4 lg:m-0 lg:w-80 lg:max-w-none lg:overflow-y-auto lg:px-0">
            <div className="rounded-2xl bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-slate">Day {t.day}</p>
                  <p className="font-semibold">
                    Pages {first}–{last}
                  </p>
                </div>
                <QuizButton progress={progress} onOpen={() => setQuizOpen(true)} />
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <Meter label="Reading time" value={`${mins(Math.min(secs, goal))} of ${t.minMinutes} min`} pct={secs / goal} />
                <Meter label="Pages opened" value={`${seen} of ${total}`} pct={seen / total} />
              </div>
              {progress.quiz === 'locked' && (
                <p className="mt-3 text-sm text-slate">
                  Open every page and read for {t.minMinutes} minutes to unlock the quiz. Time only counts with this page open, and every 10 minutes we’ll ask if you’re still reading.
                </p>
              )}
            </div>
          </section>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <section className="mt-3 min-h-0 w-full flex-1 px-4 lg:mt-0 lg:px-0">
            {t.book.format === 'pdf' ? (
              <PdfView id={id} page={page} chunkPages={t.book.chunkPages} pageCount={t.book.pageCount} zoom={ZOOMS[zoom].scale} />
            ) : (
              <div className="h-full overflow-y-auto">
                <div className="mx-auto" style={{ maxWidth: ZOOMS[zoom].textWidth }}>
                  <TextView id={id} page={page} first={first} last={last} />
                </div>
              </div>
            )}
          </section>

          <nav
            aria-label="Reader controls"
            className="z-20 mx-auto my-3 flex w-fit max-w-[calc(100%-2rem)] shrink-0 items-center gap-1 rounded-full bg-ink p-1.5 text-white shadow-(--shadow-sheet)"
          >
            <button type="button" onClick={() => go(page - 1)} disabled={page <= first} aria-label="Previous page" className="grid size-10 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30">
              <ChevronLeft size={20} />
            </button>
            <form
              className="flex items-center gap-1.5 px-1 text-sm font-semibold tabular"
              onSubmit={(e) => {
                e.preventDefault()
                const n = Number(jump)
                if (Number.isFinite(n) && n > 0) go(n)
                setJump('')
              }}
            >
              <label htmlFor="page-jump" className="sr-only">
                Go to page
              </label>
              <input
                id="page-jump"
                inputMode="numeric"
                value={jump}
                onChange={(e) => setJump(e.target.value.replace(/\D/g, '').slice(0, 5))}
                onBlur={() => setJump('')}
                placeholder={String(page)}
                className="h-9 w-14 rounded-lg bg-white/10 text-center text-white placeholder:text-white focus:bg-white/10 focus:outline-none focus:placeholder:text-white/70"
              />
              <span className="text-white/70">of {last}</span>
              {!preview && seenPages.has(page) && <Check size={15} aria-label="Opened" className="text-calm" />}
            </form>
            <button type="button" onClick={() => go(page + 1)} disabled={page >= last} aria-label="Next page" className="grid size-10 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30">
              <ChevronRight size={20} />
            </button>
            <span className="mx-1 h-6 w-px bg-white/10" aria-hidden />
            <button type="button" onClick={() => setZoomSaved(zoom - 1)} disabled={zoom === 0} aria-label="Smaller" className="grid size-10 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30">
              <Minus size={18} />
            </button>
            <span className="w-12 text-center text-sm font-semibold tabular" aria-live="polite">
              {ZOOMS[zoom].label}
            </span>
            <button type="button" onClick={() => setZoomSaved(zoom + 1)} disabled={zoom === ZOOMS.length - 1} aria-label="Bigger" className="grid size-10 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30">
              <Plus size={18} />
            </button>
          </nav>
        </div>
      </div>

      {check && <CheckModal overdue={overdue} left={checkLeft ?? 0} onAnswer={answer} />}
      {quizOpen && progress && (
        <Quiz
          id={id}
          day={t.day!}
          onClose={() => setQuizOpen(false)}
          onDone={(p) => {
            setProgress((prev) => (prev ? { ...prev, ...p } : prev))
          }}
        />
      )}
    </Frame>
  )
}

function Meter({ label, value, pct }: { label: string; value: string; pct: number }) {
  const done = pct >= 1
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="text-slate">{label}</span>
        <span className={cx('font-semibold tabular', done && 'text-calm')}>{value}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-tile">
        <span className={cx('block h-full rounded-full transition-[width] duration-700', done ? 'bg-calm' : 'bg-cobalt')} style={{ width: `${Math.min(100, Math.round(pct * 100))}%` }} />
      </div>
    </div>
  )
}

function QuizButton({ progress, onOpen }: { progress: Progress; onOpen: () => void }) {
  if (progress.quiz === 'passed') {
    return (
      <span className="inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-calm">
        <Trophy size={16} /> Quiz passed{progress.bestScore !== null && `, ${progress.bestScore}%`}
      </span>
    )
  }
  if (progress.quiz === 'failed') {
    return <span className="py-2 text-sm font-semibold text-miss">No quiz tries left today</span>
  }
  return (
    <Button size="sm" disabled={progress.quiz === 'locked'} onClick={onOpen}>
      Take the quiz
    </Button>
  )
}

// ---------- pages ----------

/**
 * Zoom steps, smallest to largest. 100% fits the whole page in the reading area, so nothing scrolls;
 * bigger steps scroll inside the reading area only. Text books use the matching column width.
 */
const ZOOMS = [
  { scale: 0.8, textWidth: 640, label: '80%' },
  { scale: 1, textWidth: 800, label: '100%' },
  { scale: 1.25, textWidth: 1000, label: '125%' },
  { scale: 1.5, textWidth: 1240, label: '150%' },
]


/**
 * Draws one page. With chunkPages it downloads only the chunk holding the page (a few pages), draws
 * it, then fetches the next chunk in the background so turning on is instant.
 */
function PdfView({ id, page, chunkPages, pageCount, zoom }: { id: string; page: number; chunkPages?: number; pageCount: number; zoom: number }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [whole, setWhole] = useState(!chunkPages)
  const size = whole ? pageCount : chunkPages!
  const chunk = whole ? 0 : Math.floor((page - 1) / size)
  const key = whole ? 'all' : `c${chunk}`
  const [loaded, setLoaded] = useState<{ key: string; doc: PDFDocumentProxy } | null>(null)
  const [failed, setFailed] = useState('')
  const [drawn, setDrawn] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [area, setArea] = useState({ w: 0, h: 0 })

  // Redraw when the reading area changes size (window size, the progress card growing).
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setArea({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    let live = true
    ;(whole ? loadWhole(id) : loadChunk(id, chunk))
      .then((doc) => live && setLoaded({ key, doc }))
      .catch((e) => {
        if (!live) return
        // An old book that can't be split: fall back to the whole file.
        if (e instanceof ApiError && e.code === 'no_chunks') setWhole(true)
        else setFailed(e instanceof ApiError ? e.message : 'We couldn’t open the book.')
      })
    return () => {
      live = false
    }
  }, [id, chunk, whole, key, attempt])

  const ready = loaded?.key === key ? loaded.doc : null
  useEffect(() => {
    if (!ready || !canvas.current || !area.w || !area.h) return
    let task: { cancel: () => void; promise: Promise<void> } | null = null
    let live = true
    const local = whole ? page : page - chunk * size
    const broke = () => live && setFailed('We couldn’t draw this page.')
    void ready.getPage(local).then((p) => {
      if (!live || !canvas.current) return
      const base = p.getViewport({ scale: 1 })
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
      // 100% fits the whole page in the area: the smaller of fit-to-width and fit-to-height.
      const fit = Math.min(area.w / base.width, area.h / base.height)
      const viewport = p.getViewport({ scale: fit * zoom * dpr })
      const c = canvas.current
      c.width = Math.floor(viewport.width)
      c.height = Math.floor(viewport.height)
      c.style.width = `${Math.floor(viewport.width / dpr)}px`
      c.style.height = `${Math.floor(viewport.height / dpr)}px`
      // A render that throws outright (not just rejects) must show "try again", not spin forever.
      try {
        task = p.render({ canvas: c, viewport })
      } catch {
        return broke()
      }
      task.promise
        .then(() => {
          if (!live) return
          setDrawn(page)
          // Fetch the next chunk while this page is being read.
          if (!whole && (chunk + 1) * size < pageCount) void loadChunk(id, chunk + 1).catch(() => {})
        })
        // A cancelled render (page turned mid-draw) isn't a failure.
        .catch((e: unknown) => (e as { name?: string })?.name !== 'RenderingCancelledException' && broke())
    }, broke)
    return () => {
      live = false
      task?.cancel()
    }
  }, [ready, page, area, zoom, whole, chunk, size, id, pageCount])

  if (failed) {
    return (
      <RetryPanel
        onRetry={() => {
          setFailed('')
          setAttempt((a) => a + 1)
        }}
      />
    )
  }
  const waiting = drawn !== page
  const from = whole ? 1 : chunk * size + 1
  const to = whole ? pageCount : Math.min(pageCount, from + size - 1)
  return (
    // The area fills the space between the progress card and the controls. It's measured on this outer
    // box, which never gets scrollbars: measuring the scrolling one let a scrollbar appearing shrink the
    // width, which cancelled the draw and started another, sometimes forever ("Drawing page 1").
    <div ref={box} className="relative h-full">
      {waiting && drawn === 0 && <Bone className="absolute inset-0 rounded-xl" />}
      {waiting && (
        <div role="status" className="absolute inset-0 z-10 grid place-items-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-ink/90 px-4 py-2 text-sm font-semibold text-white shadow-(--shadow-lift)">
            <Loader2 size={16} className="animate-spin" />
            {ready ? `Drawing page ${page}` : whole ? 'Loading the book' : `Loading pages ${from}–${to}`}
          </span>
        </div>
      )}
      {/* m-auto (not justify-center) keeps a zoomed-in page scrollable from its top-left corner. */}
      <div className="absolute inset-0 flex overflow-auto">
        <canvas ref={canvas} aria-label={`Page ${page}`} role="img" className={cx('m-auto block shrink-0 rounded-xl bg-white shadow-(--shadow-lift)', drawn === 0 && 'invisible')} />
      </div>
    </div>
  )
}

function TextView({ id, page, first, last }: { id: string; page: number; first: number; last: number }) {
  const [pages, setPages] = useState<Map<number, string>>(new Map())
  const [failed, setFailed] = useState(false)
  const loading = useRef(new Set<number>())
  const el = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // 20 pages at a time, starting at the one being read.
    if (pages.has(page) || loading.current.has(page)) return
    const from = page
    const to = Math.min(last, from + 19)
    for (let n = from; n <= to; n++) loading.current.add(n)
    api<{ from: number; pages: string[] }>(`/reading/${encodeURIComponent(id)}/pages?from=${from}&to=${to}`)
      .then((r) =>
        setPages((m) => {
          const next = new Map(m)
          r.pages.forEach((text, i) => next.set(r.from + i, text))
          return next
        }),
      )
      .catch(() => setFailed(true))
      .finally(() => {
        for (let n = from; n <= to; n++) loading.current.delete(n)
      })
  }, [id, page, pages, first, last])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: prefersMotion() ? 'smooth' : 'auto' })
  }, [page])

  const text = pages.get(page)
  if (failed && !text) return <RetryPanel onRetry={() => setFailed(false)} />
  return (
    <article ref={el} className="min-h-[60vh] rounded-2xl bg-surface px-6 py-8 shadow-sm sm:px-12 sm:py-12">
      {text === undefined ? (
        <div role="status" aria-busy="true" className="space-y-3">
          <span className="sr-only">Loading page</span>
          {Array.from({ length: 12 }, (_, i) => (
            <Bone key={i} className={cx('h-4', i % 4 === 3 ? 'w-2/3' : 'w-full')} />
          ))}
        </div>
      ) : (
        <div className="space-y-4 font-serif text-[18px] leading-8 whitespace-pre-wrap">
          {text.split(/\n{2,}/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
    </article>
  )
}

// ---------- still reading? ----------

function CheckModal({ overdue, left, onAnswer }: { overdue: boolean; left: number; onAnswer: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useGSAP(
    () => {
      if (!prefersMotion()) return
      gsap.from('[data-check]', { scale: 0.9, autoAlpha: 0, duration: 0.3, ease: 'back.out(1.6)' })
    },
    { scope: root },
  )
  return (
    <div ref={root} className="fixed inset-0 z-[90] grid place-items-center bg-ink/60 p-4" role="alertdialog" aria-modal="true" aria-labelledby="check-title">
      <div data-check className="w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-(--shadow-sheet)">
        <span className={cx('mx-auto grid size-14 place-items-center rounded-full', overdue ? 'bg-miss-soft text-miss' : 'bg-cobalt-soft text-cobalt')}>
          <BookOpen size={26} />
        </span>
        <h2 id="check-title" className="mt-4 text-2xl font-bold">
          {overdue ? 'Your timer is paused' : 'Still reading?'}
        </h2>
        <p className="mt-2 text-slate">
          {overdue ? 'The check wasn’t answered in time, so reading time stopped counting. Tap below to carry on.' : 'Tap below so your reading time keeps counting.'}
        </p>
        {!overdue && (
          <p className="mt-4 font-display text-4xl font-bold tabular" aria-live="polite">
            0:{String(left).padStart(2, '0')}
          </p>
        )}
        <Button
          autoFocus
          className="mt-6 w-full"
          busy={busy}
          onClick={async () => {
            setBusy(true)
            await onAnswer()
            setBusy(false)
          }}
        >
          {overdue ? 'Continue reading' : 'I’m still reading'}
        </Button>
      </div>
    </div>
  )
}

// ---------- quiz ----------

interface QuizData {
  day: number
  passPercent: number
  attemptsLeft: number
  questions: { q: string; options: string[] }[]
}

interface QuizResult {
  score: number
  right: number
  total: number
  passed: boolean
  attemptsLeft: number
  review: { yours: number; answer: number }[] | null
}

function Quiz({ id, day, onClose, onDone }: { id: string; day: number; onClose: () => void; onDone: (p: Partial<Progress>) => void }) {
  const toast = useToast()
  const [data, setData] = useState<QuizData | null>(null)
  const [error, setError] = useState('')
  const [answers, setAnswers] = useState<number[]>([])
  const [result, setResult] = useState<QuizResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    api<QuizData>(`/reading/${encodeURIComponent(id)}/quiz`)
      .then((d) => {
        if (!live) return
        setData(d)
        setAnswers(d.questions.map(() => -1))
      })
      .catch((e) => live && setError(e instanceof ApiError ? e.message : 'The quiz didn’t load. Please try again.'))
    return () => {
      live = false
    }
  }, [id, attempt])

  async function submit() {
    if (!data) return
    setBusy(true)
    try {
      const r = await api<QuizResult>(`/reading/${encodeURIComponent(id)}/quiz`, { method: 'POST', body: { answers } })
      setResult(r)
      onDone({ quiz: r.passed ? 'passed' : r.attemptsLeft === 0 ? 'failed' : 'ready', attemptsLeft: r.attemptsLeft, bestScore: r.score })
    } catch (e) {
      toast({ tone: 'error', title: 'Answers not sent', body: e instanceof ApiError ? e.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  const done = answers.length > 0 && answers.every((a) => a >= 0)
  return (
    <div className="fixed inset-0 z-[85] overflow-y-auto bg-ground" role="dialog" aria-modal="true" aria-label={`Day ${day} quiz`}>
      <header className="sticky top-0 z-10 border-b border-line bg-ground">
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-4">
          <p className="flex-1 font-semibold">Day {day} quiz</p>
          <button type="button" onClick={onClose} aria-label="Close the quiz" className="grid size-10 place-items-center rounded-full hover:bg-tile">
            <X size={20} />
          </button>
        </div>
      </header>
      <div className="mx-auto max-w-2xl px-4 py-6 pb-32">
        {error ? (
          <div className="rounded-3xl bg-surface p-8 text-center">
            <p className="font-semibold">{error}</p>
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => {
                setError('')
                setAttempt((a) => a + 1)
              }}
            >
              Try again
            </Button>
          </div>
        ) : !data ? (
          <div role="status" aria-busy="true" className="space-y-4">
            <span className="sr-only">Getting your questions ready</span>
            <p className="text-slate">Getting your questions ready…</p>
            {Array.from({ length: 4 }, (_, i) => (
              <Bone key={i} className="h-44 w-full rounded-2xl" />
            ))}
          </div>
        ) : result ? (
          <QuizOutcome
            result={result}
            data={data}
            onRetry={() => {
              setResult(null)
              setData(null)
              setAttempt((a) => a + 1)
            }}
            onClose={onClose}
          />
        ) : (
          <>
            <p className="text-slate">
              Score {data.passPercent}% or more to complete today. {data.attemptsLeft} {data.attemptsLeft === 1 ? 'try' : 'tries'} left.
            </p>
            <ol className="mt-6 space-y-4">
              {data.questions.map((q, i) => (
                <li key={i} className="rounded-2xl bg-surface p-5">
                  <fieldset>
                    <legend className="font-semibold">
                      {i + 1}. {q.q}
                    </legend>
                    <div className="mt-3 space-y-2">
                      {q.options.map((o, j) => (
                        <label
                          key={j}
                          className={cx(
                            'flex cursor-pointer items-start gap-3 rounded-xl px-4 py-3 ring-1 transition-colors',
                            answers[i] === j ? 'bg-cobalt-soft ring-cobalt' : 'ring-line hover:bg-ground',
                          )}
                        >
                          <input type="radio" name={`q${i}`} checked={answers[i] === j} onChange={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))} className="mt-1 accent-cobalt" />
                          <span>{o}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </li>
              ))}
            </ol>
            <div className="fixed inset-x-0 bottom-0 border-t border-line bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
                <span className="text-sm text-slate tabular">
                  {answers.filter((a) => a >= 0).length} of {answers.length} answered
                </span>
                <Button disabled={!done} busy={busy} onClick={submit}>
                  Submit answers
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function QuizOutcome({ result, data, onRetry, onClose }: { result: QuizResult; data: QuizData; onRetry: () => void; onClose: () => void }) {
  return (
    <div>
      <div className={cx('rounded-3xl p-8 text-center', result.passed ? 'bg-calm-soft' : 'bg-miss-soft')}>
        <p className="font-display text-6xl font-bold tabular">{result.score}%</p>
        <h2 className="mt-3 text-2xl font-bold">{result.passed ? 'Day complete' : result.attemptsLeft ? 'Not quite' : 'No tries left today'}</h2>
        <p className="mt-2 text-slate">
          {result.right} of {result.total} right.{' '}
          {result.passed
            ? 'Today counts as verified.'
            : result.attemptsLeft
              ? `You need ${data.passPercent}%. Look back over the pages, then try again (${result.attemptsLeft} ${result.attemptsLeft === 1 ? 'try' : 'tries'} left).`
              : 'Today counts as missed. A free strike covers it if you have one left.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {!result.passed && result.attemptsLeft > 0 && <Button onClick={onRetry}>Try again</Button>}
          <Button variant="secondary" onClick={onClose}>
            Back to the book
          </Button>
        </div>
      </div>
      {result.review && (
        <ol className="mt-6 space-y-3">
          {data.questions.map((q, i) => {
            const r = result.review![i]
            const ok = r.yours === r.answer
            return (
              <li key={i} className="rounded-2xl bg-surface p-4">
                <p className="font-semibold">
                  {i + 1}. {q.q}
                </p>
                <p className={cx('mt-2 text-sm', ok ? 'text-calm' : 'text-miss')}>
                  {ok ? 'Right: ' : 'Your answer: '}
                  {q.options[r.yours] ?? 'none'}
                </p>
                {!ok && <p className="mt-1 text-sm text-calm">Answer: {q.options[r.answer]}</p>}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
