'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Smartphone,
  ThumbsUp,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react'
import type { BotCommand, Report, ReportEvent, ReportStatus, Stats, WaMessage } from '@/lib/types'
import { STAGES } from '@/lib/types'
import { categoryLabel, formatIndianPhone, formatIST, timeAgo } from '@/lib/format'
import StatusBadge from './StatusBadge'
import CategoryIcon from './CategoryIcon'

interface BotInfo {
  status: string
  phone: string | null
  pairingCode: string | null
  pairingPhone: string | null
  qrPng: string | null
  lastError: string | null
  heartbeat: string | null
  connectedAt: string | null
  activeReport: string | null
  workerAlive: boolean
}

interface Overview {
  bot: BotInfo
  stats: Stats
  reports: (Report & { events: ReportEvent[] })[]
  commands: BotCommand[]
  messages: WaMessage[]
  bbmpNumber: string
  clearitEnabled: boolean
}

const BOT_LABEL: Record<string, string> = {
  unlinked: 'Not linked',
  connecting: 'Connecting…',
  awaiting_qr: 'Waiting for QR scan',
  pairing: 'Pairing',
  connected: 'Connected',
  reconnecting: 'Reconnecting…',
  error: 'Error',
  stopped: 'Worker stopped',
}

const COMMAND_LABEL: Record<string, string> = {
  pair: 'Link number',
  logout: 'Unlink',
  reconnect: 'Reconnect',
  reply: 'Manual reply',
  retry: 'Retry',
}

function botTone(bot: BotInfo): 'ok' | 'warn' | 'danger' | 'info' {
  if (!bot.workerAlive) return 'danger'
  if (bot.status === 'connected') return 'ok'
  if (bot.status === 'error' || bot.status === 'stopped') return 'danger'
  return 'info'
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/* ------------------------------ login ------------------------------ */

function LoginCard({ onAuthed }: { onAuthed: () => void }) {
  const [pin, setPin] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!pin.trim()) {
      setErr('Enter the operator PIN.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pin.trim() }),
      })
      const d = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(d.error || 'Sign-in failed')
      onAuthed()
    } catch (e) {
      setErr((e as Error).message || 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="wrap-x flex min-h-[62dvh] items-center justify-center py-12">
      <form onSubmit={submit} className="card w-full max-w-sm p-6 sm:p-7" noValidate>
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
          <KeyRound size={22} />
        </span>
        <h1 className="mt-4 text-center text-xl font-extrabold tracking-tight">Operator sign-in</h1>
        <p className="mt-1.5 text-center text-sm leading-relaxed text-muted">
          The ward console shows reporter phone numbers and controls the WhatsApp bot. Enter the operator PIN set in{' '}
          <code className="rounded bg-[var(--surface-2)] px-1 py-0.5 font-mono text-[0.78rem]">ADMIN_PIN</code>.
        </p>
        <div className="mt-5">
          <label className="label" htmlFor="pin">Operator PIN</label>
          <div className="relative">
            <input
              id="pin"
              className="input !pr-11"
              type={show ? 'text' : 'password'}
              inputMode="numeric"
              autoComplete="current-password"
              autoFocus
              placeholder="Enter PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-[var(--surface-2)] hover:text-ink"
              aria-label={show ? 'Hide PIN' : 'Show PIN'}
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        {err && <p role="alert" className="err mt-3 flex items-start gap-1.5"><AlertTriangle size={15} className="mt-0.5 shrink-0" /> {err}</p>}
        <button type="submit" className="btn btn-primary mt-5 w-full" disabled={busy}>
          {busy ? <Loader2 size={17} className="spin" /> : <ShieldCheck size={17} />}
          {busy ? 'Checking…' : 'Sign in'}
        </button>
        <p className="mt-4 text-center text-xs leading-relaxed text-muted">
          Not an operator? <Link href="/" className="font-semibold text-ink-2 underline decoration-[var(--line-strong)] underline-offset-2">Back to WardHub</Link>
        </p>
      </form>
    </div>
  )
}

/* ------------------------------ report row ------------------------------ */

