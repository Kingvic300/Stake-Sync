import type { QuizQuestion, ReadingSettings } from '../data/types'
import { plural } from './format'

export interface Book {
  id: string
  title: string
  format: 'pdf' | 'docx' | 'txt' | 'md'
  pageCount: number
  sizeBytes?: number
  hasText: boolean
}

/** The reading part of the create form. */
export interface ReadingDraft {
  book: Book | null
  /** One line per day: "1-12" */
  plan: string
  minMinutes: number
  quiz: 'ai' | 'host'
  questions: QuizQuestion[][]
  questionsPerDay: number
  passPercent: number
  attempts: number
}

export const initialReading: ReadingDraft = { book: null, plan: '', minMinutes: 30, quiz: 'ai', questions: [], questionsPerDay: 5, passPercent: 60, attempts: 2 }

/** Pages per day as typed: "1-12", "13 – 24" or a single page "25". */
export function parsePlan(text: string, pageCount: number) {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const days: [number, number][] = []
  const bad: number[] = []
  lines.forEach((l, i) => {
    const m = /^(\d+)\s*(?:[-–—to]+\s*(\d+))?$/i.exec(l)
    const a = m ? Number(m[1]) : 0
    const b = m ? Number(m[2] ?? m[1]) : 0
    if (!m || a < 1 || b < a || b > pageCount || b - a >= 200) bad.push(i + 1)
    else days.push([a, b])
  })
  return { days, bad, lines: lines.length }
}

/** Pages from..to split as evenly as possible over `days` days. */
export function evenPlan(from: number, to: number, days: number) {
  const total = to - from + 1
  const out: string[] = []
  let start = from
  for (let i = 0; i < days && start <= to; i++) {
    const size = Math.ceil((to - start + 1) / (days - i))
    out.push(size > 1 ? `${start}-${start + size - 1}` : `${start}`)
    start += size
  }
  // Fewer pages than days: the last pages repeat as review days.
  while (out.length < days && total > 0) out.push(`${to}`)
  return out.join('\n')
}

/** Why the reading settings can't be published yet, or null. */
export function readingProblem(r: ReadingDraft, duration: number): string | null {
  if (!r.book) return 'Upload the book everyone will read.'
  const p = parsePlan(r.plan, r.book.pageCount)
  if (p.bad.length) return `Fix the pages on day ${p.bad[0]}: use “first-last”, between 1 and ${r.book.pageCount}, up to 200 pages a day.`
  if (p.days.length !== duration) return `Set pages for every day: ${p.days.length} of ${plural(duration, 'day')} so far.`
  if (r.quiz === 'ai' && !r.book.hasText) return 'This book has little selectable text (it may be scanned), so AI can’t write its quizzes. Choose “I’ll write the questions”.'
  if (r.quiz === 'host') {
    for (let i = 0; i < duration; i++) {
      const qs = r.questions[i] ?? []
      if (!qs.length) return `Write at least one question for day ${i + 1}, or let AI write them.`
      const bad = qs.findIndex((q) => q.q.trim().length < 5 || q.options.length < 2 || q.options.some((o) => !o.trim()) || q.answer < 0 || q.answer >= q.options.length)
      if (bad >= 0) return `Day ${i + 1}, question ${bad + 1}: add the question, at least two answers, and pick the right one.`
    }
  }
  return null
}

/** The API's reading settings from the form. */
export function readingConfig(r: ReadingDraft, duration: number): Partial<ReadingSettings> {
  const plan = r.book ? parsePlan(r.plan, r.book.pageCount).days : []
  return {
    bookId: r.book?.id,
    plan,
    minMinutes: r.minMinutes,
    quiz: r.quiz,
    questionsPerDay: r.questionsPerDay,
    passPercent: r.passPercent,
    attempts: r.attempts,
    ...(r.quiz === 'host'
      ? { questions: Array.from({ length: duration }, (_, i) => (r.questions[i] ?? []).map((q) => ({ q: q.q.trim(), options: q.options.map((o) => o.trim()), answer: q.answer }))) }
      : {}),
  }
}

/** The form's reading draft from a published challenge (hosts see their own questions). */
export function readingDraftFrom(v: ReadingSettings | undefined): ReadingDraft {
  if (!v) return initialReading
  return {
    book: { id: v.bookId, title: v.bookTitle, format: 'pdf', pageCount: v.pageCount, hasText: true },
    plan: v.plan.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join('\n'),
    minMinutes: v.minMinutes,
    quiz: v.quiz,
    questions: v.questions ?? [],
    questionsPerDay: v.questionsPerDay,
    passPercent: v.passPercent,
    attempts: v.attempts,
  }
}

