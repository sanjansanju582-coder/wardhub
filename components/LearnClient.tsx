'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  GraduationCap,
  MapPin,
  MessageCircle,
  Phone,
  Recycle,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { DROP_POINTS, QUIZ, dropHours, isDropOpen, type DropPoint, type QuizQuestion } from '@/lib/sample'
import { OFFICIAL, WARD } from '@/lib/types'

const BIN_CHOICES: QuizQuestion['answer'][] = ['Wet', 'Dry', 'Hazardous']

const BIN_EMOJI: Record<QuizQuestion['answer'], string> = { Wet: '🥬', Dry: '♻️', Hazardous: '⚠️' }

function DropCard({ d, open }: { d: DropPoint; open: boolean | null }) {
  return (
    <div className="card card-hover flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--violet-soft)] text-[var(--violet)]">
            <Recycle size={19} />
          </span>
          <div>
            <h3 className="text-[1.02rem] font-bold leading-snug">{d.n}</h3>
            <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted">
              <MapPin size={12} /> {d.a} · V.V. Puram
            </p>
          </div>
        </div>
        <span className={`chip shrink-0 ${open == null ? '' : open ? 'chip-ok' : 'chip-danger'}`}>
          {open == null ? '…' : open ? 'Open now' : 'Closed now'}
        </span>
      </div>
      <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-2">
        <Clock size={13} className="text-muted" /> {dropHours(d)}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {d.k.map((k) => (
          <span key={k} className="chip">{k}</span>
        ))}
      </div>
      <div className="mt-auto pt-4">
        <a
          className="btn btn-outline btn-sm"
          href={`https://www.google.com/maps/search/${encodeURIComponent(`${d.n} V.V. Puram Bengaluru`)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={14} /> Get directions
        </a>
      </div>
    </div>
  )
}

function QuizCard({
  q,
  picked,
  onPick,
}: {
  q: QuizQuestion
  picked: QuizQuestion['answer'] | undefined
  onPick: (b: QuizQuestion['answer']) => void
}) {
  const answered = picked != null
  return (
    <div className="card p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-2)] text-2xl" aria-hidden="true">
          {q.emoji}
        </span>
        <h3 className="text-base font-bold">{q.item}</h3>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label={`Which bin for ${q.item}?`}>
        {BIN_CHOICES.map((b) => {
          const isRight = answered && b === q.answer
          const isWrongPick = answered && b === picked && picked !== q.answer
          return (
            <button
              key={b}
              type="button"
              disabled={answered}
              aria-pressed={picked === b}
              onClick={() => onPick(b)}
              className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-bold transition-colors ${
                isRight
                  ? 'border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]'
                  : isWrongPick
                    ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                    : answered
                      ? 'border-line bg-[var(--surface-2)] text-muted opacity-60'
                      : 'border-[var(--line-strong)] bg-[var(--surface)] text-ink-2 hover:border-[var(--brand)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand-strong)]'
              }`}
            >
              <span className="text-lg leading-none" aria-hidden="true">{BIN_EMOJI[b]}</span>
              {b}
            </button>
          )
        })}
      </div>
      <p className="mt-3 min-h-[2.5rem] text-xs leading-relaxed text-ink-2" aria-live="polite">
        {answered ? (
          <>
            <strong className={picked === q.answer ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}>
              {picked === q.answer ? 'Correct. ' : 'Not quite. '}
            </strong>
            {q.explain}
          </>
        ) : (
          <span className="text-muted">Pick the bin you&apos;d use.</span>
        )}
      </p>
    </div>
  )
}

