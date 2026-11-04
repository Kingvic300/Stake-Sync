import { BookOpen, FileUp, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Select } from '../../components/Select'
import { Button, Field } from '../../components/ui'
import type { QuizQuestion } from '../../data/types'
import { evenPlan, parsePlan, type Book, type ReadingDraft } from '../../lib/reading'
import { api, ApiError } from '../../lib/api'
import { cx } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { useToast } from '../../toast/context'

const MAX_MB = 30

export function ReadingSetup({ r, duration, onChange }: { r: ReadingDraft; duration: number; onChange: (r: ReadingDraft) => void }) {
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const set = (patch: Partial<ReadingDraft>) => onChange({ ...r, ...patch })
  const [range, setRange] = useState<[string, string]>(['1', String(r.book?.pageCount ?? '')])

  async function upload(f: File | undefined) {
    if (!f) return
    if (f.size > MAX_MB * 1024 * 1024) {
      toast({ tone: 'error', title: 'That book is too big', body: `Books can be up to ${MAX_MB} MB.`, inbox: false })
      return
    }
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', f)
      const book = await api<Book>('/reading/books', { method: 'POST', body: form })
      setRange(['1', String(book.pageCount)])
      onChange({ ...r, book, plan: evenPlan(1, book.pageCount, duration), quiz: book.hasText ? r.quiz : 'host', questions: [] })
      toast({ title: 'Book uploaded', body: `${book.pageCount} pages, split over ${duration} ${duration === 1 ? 'day' : 'days'}. Change the pages below if you like.`, inbox: false })
    } catch (e) {
      toast({ tone: 'error', title: 'Book not uploaded', body: e instanceof ApiError ? e.message : 'Please try again.', inbox: false })
    } finally {
      setUploading(false)
      if (file.current) file.current.value = ''
    }
  }

  const parsed = r.book ? parsePlan(r.plan, r.book.pageCount) : null
  const split = () => {
    if (!r.book) return
    const a = Math.max(1, Math.min(r.book.pageCount, Number(range[0]) || 1))
    const b = Math.max(a, Math.min(r.book.pageCount, Number(range[1]) || r.book.pageCount))
    set({ plan: evenPlan(a, b, duration) })
  }

  return (
    <div className="mt-5 space-y-6">
      <div>
        <p className="text-sm font-semibold">The book</p>
        <input ref={file} type="file" accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} />
        {r.book ? (
          <div className="mt-2.5 flex items-center gap-4 rounded-2xl bg-surface p-4 ring-1 ring-line">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-cobalt-soft text-cobalt">
              <BookOpen size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{r.book.title}</span>
              <span className="text-sm text-slate">
                {r.book.pageCount} pages{r.book.format !== 'pdf' && ' (split into pages for the reader)'}
              </span>
            </span>
            <Button size="sm" variant="secondary" busy={uploading} onClick={() => file.current?.click()}>
              Replace
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => file.current?.click()}
            disabled={uploading}
            aria-busy={uploading || undefined}
            className={cx('mt-2.5 flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface px-6 py-8 text-center transition-colors hover:border-cobalt', uploading && 'is-busy')}
          >
            <FileUp size={26} className="text-cobalt" />
            <span className="font-semibold">{uploading ? 'Uploading and reading the book…' : 'Upload the book'}</span>
            <span className="text-sm text-slate">PDF, Word (.docx) or text, up to {MAX_MB} MB. Only you and the people who join can open it.</span>
          </button>
        )}
        {r.book && !r.book.hasText && (
          <p className="mt-2 text-sm text-gold-ink">This book has little selectable text (it may be a scan). It reads fine, but AI can’t write its quizzes, so you’ll write the questions.</p>
        )}
      </div>

      {r.book && (
        <>
          <div>
            <p className="text-sm font-semibold">Pages each day</p>
            <div className="mt-2.5 flex flex-wrap items-end gap-3 rounded-2xl bg-ground p-4">
              <Field label="From page">
                <input inputMode="numeric" value={range[0]} onChange={(e) => setRange([e.target.value.replace(/\D/g, ''), range[1]])} className={cx(inputClass, 'w-24')} />
              </Field>
              <Field label="To page">
                <input inputMode="numeric" value={range[1]} onChange={(e) => setRange([range[0], e.target.value.replace(/\D/g, '')])} className={cx(inputClass, 'w-24')} />
              </Field>
              <Button variant="secondary" onClick={split}>
                Split evenly over {duration} {duration === 1 ? 'day' : 'days'}
              </Button>
            </div>
            <div className="mt-3">
              <Field label={`Pages per day (${parsed?.days.length ?? 0} of ${duration} days)`} hint="One line per day, like 1-12. Skip covers and contents by starting later.">
                <textarea value={r.plan} onChange={(e) => set({ plan: e.target.value })} rows={Math.min(10, Math.max(3, duration))} className={cx(inputClass, 'font-mono text-sm')} />
              </Field>
              {parsed && parsed.bad.length > 0 && (
                <p className="mt-1.5 text-sm text-miss">
                  Check {parsed.bad.length === 1 ? 'day' : 'days'} {parsed.bad.slice(0, 5).join(', ')}: pages go from 1 to {r.book.pageCount}.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-3">
            <Field label="Reading time a day" hint="Only counted while the reader is open">
              <Select
                label="Reading time a day"
                value={String(r.minMinutes)}
                onChange={(v) => set({ minMinutes: Number(v) })}
                options={[10, 15, 20, 30, 45, 60, 90, 120, 180, 240].map((n) => ({ value: String(n), label: n < 60 ? `${n} minutes` : n === 60 ? '1 hour' : `${n / 60} hours` }))}
              />
            </Field>
            <Field label="Score to pass">
              <Select label="Score to pass" value={String(r.passPercent)} onChange={(v) => set({ passPercent: Number(v) })} options={[50, 60, 70, 80, 90, 100].map((n) => ({ value: String(n), label: `${n}%` }))} />
            </Field>
            <Field label="Quiz tries a day">
              <Select label="Quiz tries a day" value={String(r.attempts)} onChange={(v) => set({ attempts: Number(v) })} options={[1, 2, 3].map((n) => ({ value: String(n), label: n === 1 ? '1 try' : `${n} tries` }))} />
            </Field>
          </div>

          <fieldset>
            <legend className="text-sm font-semibold">Quiz questions</legend>
            <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
              {(
                [
                  ['ai', 'AI writes them', 'Fresh questions from each day’s pages, the same for everyone', !r.book.hasText],
                  ['host', 'I’ll write the questions', 'Set questions for every day, or draft them with AI and edit', false],
                ] as const
              ).map(([v, title, body, off]) => (
                <button
                  key={v}
                  type="button"
                  disabled={off}
                  onClick={() => set({ quiz: v })}
                  className={cx('rounded-2xl p-4 text-left ring-1 transition-colors disabled:opacity-40', r.quiz === v ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'bg-surface ring-line hover:bg-ground')}
                >
                  <span className="block font-semibold">{title}</span>
                  <span className="text-sm text-slate">{body}</span>
                </button>
              ))}
            </div>
            {r.quiz === 'ai' && (
              <div className="mt-3 max-w-xs">
                <Field label="Questions a day">
                  <Select label="Questions a day" value={String(r.questionsPerDay)} onChange={(v) => set({ questionsPerDay: Number(v) })} options={[3, 5, 7, 10].map((n) => ({ value: String(n), label: `${n} questions` }))} />
                </Field>
              </div>
            )}
          </fieldset>

          {r.quiz === 'host' && parsed && <QuestionEditor r={r} plan={parsed.days} duration={duration} onChange={(questions) => set({ questions })} />}
        </>
      )}
    </div>
  )
}