function ReportRow({
  r,
  onAction,
  busyKey,
  selected,
  onSelect,
}: {
  r: Report & { events: ReportEvent[] }
  onAction: (id: string, body: Record<string, unknown>) => Promise<boolean>
  busyKey: string | null
  selected: boolean
  onSelect: () => void
}) {
  const [open, setOpen] = useState(false)
  const [complaint, setComplaint] = useState(r.complaint_id ?? '')
  const [showPhone, setShowPhone] = useState(false)
  const trouble = r.status === 'needs_attention' || r.status === 'failed'
  const active = r.status === 'queued' || r.status === 'sending'
  const registered = r.status === 'submitted' || r.status === 'resolved'
  const busy = (name: string) => busyKey === `${r.id}:${name}`

  useEffect(() => {
    setComplaint(r.complaint_id ?? '')
  }, [r.complaint_id])

  useEffect(() => {
    if (trouble) setOpen(true)
  }, [trouble])

  return (
    <li className={`card overflow-hidden ${trouble ? '!border-[color-mix(in_srgb,var(--danger)_45%,transparent)]' : ''} ${selected ? '!border-[var(--brand)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_16%,transparent)]' : ''}`}>
      {/* Summary row */}
      <div className="flex flex-wrap items-center gap-3 p-3.5 sm:p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/reports/${r.id}/photo`}
          alt=""
          className="h-14 w-14 shrink-0 rounded-xl border border-line object-cover"
          loading="lazy"
        />
        <div className="min-w-0 flex-1 basis-52">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold">
              <CategoryIcon id={r.category} size={15} className="text-[var(--brand-strong)]" /> {categoryLabel(r.category)}
            </span>
            <StatusBadge status={r.status} />
            {r.complaint_id && <span className="chip chip-ok !font-mono !text-[0.68rem]">#{r.complaint_id}</span>}
            {r.is_public ? null : <span className="chip !text-[0.68rem]">Hidden</span>}
            {r.clearit_status && r.clearit_status !== 'pending' && (
              <span className="chip chip-violet !text-[0.68rem]"><Building2 size={11} /> CLEARIT: {r.clearit_status}</span>
            )}
          </div>
          <div className="mt-1 truncate text-sm text-muted">{r.description}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted">
            <span className="font-mono">{r.id}</span>
            <span>{timeAgo(r.created_at)}</span>
            <span>{r.landmark || r.address || 'No landmark'}</span>
            {r.reporter_phone && (
              <span className="inline-flex items-center gap-1">
                <Phone size={11} />
                {showPhone ? (
                  <span className="font-mono text-ink-2">{formatIndianPhone(r.reporter_phone)}</span>
                ) : (
                  <button type="button" className="underline decoration-dotted underline-offset-2 hover:text-ink" onClick={() => setShowPhone(true)}>
                    Show number
                  </button>
                )}
              </span>
            )}
          </div>
          {(r.status_detail || r.last_error) && (
            <div className={`mt-1 text-xs leading-snug ${trouble ? 'font-semibold text-[var(--danger)]' : 'text-muted'}`}>
              {r.status_detail || r.last_error}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link href={`/tracker/${r.id}`} target="_blank" className="btn btn-ghost btn-sm" title="Open public tracker page">Tracker</Link>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? 'Collapse report' : 'Expand report'}>
            {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            {open ? 'Less' : 'Details'}
          </button>
        </div>
      </div>

      {open && (
        <div className="grid gap-5 border-t border-line bg-[var(--surface-2)] p-4 sm:p-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
          {/* Photo + meta */}
          <div>
            <a href={`/api/reports/${r.id}/photo`} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-line bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/reports/${r.id}/photo`} alt={`Photo for ${r.id}`} className="aspect-[4/3] w-full object-cover" />
            </a>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between gap-2"><dt className="text-muted">Ward</dt><dd className="font-semibold">Ward {r.ward}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Stage</dt><dd className="font-semibold">{r.stage} / 3</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Flow</dt><dd className="font-mono">{r.flow_state}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Votes</dt><dd className="inline-flex items-center gap-1 font-semibold"><ThumbsUp size={11} /> {r.votes}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Coords</dt><dd className="font-mono">{r.lat != null && r.lng != null ? `${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}` : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Reporter</dt><dd className="text-right font-semibold">{r.reporter_name || '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Phone</dt><dd className="text-right font-mono">{r.reporter_phone ? formatIndianPhone(r.reporter_phone) : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Created</dt><dd className="text-right">{formatIST(r.created_at)}</dd></div>
              {r.address && <div className="pt-1 text-muted">{r.address}</div>}
              {r.clearit_request_id && (
                <div className="pt-1">CLEARIT <span className="font-mono font-semibold text-ink">{r.clearit_request_id}</span>, {r.clearit_status || 'pending'}</div>
              )}
            </dl>
          </div>

          {/* Actions + events */}
          <div className="min-w-0 space-y-4">
            {r.status !== 'cancelled' && (
              <div>
                <div className="text-xs font-medium text-muted">Ward progress (WardHub only)</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {STAGES.map((s) => {
                    const reached = r.stage >= s.n
                    return (
                      <button
                        key={s.n}
                        type="button"
                        onClick={() => void onAction(r.id, { action: 'set_stage', stage: reached && r.stage === s.n ? s.n - 1 : s.n })}
                        disabled={busyKey != null || r.status === 'cancelled'}
                        className={`btn btn-sm ${reached ? 'btn-primary' : 'btn-outline'}`}
                        title={reached ? 'Click to step back' : `Mark: ${s.label}`}
                      >
                        {busy(`stage${s.n}`) ? <Loader2 size={13} className="spin" /> : reached ? <Check size={14} /> : null}
                        {s.n}. {s.label}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1.5 text-[0.7rem] text-muted">
                  Setting stage 3 on a submitted report marks it resolved on the public tracker. These are WardHub&apos;s own notes — BBMP&apos;s systems are not updated.
                </p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {/* complaint id */}
              <div className="rounded-xl border border-line bg-[var(--surface)] p-3">
                <label className="text-xs font-medium text-muted" htmlFor={`cid-${r.id}`}>BBMP complaint number</label>
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    id={`cid-${r.id}`}
                    className="input !py-1.5 !text-sm !font-mono"
                    placeholder="PSA-2026-…"
                    value={complaint}
                    maxLength={60}
                    onChange={(e) => setComplaint(e.target.value.toUpperCase())}
                  />
                  <button
                    type="button"
                    className="btn btn-outline btn-sm shrink-0"
                    disabled={busyKey != null || complaint.trim().toUpperCase() === (r.complaint_id ?? '')}
                    onClick={() => void onAction(r.id, { action: 'set_complaint', complaintId: complaint })}
                  >
                    {busy('set_complaint') ? <Loader2 size={13} className="spin" /> : 'Save'}
                  </button>
                </div>
                <p className="mt-1.5 text-[0.7rem] leading-snug text-muted">Record the number from the official reply or a manual submission.</p>
              </div>

              {/* manual submitted */}
              <div className="rounded-xl border border-line bg-[var(--surface)] p-3">
                <div className="text-xs font-medium text-muted">Manual submission</div>
                <p className="mt-1.5 text-[0.72rem] leading-snug text-muted">
                  Sent it yourself on WhatsApp (using the tracker&apos;s share fallback)? Mark it submitted — if the number above is filled in it is saved with it.
                </p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm mt-2"
                  disabled={busyKey != null || r.status === 'sending' || r.status === 'resolved'}
                  onClick={() => void onAction(r.id, { action: 'manual_submitted', complaintId: complaint })}
                >
                  {busy('manual_submitted') ? <Loader2 size={13} className="spin" /> : <CheckCircle2 size={13} />}
                  Mark submitted manually
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {r.status !== 'queued' && r.status !== 'sending' && r.status !== 'resolved' && (
                <button type="button" className="btn btn-outline btn-sm" disabled={busyKey != null} onClick={() => void onAction(r.id, { action: 'retry' })}>
                  {busy('retry') ? <Loader2 size={13} className="spin" /> : <RotateCcw size={13} />} Re-queue with bot
                </button>
              )}
              {r.status !== 'cancelled' && r.status !== 'resolved' && (
                <button type="button" className="btn btn-danger btn-sm" disabled={busyKey != null || r.status === 'sending'} onClick={() => void onAction(r.id, { action: 'cancel' })}>
                  {busy('cancel') ? <Loader2 size={13} className="spin" /> : <XCircle size={13} />} Cancel report
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busyKey != null}
                onClick={() => void onAction(r.id, { action: 'set_public', isPublic: !r.is_public })}
              >
                {r.is_public ? 'Hide from public tracker' : 'Show on public tracker'}
              </button>
              <button type="button" className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-ghost'}`} onClick={onSelect}>
                <MessageCircle size={13} /> {selected ? 'Selected in chat' : 'Select for chat'}
              </button>
            </div>

            <div>
              <div className="text-xs font-medium text-muted">Events</div>
              <ol className="mt-2 space-y-1.5">
                {r.events.map((ev) => (
                  <li key={ev.id} className="flex gap-2 text-xs leading-snug">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--line-strong)]" />
                    <span className="text-ink-2">{ev.message}</span>
                    <span className="ml-auto shrink-0 whitespace-nowrap text-muted">{timeAgo(ev.at)}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </li>
  )
}

/* ------------------------------ main ------------------------------ */

export default function AdminClient() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [data, setData] = useState<Overview | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<'queue' | 'chat' | 'commands'>('queue')
  const [filter, setFilter] = useState<'all' | 'attention' | 'active' | 'submitted' | 'resolved' | 'cancelled'>('all')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [pairPhone, setPairPhone] = useState('91')
  const [replyText, setReplyText] = useState('')
  const [replyReport, setReplyReport] = useState<string>('')
  const [selectedReport, setSelectedReport] = useState<string>('')
  const [copied, setCopied] = useState(false)
  const [showQr, setShowQr] = useState(true)
  const [lastLoaded, setLastLoaded] = useState<Date | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async (silent = false) => {
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' })
      if (res.status === 401) {
        setAuthed(false)
        setData(null)
        return
      }
      if (!res.ok) throw new Error(`Overview failed (${res.status})`)
      const d = (await res.json()) as Overview
      setData(d)
      setAuthed(true)
      setLoadError(null)
      setLastLoaded(new Date())
    } catch (e) {
      if (!silent) setLoadError((e as Error).message || 'Could not load the console')
      if (authed === null) setAuthed(false)
    }
  }, [authed])

  // Initial auth check.
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Poll while signed in.
  useEffect(() => {
    if (!authed) return
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void load(true)
    }, 4000)
    return () => clearInterval(id)
  }, [authed, load])

  // Auto-expire notices.
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(id)
  }, [notice])

  // Keep chat scrolled to the newest message when on chat tab.
  useEffect(() => {
    if (tab === 'chat') chatEndRef.current?.scrollIntoView({ block: 'nearest' })
  }, [tab, data?.messages.length])

  async function sendCommand(type: string, payload?: unknown, okText?: string): Promise<boolean> {
    setBusyKey(`cmd:${type}`)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, payload }),
      })
      const d = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(d.error || 'Command failed')
      setNotice({ kind: 'ok', text: okText || 'Command queued. The bot worker picks it up within a couple of seconds.' })
      await load(true)
      return true
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message || 'Command failed' })
      return false
    } finally {
      setBusyKey(null)
    }
  }

  async function reportAction(id: string, body: Record<string, unknown>): Promise<boolean> {
    const name = String(body.action || 'action')
    setBusyKey(`${id}:${name}`)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...body }),
      })
      const d = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(d.error || 'Action failed')
      setNotice({ kind: 'ok', text: `Updated ${id}.` })
      await load(true)
      return true
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message || 'Action failed' })
      return false
    } finally {
      setBusyKey(null)
    }
  }

  async function logoutAdmin() {
    try {
      await fetch('/api/admin/logout', { method: 'POST' })
    } catch {
      // ignore
    }
    setAuthed(false)
    setData(null)
  }

  async function submitPair(e: React.FormEvent) {
    e.preventDefault()
    const digits = pairPhone.replace(/\D/g, '')
    if (digits.length < 10 || digits.length > 13) {
      setNotice({ kind: 'err', text: 'Enter your WhatsApp number with country code, e.g. 919876543210.' })
      return
    }
    await sendCommand('pair', { phone: digits }, 'Pairing requested. Watch for the 8-character code below, then enter it in WhatsApp > Linked devices > Link with phone number.')
  }

  async function submitReply(e: React.FormEvent) {
    e.preventDefault()
    const text = replyText.trim()
    if (!text) return
    const ok = await sendCommand('reply', { text, reportId: replyReport || null }, 'Reply queued. The bot will send it to the BBMP chat.')
    if (ok) setReplyText('')
  }

  const reports = data?.reports ?? []
  const counts = useMemo(() => {
    const c = { all: reports.length, attention: 0, active: 0, submitted: 0, resolved: 0, cancelled: 0 }
    for (const r of reports) {
      if (r.status === 'needs_attention' || r.status === 'failed') c.attention++
      if (r.status === 'queued' || r.status === 'sending') c.active++
      if (r.status === 'submitted') c.submitted++
      if (r.status === 'resolved') c.resolved++
      if (r.status === 'cancelled') c.cancelled++
    }
    return c
  }, [reports])

  const filtered = useMemo(() => {
    const order: Record<string, number> = { needs_attention: 0, failed: 1, sending: 2, queued: 3, submitted: 4, resolved: 5, cancelled: 6 }
    const list = reports.filter((r) => {
      if (filter === 'all') return true
      if (filter === 'attention') return r.status === 'needs_attention' || r.status === 'failed'
      if (filter === 'active') return r.status === 'queued' || r.status === 'sending'
      return r.status === filter
    })
    return list.slice().sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || b.created_at.localeCompare(a.created_at))
  }, [reports, filter])

  if (authed === null) {
    return (
      <div className="wrap-x flex min-h-[55dvh] items-center justify-center py-12">
        <Loader2 size={30} className="spin text-[var(--brand-strong)]" />
        <span className="sr-only">Checking your session…</span>
      </div>
    )
  }

  if (!authed) return <LoginCard onAuthed={() => void load()} />

  const bot = data?.bot
  const tone = bot ? botTone(bot) : 'danger'
  const toneCls =
    tone === 'ok' ? 'chip-ok' : tone === 'warn' ? 'chip-accent' : tone === 'info' ? 'chip-info' : 'chip-danger'
  const busy = busyKey != null

  return (
    <div className="wrap-x pb-10 pt-8 md:pt-10">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="section-label"><ShieldCheck size={14} /> Operator console</span>
          <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Bot and ward console</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Link the WhatsApp bot, follow reports from the queue to a BBMP complaint number, step in when the bot gets stuck, and
            read the chat transcript. Only the operator can sign in here.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()} aria-label="Refresh console">
            <RefreshCw size={14} /> Refresh
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={logoutAdmin}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="mt-4 flex items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] p-3.5 text-sm text-[var(--danger)]">
          <AlertTriangle size={16} /> {loadError}
        </div>
      )}
      {notice && (
        <div
          role={notice.kind === 'err' ? 'alert' : 'status'}
          className={`mt-4 flex items-start gap-2 rounded-xl border p-3.5 text-sm ${
            notice.kind === 'err'
              ? 'border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] text-[var(--danger)]'
              : 'border-[color-mix(in_srgb,var(--ok)_35%,transparent)] bg-[var(--ok-soft)] text-ink'
          }`}
        >
          {notice.kind === 'err' ? <AlertTriangle size={16} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--ok)]" />}
          <span className="font-medium leading-snug">{notice.text}</span>
        </div>
      )}

      {/* Stats */}
      {data && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total reports', value: data.stats.total, icon: MessageCircle },
            { label: 'In progress', value: data.stats.pending, icon: Clock },
            { label: 'Sent to BBMP', value: data.stats.submitted, icon: Send },
            { label: 'Resolved', value: data.stats.resolved, icon: CheckCircle2 },
            { label: 'Needs attention', value: data.stats.needs_attention, icon: AlertTriangle, warn: data.stats.needs_attention > 0 },
            { label: 'Community votes', value: data.stats.votes, icon: ThumbsUp },
          ].map((s) => (
            <div key={s.label} className="card flex items-center gap-3 p-3.5">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${s.warn ? 'bg-[var(--danger-soft)] text-[var(--danger)]' : 'bg-[var(--brand-soft)] text-[var(--brand-strong)]'}`}>
                <s.icon size={17} />
              </span>
              <div>
                <div className="text-xl font-extrabold leading-none tabular-nums">{s.value}</div>
                <div className="mt-1 text-[0.7rem] font-medium leading-tight text-muted">{s.label}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ------------------------------ Bot panel ------------------------------ */}
      {bot && (
        <section className="card mt-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold">WhatsApp bot</h2>
              <span className={`chip ${toneCls} !py-1`}>
                {tone === 'ok' ? <Wifi size={13} /> : <WifiOff size={13} />}
                {BOT_LABEL[bot.status] || bot.status}
              </span>
              <span className={`chip ${bot.workerAlive ? 'chip-ok' : 'chip-danger'} !py-1`}>
                <span className={bot.workerAlive ? 'live-dot' : 'h-2 w-2 rounded-full bg-[var(--danger)]'} />
                {bot.workerAlive ? 'Worker running' : 'Worker offline'}
              </span>
              {bot.status === 'connected' && bot.phone && (
                <span className="chip chip-brand !py-1 !font-mono">+{bot.phone}</span>
              )}
            </div>
            <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
              {lastLoaded && <span>Updated {lastLoaded.toLocaleTimeString('en-IN')}</span>}
              {bot.heartbeat && bot.workerAlive && <span>Heartbeat {timeAgo(bot.heartbeat)}</span>}
            </span>
          </div>

          <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              {!bot.workerAlive && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] p-3.5 text-sm text-[var(--danger)]">
                  <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold leading-snug">The bot worker is not running.</p>
                    <p className="mt-1 text-xs leading-relaxed">
                      Start it locally with <code className="rounded bg-black/10 px-1 font-mono">npm run dev</code> (web + bot) or{' '}
                      <code className="rounded bg-black/10 px-1 font-mono">npm run dev:bot</code>, or run{' '}
                      <code className="rounded bg-black/10 px-1 font-mono">npm run bot:hosted</code> on an always-on computer to serve the deployed site.
                      Pairing and auto-submission stay disabled until the worker is running.
                    </p>
                  </div>
                </div>
              )}

              {bot.lastError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[var(--warn-soft)] p-3.5 text-sm text-[var(--warn)]">
                  <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                  <p className="font-medium leading-snug">{bot.lastError}</p>
                </div>
              )}

              {bot.status === 'connected' ? (
                <div className="rounded-xl border border-line bg-[var(--surface-2)] p-4">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[var(--ok)]" />
                    <div className="text-sm leading-relaxed">
                      <p className="font-semibold">Linked and listening.</p>
                      <p className="mt-1 text-muted">
                        Queued reports are sent one at a time to the official BBMP / BSWML chatbot
                        {data?.bbmpNumber ? <span className="font-mono"> (+{data.bbmpNumber})</span> : null}. Keep this computer awake and online while you want
                        auto-submission to work.
                      </p>
                      {bot.connectedAt && <p className="mt-1.5 text-xs text-muted">Connected {formatIST(bot.connectedAt)}</p>}
                      {bot.activeReport && (
                        <p className="mt-1.5 text-xs font-semibold text-ink-2">Sending <span className="font-mono">{bot.activeReport}</span> right now…</p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <h3 className="text-sm font-bold">Link your WhatsApp number</h3>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-sm leading-relaxed text-muted marker:font-semibold marker:text-ink-2">
                    <li>Enter your number below (country code, no spaces or <span className="font-mono">+</span>) and request a code.</li>
                    <li>
                      On the phone with that number, open <strong className="font-semibold text-ink-2">WhatsApp → Settings → Linked devices → Link a device → Link with phone number</strong>{' '}
                      (or &ldquo;Link with phone number instead&rdquo;).
                    </li>
                    <li>Type the 8-character code shown here. The bot links within seconds. A QR code is shown too if you prefer scanning.</li>
                  </ol>
                  <form onSubmit={submitPair} className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <input
                      className="input !font-mono"
                      inputMode="numeric"
                      placeholder="e.g. 919876543210"
                      aria-label="WhatsApp number with country code"
                      value={pairPhone}
                      onChange={(e) => setPairPhone(e.target.value)}
                      disabled={busy}
                    />
                    <button type="submit" className="btn btn-primary shrink-0" disabled={busy || !bot.workerAlive}>
                      {busyKey === 'cmd:pair' ? <Loader2 size={16} className="spin" /> : <Smartphone size={16} />}
                      Request pairing code
                    </button>
                  </form>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Use a dedicated number if you can. This is an unofficial WhatsApp connection (Baileys) linked to a real number — WhatsApp&apos;s terms
                    forbid unofficial clients and there is a small ban risk, so the bot sends slowly, one report at a time, only to the BBMP chatbot.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={busy || !bot.workerAlive}
                  onClick={() => {
                    if (window.confirm('Reconnect the WhatsApp bot? Any report mid-send will be flagged for attention.')) {
                      void sendCommand('reconnect', undefined, 'Reconnect requested. The bot will restart its WhatsApp connection.')
                    }
                  }}
                >
                  <RotateCcw size={14} /> Reconnect
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busy || !bot.workerAlive}
                  onClick={() => {
                    if (window.confirm('Unlink this WhatsApp number from WardHub? You will need to pair again to resume auto-submission.')) {
                      void sendCommand('logout', undefined, 'Unlink requested. The WhatsApp session will be removed.')
                    }
                  }}
                >
                  <LogOut size={14} /> Unlink number
                </button>
              </div>
            </div>

            {/* Pairing code / QR */}
            <div className="rounded-2xl border border-line bg-[var(--surface-2)] p-4 sm:p-5">
              {bot.pairingCode ? (
                <div>
                  <div className="text-xs font-medium text-muted">Pairing code for +{bot.pairingPhone || '…'}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <span className="font-mono text-4xl font-extrabold tracking-[0.14em] text-[var(--brand-strong)] sm:text-[2.75rem]">{bot.pairingCode}</span>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={async () => {
                        if (await copyText(bot.pairingCode!)) {
                          setCopied(true)
                          setTimeout(() => setCopied(false), 1800)
                        }
                      }}
                    >
                      {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Enter this in WhatsApp <strong className="font-semibold text-ink-2">within about a minute</strong> of requesting it. If it expires, request a new
                    code. The field refreshes automatically.
                  </p>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 text-sm text-muted">
                  <Smartphone size={17} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" />
                  <p className="leading-relaxed">
                    {bot.status === 'connected'
                      ? 'Already linked. No pairing code needed.'
                      : bot.status === 'pairing'
                        ? 'Waiting for the pairing code from WhatsApp. This usually takes 2 to 5 seconds…'
                        : 'Request a pairing code and it will appear here in large type, valid for about a minute.'}
                  </p>
                </div>
              )}

              {bot.qrPng && bot.status !== 'connected' && (
                <div className="mt-4 border-t border-line pt-4">
                  <button type="button" className="flex w-full items-center justify-between gap-2 text-left text-sm font-semibold" onClick={() => setShowQr((s) => !s)} aria-expanded={showQr}>
                    <span className="inline-flex items-center gap-2"><QrCode size={16} className="text-[var(--brand-strong)]" /> QR code fallback</span>
                    {showQr ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                  {showQr && (
                    <div className="mt-3 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={bot.qrPng} alt="WhatsApp link QR code, scan from WhatsApp Linked devices" className="h-44 w-44 rounded-xl border border-line bg-white p-2" />
                      <p className="text-xs leading-relaxed text-muted">
                        Scan from <strong className="font-semibold text-ink-2">WhatsApp → Linked devices → Link a device</strong>. QR codes refresh every ~20 seconds;
                        if this one is stale, use the pairing code above instead. Pairing codes are more reliable for this setup.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {bot.status !== 'connected' && !bot.pairingCode && !bot.qrPng && !bot.lastError && (
                <div className="mt-4 flex items-center gap-2 text-xs text-muted">
                  <Loader2 size={14} className={bot.workerAlive ? 'spin' : ''} /> Waiting for WhatsApp…
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------ Tabs ------------------------------ */}
      <div className="mt-8 flex flex-wrap items-center gap-1.5 border-b border-line" role="tablist" aria-label="Console sections">
        {[
          { id: 'queue' as const, label: 'Report queue', count: reports.length, alert: counts.attention },
          { id: 'chat' as const, label: 'WhatsApp chat', count: data?.messages.length ?? 0 },
          { id: 'commands' as const, label: 'Bot commands', count: data?.commands.length ?? 0 },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-sm font-semibold transition-colors ${
              tab === t.id ? 'border-[var(--brand)] text-ink' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {t.label}
            <span className={`rounded-full px-1.5 text-[0.7rem] tabular-nums ${tab === t.id ? 'bg-[var(--brand-soft)] text-[var(--brand-strong)]' : 'bg-[var(--surface-2)] text-muted'}`}>{t.count}</span>
            {t.alert ? <span className="rounded-full bg-[var(--danger)] px-1.5 text-[0.68rem] font-bold text-white">{t.alert}!</span> : null}
          </button>
        ))}
      </div>

      {/* ------------------------------ Queue tab ------------------------------ */}
      {tab === 'queue' && (
        <section className="mt-5" role="tabpanel">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', 'All', counts.all],
                ['attention', 'Needs attention', counts.attention],
                ['active', 'Queued / sending', counts.active],
                ['submitted', 'Sent to BBMP', counts.submitted],
                ['resolved', 'Resolved', counts.resolved],
                ['cancelled', 'Cancelled', counts.cancelled],
              ] as const
            ).map(([id, label, n]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === id ? 'border-transparent bg-[var(--ink)] text-[var(--bg)]' : 'border-line bg-[var(--surface)] text-ink-2 hover:border-[var(--line-strong)]'
                }`}
              >
                {label}
                <span className="tabular-nums opacity-75">{n}</span>
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="card mt-4 px-6 py-12 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-2)] text-muted"><MessageCircle size={22} /></span>
              <p className="mt-3 text-sm font-semibold">{reports.length === 0 ? 'No reports have been filed yet.' : 'Nothing in this view.'}</p>
              <p className="mt-1 text-xs text-muted">
                {reports.length === 0 ? 'Citizens’ reports appear here the moment they are submitted.' : 'Try another filter.'}
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {filtered.map((r) => (
                <ReportRow
                  key={r.id}
                  r={r}
                  onAction={reportAction}
                  busyKey={busyKey}
                  selected={selectedReport === r.id}
                  onSelect={() => setSelectedReport((cur) => (cur === r.id ? '' : r.id))}
                />
              ))}
            </ul>
          )}

          <p className="mt-5 text-xs leading-relaxed text-muted">
            Actions here update WardHub&apos;s own tracker and database only — they do not change anything inside BBMP&apos;s systems. To change an official
            complaint, use the BBMP chatbot, helpline 1533 or CLEARIT.
          </p>
        </section>
      )}

      {/* ------------------------------ Chat tab ------------------------------ */}
      {tab === 'chat' && data && (
        <section className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]" role="tabpanel">
          <div className="card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="text-sm font-bold">Messages with the BBMP chatbot</h2>
              <span className="text-xs text-muted">{data.messages.length} recent, newest last</span>
            </div>
            <div className="max-h-[32rem] space-y-2.5 overflow-y-auto bg-[var(--surface-2)] p-4">
              {data.messages.length === 0 && (
                <p className="py-8 text-center text-sm text-muted">No WhatsApp messages yet. Once the bot is linked and a report is sent, the conversation appears here.</p>
              )}
              {data.messages
                .slice()
                .reverse()
                .map((m) => (
                  <div key={m.id} className={`flex flex-col ${m.direction === 'out' ? 'items-end' : 'items-start'}`}>
                    <div className={`bubble ${m.direction === 'out' ? 'bubble-out' : 'bubble-in'}`}>
                      {m.text || <span className="italic opacity-60">[{m.msg_type}]</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 px-1 text-[0.66rem] text-muted">
                      <span>{m.direction === 'out' ? 'WardHub bot to BBMP' : 'BBMP bot'}</span>
                      <span>{timeAgo(m.at)}</span>
                      <span>{formatIST(m.at)}</span>
                      {m.report_id ? <span className="font-mono">{m.report_id}</span> : null}
                    </div>
                  </div>
                ))}
              <div ref={chatEndRef} />
            </div>
          </div>

          <div className="space-y-4">
            <form onSubmit={submitReply} className="card p-4">
              <h3 className="flex items-center gap-2 text-sm font-bold"><Send size={15} className="text-[var(--brand-strong)]" /> Send a manual reply</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Sends a message from the linked number straight to the BBMP chatbot&apos;s chat — use it when the automated flow got stuck and a human needs to
                nudge it (e.g. resend the photo or give the complaint details).
              </p>
              <label className="label mt-3 !mb-1.5 !text-xs" htmlFor="reply-report">Attach to report (optional)</label>
              <select id="reply-report" className="select !py-1.5 !text-sm" value={replyReport} onChange={(e) => setReplyReport(e.target.value)}>
                <option value="">No specific report</option>
                {reports
                  .filter((r) => r.status !== 'cancelled')
                  .slice(0, 40)
                  .map((r) => (
                    <option key={r.id} value={r.id}>{r.id} — {categoryLabel(r.category)} ({r.status})</option>
                  ))}
              </select>
              <label className="label mt-3 !mb-1.5 !text-xs" htmlFor="reply-text">Message</label>
              <textarea
                id="reply-text"
                className="textarea !min-h-[5.5rem] !text-sm"
                maxLength={2000}
                placeholder="e.g. Resending the photo for Ward 41 complaint — please register it."
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm mt-3 w-full" disabled={busy || !replyText.trim() || !data.bot.workerAlive}>
                {busyKey === 'cmd:reply' ? <Loader2 size={14} className="spin" /> : <Send size={14} />} Send to WhatsApp chat
              </button>
              {!data.bot.workerAlive && <p className="mt-2 text-xs text-[var(--danger)]">The bot worker must be running to send replies.</p>}
            </form>
            <div className="rounded-2xl border border-line bg-[var(--surface-2)] p-4 text-xs leading-relaxed text-muted">
              <strong className="font-semibold text-ink-2">Remember:</strong> the transcript is with the official BBMP / BSWML WhatsApp chatbot
              {data.bbmpNumber ? <> (+{data.bbmpNumber})</> : null} only. The bot ignores messages from every other chat.
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------ Commands tab ------------------------------ */}
      {tab === 'commands' && data && (
        <section className="mt-5" role="tabpanel">
          <div className="card overflow-hidden">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-bold">Recent bot commands</h2>
              <p className="mt-0.5 text-xs text-muted">Queued by this console and picked up by the worker within a couple of seconds.</p>
            </div>
            {data.commands.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">No commands sent yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {data.commands.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-start gap-3 px-4 py-3 text-sm">
                    <span className={`chip shrink-0 ${c.status === 'done' ? 'chip-ok' : c.status === 'error' ? 'chip-danger' : 'chip-accent'}`}>
                      {c.status === 'done' ? <Check size={12} /> : c.status === 'error' ? <XCircle size={12} /> : <Clock size={12} />}
                      {c.status}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{COMMAND_LABEL[c.type] || c.type}</div>
                      {c.result && <div className="mt-0.5 break-words text-xs leading-snug text-muted">{c.result}</div>}
                    </div>
                    <span className="shrink-0 text-xs text-muted">{formatIST(c.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