export default function LearnClient() {
  const [cat, setCat] = useState('All')
  const [hour, setHour] = useState<number | null>(null)
  const [answers, setAnswers] = useState<Record<number, QuizQuestion['answer']>>({})
  const [now, setNow] = useState<string>('')

  useEffect(() => {
    const upd = () => {
      const d = new Date()
      setHour(d.getHours())
      setNow(d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }))
    }
    upd()
    const id = setInterval(upd, 60000)
    return () => clearInterval(id)
  }, [])

  const cats = useMemo(() => {
    const out: string[] = ['All']
    for (const d of DROP_POINTS) for (const k of d.k) if (!out.includes(k)) out.push(k)
    return out
  }, [])

  const visibleDrops = useMemo(
    () => DROP_POINTS.filter((d) => cat === 'All' || d.k.includes(cat)),
    [cat],
  )

  const answeredCount = Object.keys(answers).length
  const score = (Object.keys(answers) as unknown as number[]).filter((i) => answers[i] === QUIZ[i].answer).length
  const done = answeredCount === QUIZ.length

  return (
    <div className="wrap-x pb-10 pt-8 md:pt-12">
      {/* ------------------------------ Header ------------------------------ */}
      <div className="max-w-2xl">
        <span className="kicker"><GraduationCap size={14} /> Learn · Ward 41</span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Sort it right. Drop it right.</h1>
        <p className="mt-3 text-[0.98rem] leading-relaxed text-muted">
          Where to take dry waste, e-waste, batteries and more across Ward {WARD.number} ({WARD.name}) — plus a two-minute quiz on
          which bin things actually belong in, and what to do when a complaint stalls.
        </p>
        <nav className="mt-5 flex flex-wrap gap-2" aria-label="On this page">
          <a href="#drop-points" className="chip chip-brand !px-3 !py-1.5 no-underline"><Recycle size={13} /> Drop points</a>
          <a href="#quiz" className="chip chip-violet !px-3 !py-1.5 no-underline"><Sparkles size={13} /> Sorting quiz</a>
          <a href="#escalate" className="chip chip-accent !px-3 !py-1.5 no-underline"><ShieldAlert size={13} /> Escalation guide</a>
        </nav>
      </div>

      {/* ------------------------------ Drop points ------------------------------ */}
      <section id="drop-points" className="mt-10 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="kicker"><Recycle size={14} /> Drop points</span>
            <h2 className="section-title mt-2">Find a drop point near you</h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">
              Dry waste, e-waste, batteries and more. Opening status is based on your device&apos;s current time
              {hour != null && now ? <> ({now} · {WARD.city})</> : null}. Locations are sample ward points from the original WardHub
              demo — confirm before carrying load.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter drop points by waste type">
          {cats.map((k) => {
            const active = cat === k
            return (
              <button
                key={k}
                type="button"
                aria-pressed={active}
                onClick={() => setCat(k)}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-transparent bg-[var(--brand)] text-[var(--on-brand)]'
                    : 'border-line bg-[var(--surface)] text-ink-2 hover:border-[var(--line-strong)]'
                }`}
              >
                {k}
              </button>
            )
          })}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleDrops.map((d) => (
            <DropCard key={d.n} d={d} open={hour == null ? null : isDropOpen(d, hour)} />
          ))}
        </div>
        {visibleDrops.length === 0 && (
          <p className="card mt-4 p-6 text-center text-sm text-muted">No drop points accept that type yet.</p>
        )}
      </section>

      {/* ------------------------------ Quiz ------------------------------ */}
      <section id="quiz" className="mt-14 scroll-mt-24">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-[linear-gradient(135deg,var(--violet-soft),transparent)] px-5 py-5 sm:px-6">
            <div>
              <span className="kicker !text-[var(--violet)]"><Sparkles size={14} /> Quick quiz</span>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight">Which bin does it go in?</h2>
              <p className="mt-1 text-sm text-muted">Pick a bin for each item and get instant feedback.</p>
            </div>
            <div className="flex items-center gap-3">
              <span
                role="status"
                aria-live="polite"
                className={`chip !py-1.5 !px-3 !text-[0.82rem] ${done ? (score === QUIZ.length ? 'chip-ok' : 'chip-info') : 'chip-violet'}`}
              >
                {done && score === QUIZ.length && <CheckCircle2 size={14} />}
                Score: {score} / {QUIZ.length}
                {done ? (score === QUIZ.length ? ' — perfect!' : ' — done') : ` · ${answeredCount} answered`}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setAnswers({})}
                disabled={answeredCount === 0}
              >
                <RotateCcw size={14} /> Reset quiz
              </button>
            </div>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
            {QUIZ.map((q, i) => (
              <QuizCard
                key={q.item}
                q={q}
                picked={answers[i]}
                onPick={(b) => setAnswers((prev) => (prev[i] != null ? prev : { ...prev, [i]: b }))}
              />
            ))}
          </div>
          {done && (
            <div className="flex flex-col items-start gap-3 border-t border-line bg-[var(--surface-2)] px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="flex items-start gap-2 leading-relaxed text-ink-2">
                {score === QUIZ.length ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[var(--ok)]" /> : <XCircle size={17} className="mt-0.5 shrink-0 text-[var(--warn)]" />}
                <span>
                  {score === QUIZ.length
                    ? 'Perfect score — you know your bins. Now help your street: if garbage is piling up, report it.'
                    : 'Good effort. Remember: wet = compostable kitchen scraps, dry = clean recyclables, hazardous = batteries, bulbs and e-waste.'}
                </span>
              </p>
              <Link href="/report" className="btn btn-primary btn-sm shrink-0"><Camera size={14} /> Report an issue</Link>
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------ Escalation guide ------------------------------ */}
      <section id="escalate" className="mt-14 scroll-mt-24">
        <div className="mb-6 max-w-2xl">
          <span className="kicker"><ShieldAlert size={14} /> Escalation guide</span>
          <h2 className="section-title mt-2">If a complaint stalls, go up a rung</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Bengaluru runs several official channels in parallel. Start with the WhatsApp chatbot — then escalate in this order, keeping
            your complaint number and photo handy each time.
          </p>
        </div>

        <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            {
              n: '01',
              icon: MessageCircle,
              title: 'BBMP / BSWML WhatsApp chatbot',
              when: 'First stop — every time',
              body: `Message ${OFFICIAL.waNumberDisplay}: say “Hi”, send the geotagged photo, share the location pin and your mobile number. It replies with a PCA/PSA complaint number.`,
              actions: (
                <a className="btn btn-primary btn-sm" href={`https://wa.me/${OFFICIAL.waNumberDisplay.replace(/\D/g, '')}?text=${encodeURIComponent('Hi')}`} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={14} /> Open WhatsApp
                </a>
              ),
            },
            {
              n: '02',
              icon: Phone,
              title: `Helpline ${OFFICIAL.helpline}`,
              when: 'No reply or number in 48 hours',
              body: 'Call the 24×7 toll-free BBMP helpline. Give the complaint number (or your WardHub report ID if there is none), the exact location and the category. Ask for the ticket to be linked to your earlier complaint.',
              actions: (
                <a className="btn btn-outline btn-sm" href={`tel:${OFFICIAL.helpline}`}><Phone size={14} /> Call {OFFICIAL.helpline}</a>
              ),
            },
            {
              n: '03',
              icon: Building2,
              title: 'CLEARIT portal or Sahaaya 2.0',
              when: 'Still open after 3–4 days',
              body: 'File the same spot on BSWML CLEARIT (public citizen form, pin + one photo ≤ 2 MB, gives a PSA request number) and on Namma Bengaluru / Sahaaya 2.0. Multiple tickets on the same spot signal priority.',
              actions: (
                <div className="flex flex-wrap gap-2">
                  <a className="btn btn-outline btn-sm" href={OFFICIAL.clearitUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> CLEARIT</a>
                  <a className="btn btn-outline btn-sm" href={OFFICIAL.sahaayaUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Sahaaya 2.0</a>
                </div>
              ),
            },
            {
              n: '04',
              icon: ShieldAlert,
              title: 'Janaspandana iPGRS or your ward corporator',
              when: 'A week or more with no crew',
              body: 'Raise a state-level grievance on Janaspandana (iPGRS) citing all earlier ticket numbers, or take the photo and complaint numbers to the ward office / corporator. Public pressure and a paper trail work.',
              actions: (
                <div className="flex flex-wrap gap-2">
                  <a className="btn btn-outline btn-sm" href={OFFICIAL.ipgrsUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Janaspandana iPGRS</a>
                  <Link className="btn btn-ghost btn-sm" href="/registry">Ward contacts <ArrowRight size={14} /></Link>
                </div>
              ),
            },
          ].map((s) => (
            <li key={s.n} className="card flex flex-col p-5">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-strong)]"><s.icon size={20} /></span>
                <span className="font-mono text-xs font-bold text-muted">{s.n}</span>
              </div>
              <h3 className="mt-4 text-base font-bold leading-snug">{s.title}</h3>
              <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-[var(--warn)]">{s.when}</p>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{s.body}</p>
              <div className="mt-4">{s.actions}</div>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex flex-col items-start gap-3 rounded-2xl border border-line bg-[var(--surface-2)] p-5 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p className="leading-relaxed">
            <strong className="font-semibold text-ink">Tip:</strong> keep one photo per complaint. WardHub&apos;s lakeside photo already shows the
            coordinates, address and IST time, which is exactly what a helpline agent or ward engineer asks for.
          </p>
          <Link href="/report" className="btn btn-primary shrink-0"><Camera size={16} /> Report an issue</Link>
        </div>
      </section>
    </div>
  )
}