const blank = (): QuizQuestion => ({ q: '', options: ['', '', '', ''], answer: -1 })

function QuestionEditor({ r, plan, duration, onChange }: { r: ReadingDraft; plan: [number, number][]; duration: number; onChange: (q: QuizQuestion[][]) => void }) {
  const toast = useToast()
  const [day, setDay] = useState(0)
  const [drafting, setDrafting] = useState(false)
  const qs = r.questions[day] ?? []
  const pages = plan[day]
  const done = Array.from({ length: duration }, (_, i) => (r.questions[i] ?? []).length > 0).filter(Boolean).length

  const setDayQs = (next: QuizQuestion[]) => {
    const all = Array.from({ length: duration }, (_, i) => r.questions[i] ?? [])
    all[day] = next
    onChange(all)
  }
  const edit = (i: number, patch: Partial<QuizQuestion>) => setDayQs(qs.map((q, j) => (j === i ? { ...q, ...patch } : q)))

  async function draft() {
    if (!r.book || !pages) return
    setDrafting(true)
    try {
      const res = await api<{ questions: QuizQuestion[] }>(`/reading/books/${r.book.id}/questions`, { method: 'POST', body: { from: pages[0], to: pages[1], count: 5 } })
      setDayQs([...qs.filter((q) => q.q.trim()), ...res.questions])
      toast({ title: `Questions drafted for day ${day + 1}`, body: 'Read them over and edit anything before publishing.', inbox: false })
    } catch (e) {
      toast({ tone: 'error', title: 'AI couldn’t write questions', body: e instanceof ApiError ? e.message : 'Please try again.', inbox: false })
    } finally {
      setDrafting(false)
    }
  }

  return (
    <div className="rounded-2xl bg-ground p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-48">
          <Field label={`Day (${done} of ${duration} done)`}>
            <Select
              label="Day"
              value={String(day)}
              onChange={(v) => setDay(Number(v))}
              options={Array.from({ length: duration }, (_, i) => ({ value: String(i), label: `Day ${i + 1}${plan[i] ? ` · p. ${plan[i][0]}–${plan[i][1]}` : ''}${(r.questions[i] ?? []).length ? ' ✓' : ''}` }))}
            />
          </Field>
        </div>
        <Button variant="secondary" busy={drafting} disabled={!pages} onClick={draft}>
          <Sparkles size={16} /> Draft with AI
        </Button>
      </div>
      <ol className="mt-4 space-y-3">
        {qs.map((q, i) => (
          <li key={i} className="rounded-2xl bg-surface p-4 ring-1 ring-line">
            <div className="flex items-start gap-2">
              <span className="mt-3 text-sm font-semibold text-slate">{i + 1}.</span>
              <input value={q.q} maxLength={300} onChange={(e) => edit(i, { q: e.target.value })} placeholder="Question" aria-label={`Question ${i + 1}`} className={inputClass} />
              <button type="button" onClick={() => setDayQs(qs.filter((_, j) => j !== i))} aria-label={`Remove question ${i + 1}`} className="mt-1 grid size-10 shrink-0 place-items-center rounded-full text-slate hover:bg-miss-soft hover:text-miss">
                <Trash2 size={17} />
              </button>
            </div>
            <div className="mt-3 space-y-2 pl-6">
              {q.options.map((o, j) => (
                <div key={j} className="flex items-center gap-2">
                  <input type="radio" name={`d${day}q${i}`} checked={q.answer === j} onChange={() => edit(i, { answer: j })} aria-label={`Answer ${j + 1} is right`} className="accent-cobalt" />
                  <input
                    value={o}
                    maxLength={200}
                    onChange={(e) => edit(i, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })}
                    placeholder={`Answer ${j + 1}`}
                    className={cx(inputClass, 'py-2', q.answer === j && 'ring-calm')}
                  />
                  {q.options.length > 2 && (
                    <button
                      type="button"
                      aria-label={`Remove answer ${j + 1}`}
                      onClick={() => edit(i, { options: q.options.filter((_, k) => k !== j), answer: q.answer === j ? -1 : q.answer > j ? q.answer - 1 : q.answer })}
                      className="grid size-8 shrink-0 place-items-center rounded-full text-slate hover:bg-tile"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              ))}
              <div className="flex items-center justify-between gap-2 pt-1">
                {q.options.length < 5 ? (
                  <button type="button" onClick={() => edit(i, { options: [...q.options, ''] })} className="text-sm font-semibold text-cobalt hover:underline">
                    Add an answer
                  </button>
                ) : (
                  <span />
                )}
                {q.answer < 0 && <span className="text-sm text-gold-ink">Tick the right answer</span>}
              </div>
            </div>
          </li>
        ))}
      </ol>
      {qs.length < 10 && (
        <Button variant="ghost" className="mt-3" onClick={() => setDayQs([...qs, blank()])}>
          <Plus size={16} /> Add a question
        </Button>
      )}
    </div>
  )
}
