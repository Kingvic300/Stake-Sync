import { ArrowLeft, BookOpen, Check, ChevronLeft, ChevronRight, Clock, Eye, Trophy, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Bone } from '../../components/Skeleton'
import { RetryPanel } from '../../components/RetryPanel'
import { Button } from '../../components/ui'
import { api, ApiError, apiFile } from '../../lib/api'
import { cx } from '../../lib/format'
import { gsap, prefersMotion, useGSAP } from '../../lib/gsap'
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
  book: { title: string; format: 'pdf' | 'docx' | 'txt' | 'md'; pageCount: number }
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

function Frame({ id, title, children, right }: { id: string; title?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-ground">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-ground/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
          <Link to={`/c/${encodeURIComponent(id)}`} aria-label="Back to the challenge" className="grid size-10 place-items-center rounded-full hover:bg-tile">
            <ArrowLeft size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{title ?? 'Reading'}</p>
          </div>
          {right}
        </div>
      </header>
      <main id="main" className="flex-1 pb-16">
        {children}
      </main>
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
  const turnTimer = useRef<number | undefined>(undefined)

  const ping = useCallback(async () => {
    if (preview || document.visibilityState !== 'visible') return
    lastPing.current = Date.now()
    try {
      const r = await api<PingResult>(`/reading/${encodeURIComponent(id)}/ping`, { method: 'POST', body: { page: pageRef.current } })
      setProgress(r.progress)
      setSynced(Date.now())
      setCheck((c) => (r.check ? (c?.token === r.check.token ? { ...c, overdue: r.check.overdue } : { ...r.check, receivedAt: Date.now() }) : null))
    } catch (e) {
      // Closed day or a lost connection: say so once; the next ping tries again.
      if (e instanceof ApiError && e.code === 'not_running') toast({ tone: 'info', title: 'Today’s reading has closed', body: e.message, inbox: false })
    }
  }, [id, preview, toast])

  // Steady pings while open, and one as soon as the tab is visible again.
  useEffect(() => {
    if (preview) return
    void ping()
    const every = window.setInterval(() => void ping(), PING_MS)
    const onVis = () => {
      setVisible(document.visibilityState === 'visible')
      if (document.visibilityState === 'visible') void ping()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(every)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [ping, preview])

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
  const secs = (progress?.activeSecs ?? 0) + (running ? Math.min(PING_MS / 1000 + 15, Math.round((now - synced) / 1000)) : 0)
  const goal = t.minMinutes * 60
  const total = last - first + 1
  const seen = progress?.pagesSeen.length ?? 0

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
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (quizOpen || check || (e.target as HTMLElement).closest('input, textarea')) return
      if (e.key === 'ArrowRight') setPage((p) => Math.min(last, p + 1))
      if (e.key === 'ArrowLeft') setPage((p) => Math.max(first, p - 1))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [first, last, quizOpen, check])

  return (
    <Frame
      id={id}
      title={t.book.title}
      right={
        preview ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-tile px-3 py-1.5 text-sm font-semibold">
            <Eye size={15} /> Host preview
          </span>
        ) : (
          <span className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold tabular', overdue ? 'bg-miss-soft text-miss' : 'bg-cobalt-soft text-cobalt-deep')}>
            <Clock size={15} /> {mins(secs)}/{t.minMinutes} min
          </span>
        )
      }
    >
      {!preview && progress && (
        <section className="mx-auto mt-4 max-w-3xl px-4">
          <div className="rounded-2xl bg-surface p-4 ring-1 ring-line/70 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-slate">Day {t.day}</p>
                <p className="font-semibold">
                  Pages {first}–{last}
                </p>
              </div>
              <QuizButton progress={progress} onOpen={() => setQuizOpen(true)} />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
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

      <section className="mx-auto mt-4 max-w-3xl px-4">
        {t.book.format === 'pdf' ? <PdfView id={id} page={page} /> : <TextView id={id} page={page} first={first} last={last} />}
        <nav aria-label="Pages" className="sticky bottom-4 mx-auto mt-4 flex w-fit items-center gap-2 rounded-full bg-ink/95 p-1.5 text-white shadow-(--shadow-sheet) backdrop-blur">
          <button type="button" onClick={() => go(page - 1)} disabled={page <= first} aria-label="Previous page" className="grid size-10 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30">
            <ChevronLeft size={20} />
          </button>
          <span className="min-w-28 text-center text-sm font-semibold tabular">
            Page {page} <span className="text-white/60">of {last}</span>
            {!preview && progress?.pagesSeen.includes(page) && <Check size={14} className="ml-1 inline text-calm" />}
          </span>
          <button type="button" onClick={() => go(page + 1)} disabled={page >= last} aria-label="Next page" className="grid size-10 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30">
            <ChevronRight size={20} />
          </button>
        </nav>
      </section>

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
      <span className="inline-flex items-center gap-1.5 rounded-full bg-calm-soft px-3.5 py-2 text-sm font-semibold text-calm">
        <Trophy size={16} /> Quiz passed{progress.bestScore !== null && `, ${progress.bestScore}%`}
      </span>
    )
  }
  if (progress.quiz === 'failed') {
    return <span className="rounded-full bg-miss-soft px-3.5 py-2 text-sm font-semibold text-miss">No quiz tries left today</span>
  }
  return (
    <Button size="sm" disabled={progress.quiz === 'locked'} onClick={onOpen}>
      Take the quiz
    </Button>
  )
}

// ---------- pages ----------

let pdfCache: { id: string; doc: Promise<PDFDocumentProxy> } | null = null

function loadPdf(id: string) {
  if (pdfCache?.id === id) return pdfCache.doc
  const doc = (async () => {
    const [pdfjs, worker, data] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'), apiFile(`/reading/${encodeURIComponent(id)}/file`)])
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    return pdfjs.getDocument({ data: new Uint8Array(data) }).promise
  })()
  pdfCache = { id, doc }
  doc.catch(() => {
    if (pdfCache?.doc === doc) pdfCache = null
  })
  return doc
}

function PdfView({ id, page }: { id: string; page: number }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState('')
  const [drawn, setDrawn] = useState(0)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    loadPdf(id)
      .then((d) => live && setDoc(d))
      .catch((e) => live && setFailed(e instanceof ApiError ? e.message : 'We couldn’t open the book.'))
    return () => {
      live = false
    }
  }, [id, attempt])

  useEffect(() => {
    if (!doc || !canvas.current || !box.current) return
    let task: { cancel: () => void; promise: Promise<void> } | null = null
    let live = true
    void doc.getPage(page).then((p) => {
      if (!live || !canvas.current || !box.current) return
      const width = box.current.clientWidth
      const base = p.getViewport({ scale: 1 })
      const scale = width / base.width
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
      const viewport = p.getViewport({ scale: scale * dpr })
      const c = canvas.current
      c.width = Math.floor(viewport.width)
      c.height = Math.floor(viewport.height)
      c.style.width = `${Math.floor(viewport.width / dpr)}px`
      c.style.height = `${Math.floor(viewport.height / dpr)}px`
      task = p.render({ canvas: c, viewport })
      task.promise.then(() => live && setDrawn(page)).catch(() => {})
    })
    return () => {
      live = false
      task?.cancel()
    }
  }, [doc, page])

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
  return (
    <div ref={box} className="relative overflow-hidden rounded-2xl bg-surface shadow-sm ring-1 ring-line/70">
      {drawn !== page && <Bone className="absolute inset-0 rounded-none" />}
      <canvas ref={canvas} aria-label={`Page ${page}`} role="img" className={cx('block w-full', !doc && 'min-h-[70vh]')} />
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
    <article ref={el} className="min-h-[60vh] rounded-2xl bg-surface px-6 py-8 shadow-sm ring-1 ring-line/70 sm:px-12 sm:py-12">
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
    <div ref={root} className="fixed inset-0 z-[90] grid place-items-center bg-ink/60 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="check-title">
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
      <header className="sticky top-0 z-10 border-b border-line/80 bg-ground/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-4">
          <p className="flex-1 font-semibold">Day {day} quiz</p>
          <button type="button" onClick={onClose} aria-label="Close the quiz" className="grid size-10 place-items-center rounded-full hover:bg-tile">
            <X size={20} />
          </button>
        </div>
      </header>
      <div className="mx-auto max-w-2xl px-4 py-6 pb-32">
        {error ? (
          <div className="rounded-3xl bg-surface p-8 text-center ring-1 ring-line/70">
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
                <li key={i} className="rounded-2xl bg-surface p-5 ring-1 ring-line/70">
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
            <div className="fixed inset-x-0 bottom-0 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md">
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
              <li key={i} className="rounded-2xl bg-surface p-4 ring-1 ring-line/70">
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
