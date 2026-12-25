'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  ThumbsUp,
  X,
} from 'lucide-react'
import type { PublicReport } from '@/lib/format'
import {
  buildComplaintText,
  categoryEmoji,
  categoryLabel,
  coordsText,
  formatIST,
  mapLink,
  osmLink,
  timeAgo,
  waLink,
} from '@/lib/format'
import { OFFICIAL, WARD } from '@/lib/types'
import StatusBadge from './StatusBadge'

interface EventItem {
  id: number
  at: string
  kind: string
  message: string
}

interface DetailData {
  report: PublicReport
  events: EventItem[]
}

const BBMP_DIGITS = OFFICIAL.waNumberDisplay.replace(/\D/g, '')

/* ------------------------------ progress model ------------------------------ */

type StepState = 'done' | 'active' | 'pending' | 'warn'

function buildSteps(r: PublicReport): { label: string; detail?: string; state: StepState }[] {
  const f = r.flow_state
  const registered = r.status === 'submitted' || r.status === 'resolved'
  const started = registered || ['starting', 'greeted', 'photo_sent', 'location_sent', 'phone_sent'].includes(f)
  const photoSent = registered || ['photo_sent', 'location_sent', 'phone_sent'].includes(f)
  const locSent = registered || ['location_sent', 'phone_sent'].includes(f)
  const phoneSent = registered || f === 'phone_sent'
  const trouble = r.status === 'needs_attention' || r.status === 'failed'
  const queuedOrBeyond = r.status !== 'queued' || f !== 'none'

  const pendingState = (ok: boolean): StepState => (ok ? 'done' : trouble ? 'pending' : 'pending')

  const steps: { label: string; detail?: string; state: StepState }[] = [
    { label: 'Report received with a geotagged photo', state: 'done', detail: `Ward ${WARD.number} · ${WARD.name}` },
    {
      label: 'Queued for the BBMP WhatsApp bot',
      state: queuedOrBeyond ? 'done' : trouble ? 'pending' : 'active',
      detail: `Official chatbot ${OFFICIAL.waNumberDisplay}`,
    },
    {
      label: 'Said “Hi” to the BBMP chatbot',
      state: started ? 'done' : trouble ? 'pending' : 'pending',
    },
    {
      label: 'Geotagged photo sent',
      state: pendingState(photoSent),
      detail: photoSent ? 'Location + time watermark burned into the image' : undefined,
    },
    {
      label: 'Location pin sent',
      state: pendingState(locSent),
      detail: locSent ? coordsText(r.lat, r.lng) : undefined,
    },
    {
      label: 'Contact number sent',
      state: pendingState(phoneSent),
      detail: phoneSent ? 'The phone number you entered goes to the BBMP bot' : undefined,
    },
    {
      label: registered ? 'Complaint registered with BBMP' : 'Waiting for the complaint number',
      state: registered ? 'done' : trouble ? 'warn' : started ? 'active' : 'pending',
      detail: registered ? (r.complaint_id ? `Complaint no. ${r.complaint_id}` : 'Confirmed by the bot') : undefined,
    },
  ]

  if (registered && r.stage >= 1) steps.push({ label: 'Acknowledged by the ward', state: r.stage > 1 ? 'done' : 'active' })
  if (registered && r.stage >= 2) steps.push({ label: 'Crew dispatched', state: r.stage > 2 ? 'done' : 'active' })
  if (r.status === 'resolved' || r.stage >= 3) steps.push({ label: 'Issue resolved', state: 'done', detail: 'Marked resolved — thanks for keeping Ward 41 clean' })

  return steps
}

const KIND_ICON: Record<string, typeof Camera> = {
  created: Camera,
  status: RefreshCw,
  whatsapp: MessageCircle,
  clearit: Building2,
  officer: ShieldCheck,
  vote: ThumbsUp,
}

/* ------------------------------ helpers ------------------------------ */

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}

/* ------------------------------ component ------------------------------ */

export default function TrackerDetail({ id }: { id: string }) {
  const [data, setData] = useState<DetailData | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [voted, setVoted] = useState(false)
  const [voting, setVoting] = useState(false)
  const [voteMsg, setVoteMsg] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [shareMsg, setShareMsg] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    try {
      setIsNew(new URLSearchParams(window.location.search).get('new') === '1')
      setVoted(localStorage.getItem(`wh-voted-${id}`) === '1')
    } catch {
      // ignore
    }
  }, [id])

  // Poll: fast while the bot is working, slow afterwards.
  useEffect(() => {
    let alive = true
    const tick = async () => {
      try {
        const res = await fetch(`/api/reports/${encodeURIComponent(id)}`, { cache: 'no-store' })
        if (res.status === 404) {
          if (alive) {
            setNotFound(true)
            setLoading(false)
          }
          return
        }
        if (!res.ok) throw new Error('Could not load this report')
        const d = (await res.json()) as DetailData
        if (!alive) return
        setData(d)
        setLoading(false)
        setError(null)
        if (timerRef.current) clearTimeout(timerRef.current)
        const fast = d.report.status === 'queued' || d.report.status === 'sending'
        timerRef.current = setTimeout(tick, fast ? 3000 : 15000)
      } catch (e) {
        if (!alive) return
        setError((e as Error).message || 'Could not load this report')
        setLoading(false)
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(tick, 8000)
      }
    }
    void tick()
    return () => {
      alive = false
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [id])

  const r = data?.report
  const events = data?.events ?? []

  const complaintText = useMemo(() => {
    if (!r) return ''
    return buildComplaintText({
      category: r.category,
      description: r.description,
      landmark: r.landmark,
      address: r.address,
      lat: r.lat,
      lng: r.lng,
      complaintId: r.complaint_id,
    })
  }, [r])

  const flashCopied = useCallback((key: string) => {
    setCopiedKey(key)
    setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800)
  }, [])

  async function copy(key: string, text: string) {
    const ok = await copyToClipboard(text)
    if (ok) flashCopied(key)
  }

  async function vote() {
    if (!r || voted || voting) return
    setVoting(true)
    setVoteMsg(null)
    try {
      const res = await fetch(`/api/reports/${encodeURIComponent(id)}/vote`, { method: 'POST' })
      const d = (await res.json().catch(() => ({}))) as { votes?: number; added?: boolean; error?: string }
      if (!res.ok) throw new Error(d.error || 'Could not add your confirmation')
      setData((prev) => (prev && typeof d.votes === 'number' ? { ...prev, report: { ...prev.report, votes: d.votes } } : prev))
      setVoted(true)
      try {
        localStorage.setItem(`wh-voted-${id}`, '1')
      } catch {
        // ignore
      }
      setVoteMsg(d.added === false ? 'You had already backed this report — thank you!' : 'Added! Neighbours and the ward can see this is a real problem.')
    } catch (e) {
      setVoteMsg((e as Error).message || 'Could not add your confirmation')
    } finally {
      setVoting(false)
    }
  }

  async function sharePhoto() {
    if (!r || sharing) return
    setSharing(true)
    setShareMsg(null)
    try {
      const res = await fetch(r.photo_url)
      if (!res.ok) throw new Error('Could not load the photo')
      const blob = await res.blob()
      const file = new File([blob], `wardhub-${r.id}.jpg`, { type: blob.type || 'image/jpeg' })
      const shareData: ShareData = { files: [file], text: complaintText, title: `WardHub complaint ${r.id}` }
      if (typeof navigator.share === 'function' && (typeof navigator.canShare !== 'function' || navigator.canShare(shareData))) {
        await navigator.share(shareData)
        setShareMsg('Share sheet opened — choose WhatsApp, pick the BBMP chat (+91 94481 97197) and send. If the caption got dropped, paste the copied complaint text too.')
      } else {
        // Desktop / unsupported browsers: download the photo, copy the text, open the chat.
        downloadBlob(file, file.name)
        const ok = await copyToClipboard(complaintText)
        window.open(waLink(BBMP_DIGITS, complaintText), '_blank', 'noopener')
        setShareMsg(`Photo downloaded${ok ? ' and complaint text copied' : ''}. Attach the photo in the BBMP chat that just opened and paste the text.`)
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setShareMsg('Sharing is not available right now. Download the photo and copy the complaint text instead.')
    } finally {
      setSharing(false)
    }
  }

  async function downloadPhoto() {
    if (!r) return
    try {
      const res = await fetch(r.photo_url)
      if (!res.ok) throw new Error('Could not load the photo')
      downloadBlob(await res.blob(), `wardhub-${r.id}-geotagged.jpg`)
    } catch {
      window.open(r.photo_url, '_blank', 'noopener')
    }
  }

  if (loading) {
    return (
      <div className="wrap-x py-10">
        <div className="skeleton h-4 w-28" />
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
          <div className="card overflow-hidden">
            <div className="skeleton aspect-[16/10] !rounded-none" />
            <div className="space-y-3 p-6">
              <div className="skeleton h-6 w-1/2" />
              <div className="skeleton h-4 w-full" />
              <div className="skeleton h-4 w-3/4" />
            </div>
          </div>
          <div className="card space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-5 w-full" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (notFound || (!loading && !r)) {
    return (
      <div className="wrap-x py-16">
        <div className="card mx-auto max-w-lg p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--surface-2)] text-muted"><MapPin size={26} /></span>
          <h1 className="mt-4 text-2xl font-extrabold">Report not found</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            This report doesn&apos;t exist, or it was hidden from the public tracker by the reporter or an operator.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Link href="/tracker" className="btn btn-outline"><ArrowLeft size={16} /> Back to tracker</Link>
            <Link href="/report" className="btn btn-primary"><Camera size={16} /> Report an issue</Link>
          </div>
        </div>
      </div>
    )
  }

  if (!r) return null

  const steps = buildSteps(r)
  const trouble = r.status === 'needs_attention' || r.status === 'failed'
  const gmaps = mapLink(r.lat, r.lng)
  const osm = osmLink(r.lat, r.lng)
  const waOpen = waLink(BBMP_DIGITS, complaintText)
  const clearitRequested = !!r.clearit_status || !!r.clearit_request_id

  return (
    <div className="wrap-x pb-10 pt-6 md:pt-10">
      <Link href="/tracker" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted no-underline hover:text-ink">
        <ArrowLeft size={15} /> Public tracker
      </Link>

      {/* New report banner */}
      {isNew && (
        <div
          role="status"
          className={`rise mt-4 flex items-start gap-3 rounded-2xl border p-4 sm:p-5 ${
            trouble
              ? 'border-[color-mix(in_srgb,var(--warn)_45%,transparent)] bg-[var(--warn-soft)]'
              : r.status === 'submitted' || r.status === 'resolved'
                ? 'border-[color-mix(in_srgb,var(--ok)_40%,transparent)] bg-[var(--ok-soft)]'
                : 'border-[color-mix(in_srgb,var(--brand)_35%,transparent)] bg-[var(--brand-soft)]'
          }`}
        >
          {trouble ? <AlertTriangle size={22} className="mt-0.5 shrink-0 text-[var(--warn)]" /> : <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-[var(--ok)]" />}
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold">{trouble ? 'Report saved — but it needs a hand' : 'Report received. Thank you for stepping up!'}</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-2">
              {trouble
                ? 'The automatic WhatsApp step could not finish. Use the one-tap share option on this page to send it yourself — it takes about 20 seconds.'
                : r.status === 'submitted' || r.status === 'resolved'
                  ? `It has already been submitted to the BBMP WhatsApp chatbot.${r.complaint_id ? ` Complaint number ${r.complaint_id}.` : ''}`
                  : 'Your geotagged photo is queued for the BBMP WhatsApp bot. Keep this page open to watch each step live — usually under a minute.'}
            </p>
          </div>
          <button type="button" onClick={() => setIsNew(false)} className="rounded-lg p-1.5 text-muted hover:bg-[color-mix(in_srgb,var(--ink)_8%,transparent)]" aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-4 flex items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] p-3.5 text-sm text-[var(--danger)]">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {/* Header */}
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip chip-brand"><span className="live-dot" /> Ward {r.ward}</span>
            <span className="chip">Reported {timeAgo(r.created_at)}</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight sm:text-[2rem]">
            <span aria-hidden="true" className="mr-2">{categoryEmoji(r.category)}</span>
            {categoryLabel(r.category)}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Report <span className="font-mono font-semibold text-ink-2">{r.id}</span> · {formatIST(r.created_at)}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <StatusBadge status={r.status} size="lg" />
          {r.status_detail && <span className="max-w-xs text-xs leading-snug text-muted sm:text-right">{r.status_detail}</span>}
        </div>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        {/* ------------------------------ Main column ------------------------------ */}
        <div className="min-w-0 space-y-6">
          {/* Photo */}
          <div className="card overflow-hidden">
            <div className="relative bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.photo_url} alt={`Geotagged photo for ${categoryLabel(r.category)} report ${r.id}`} className="max-h-[30rem] w-full object-contain" />
            </div>
            <div className="space-y-3 p-5">
              <div className="flex items-start gap-2.5">
                <MapPin size={18} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold leading-snug">{r.landmark || r.address || `Ward ${WARD.number}, ${WARD.name}, Bengaluru`}</div>
                  {r.landmark && r.address && <div className="mt-0.5 text-xs leading-snug text-muted">{r.address}</div>}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="chip !font-mono">
                      {r.lat != null && r.lng != null ? `${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}` : 'No coordinates'}
                    </span>
                    {gmaps && (
                      <a href={gmaps} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                        <ExternalLink size={13} /> Google Maps
                      </a>
                    )}
                    {osm && (
                      <a href={osm} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                        <ExternalLink size={13} /> OpenStreetMap
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Details */}
          <div className="card p-5 sm:p-6">
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-muted">What was reported</h2>
            <p className="mt-3 whitespace-pre-line text-[0.98rem] leading-relaxed">{r.description}</p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-[var(--surface-2)] p-3.5">
                <div className="text-[0.7rem] font-bold uppercase tracking-wide text-muted">BBMP complaint number</div>
                {r.complaint_id ? (
                  <div className="mt-1 flex items-center gap-2">
                    <span className="font-mono text-lg font-extrabold tracking-tight text-[var(--brand-strong)]">{r.complaint_id}</span>
                    <button type="button" className="rounded-lg p-1 text-muted hover:bg-[var(--surface-3)] hover:text-ink" onClick={() => copy('cid', r.complaint_id!)} aria-label="Copy complaint number">
                      {copiedKey === 'cid' ? <Check size={15} /> : <Copy size={15} />}
                    </button>
                  </div>
                ) : (
                  <div className="mt-1 text-sm text-muted">
                    {r.status === 'submitted' || r.status === 'resolved'
                      ? 'Registered — the chatbot did not share a number. Use the CDC / helpline with your report ID.'
                      : 'Pending — it appears here as soon as the BBMP chatbot confirms the complaint.'}
                  </div>
                )}
              </div>
              <div className="rounded-xl border border-line bg-[var(--surface-2)] p-3.5">
                <div className="text-[0.7rem] font-bold uppercase tracking-wide text-muted">Community backing</div>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-lg font-extrabold tabular-nums">{r.votes}</span>{' '}
                    <span className="text-sm text-muted">{r.votes === 1 ? 'neighbour confirms' : 'neighbours confirm'} this</span>
                  </div>
                  <button
                    type="button"
                    onClick={vote}
                    disabled={voted || voting || r.status === 'cancelled'}
                    className={`btn btn-sm ${voted ? 'btn-outline !text-[var(--ok)]' : 'btn-primary'}`}
                    aria-pressed={voted}
                  >
                    {voting ? <Loader2 size={14} className="spin" /> : voted ? <Check size={14} /> : <ThumbsUp size={14} />}
                    {voted ? 'You backed this' : 'I see this too'}
                  </button>
                </div>
                {voteMsg && <p className="mt-2 text-xs leading-snug text-muted" role="status">{voteMsg}</p>}
              </div>
            </div>

            {/* CLEARIT */}
            {clearitRequested && (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-line bg-[var(--surface-2)] p-3.5 text-sm">
                <Building2 size={17} className="mt-0.5 shrink-0 text-[var(--warn)]" />
                <div>
                  <div className="font-semibold">BSWML CLEARIT portal <span className="chip chip-accent ml-1 !py-0 !text-[0.64rem]">Optional channel</span></div>
                  <div className="mt-1 text-muted">
                    {r.clearit_request_id ? (
                      <>Request <span className="font-mono font-bold text-ink">{r.clearit_request_id}</span> — {r.clearit_status || 'pending AE site verification'}.{' '}
                        <a className="font-semibold text-ink underline decoration-[var(--line-strong)] underline-offset-2" href={OFFICIAL.clearitTrackerUrl} target="_blank" rel="noopener noreferrer">Track on CLEARIT</a></>
                    ) : r.clearit_status && r.clearit_status !== 'pending' && r.clearit_status !== 'submitting' ? (
                      <>Status: <span className="text-ink-2">{r.clearit_status}</span></>
                    ) : (
                      'Queued for automatic submission through the public CLEARIT citizen form…'
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Activity timeline */}
          <div className="card p-5 sm:p-6">
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Activity</h2>
            <ol className="mt-4 space-y-0">
              {events.map((ev, i) => {
                const Icon = KIND_ICON[ev.kind] ?? RefreshCw
                const last = i === events.length - 1
                return (
                  <li key={ev.id} className="relative flex gap-3.5 pb-5 last:pb-0">
                    {!last && <span className="absolute left-[15px] top-8 h-[calc(100%-1.6rem)] w-px bg-[var(--line)]" aria-hidden="true" />}
                    <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-[var(--surface)] text-[var(--brand-strong)]">
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0 pt-1">
                      <p className="text-sm leading-snug text-ink-2">{ev.message}</p>
                      <p className="mt-0.5 text-xs text-muted">{formatIST(ev.at)} · {timeAgo(ev.at)}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>
        </div>

        {/* ------------------------------ Sidebar ------------------------------ */}
        <aside className="space-y-5 lg:sticky lg:top-24">
          {/* Progress */}
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Progress</h2>
              {(r.status === 'queued' || r.status === 'sending') && (
                <span className="chip chip-info"><span className="live-dot" /> live</span>
              )}
            </div>
            <ol className="mt-4 space-y-3.5">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
                    {s.state === 'done' && <CheckCircle2 size={18} className="text-[var(--ok)]" />}
                    {s.state === 'active' && <Loader2 size={17} className="spin text-[var(--info)]" />}
                    {s.state === 'pending' && <Circle size={15} className="text-[var(--line-strong)]" />}
                    {s.state === 'warn' && <AlertTriangle size={17} className="text-[var(--warn)]" />}
                  </span>
                  <div className="min-w-0">
                    <div className={`text-sm leading-snug ${s.state === 'pending' ? 'text-muted' : s.state === 'warn' ? 'font-semibold text-[var(--warn)]' : 'font-semibold text-ink'}`}>
                      {s.label}
                    </div>
                    {s.detail && <div className="mt-0.5 break-words text-xs leading-snug text-muted">{s.detail}</div>}
                  </div>
                </li>
              ))}
            </ol>
            {(r.status === 'cancelled') && (
              <p className="mt-4 rounded-lg bg-[var(--surface-2)] p-3 text-xs text-muted">This report was cancelled and won&apos;t be sent.</p>
            )}
          </div>

          {/* Manual fallbacks */}
          <div className={`card p-5 ${trouble ? '!border-[color-mix(in_srgb,var(--warn)_45%,transparent)]' : ''}`}>
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Share2 size={16} className={trouble ? 'text-[var(--warn)]' : 'text-[var(--brand-strong)]'} />
              {trouble ? 'Send it yourself — 3 quick steps' : 'Prefer to send it yourself?'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {trouble
                ? 'The bot could not finish this one. Share the geotagged photo and details to the BBMP WhatsApp chatbot by hand; it takes about 20 seconds.'
                : 'The same geotagged photo and complaint text are ready to share. Works even if the auto-send bot is offline.'}
            </p>

            <ol className="mt-3 space-y-1.5 text-xs leading-relaxed text-ink-2">
              <li><span className="font-bold text-ink">1.</span> Tap <strong>Share photo</strong> → choose WhatsApp → BBMP chat <span className="font-mono">{OFFICIAL.waNumberDisplay}</span>.</li>
              <li><span className="font-bold text-ink">2.</span> If the caption got dropped, tap <strong>Open chat + text</strong> or <strong>Copy text</strong> and send the message.</li>
              <li><span className="font-bold text-ink">3.</span> The chatbot will ask for your phone number — send the number you reported with.</li>
            </ol>

            <div className="mt-4 grid gap-2">
              <button type="button" onClick={sharePhoto} disabled={sharing || r.status === 'cancelled'} className={`btn ${trouble ? 'btn-accent' : 'btn-primary'}`}>
                {sharing ? <Loader2 size={16} className="spin" /> : <Share2 size={16} />}
                Share photo + text
              </button>
              <a href={waOpen} target="_blank" rel="noopener noreferrer" className="btn btn-outline">
                <MessageCircle size={16} /> Open chat + text
              </a>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => copy('text', complaintText)}>
                  {copiedKey === 'text' ? <Check size={14} /> : <Copy size={14} />} {copiedKey === 'text' ? 'Copied!' : 'Copy text'}
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={downloadPhoto}>
                  <Download size={14} /> Save photo
                </button>
              </div>
            </div>

            {shareMsg && (
              <p className="mt-3 rounded-lg bg-[var(--surface-2)] p-2.5 text-xs leading-snug text-ink-2" role="status">{shareMsg}</p>
            )}

            <div className="mt-4 border-t border-line pt-3">
              <div className="text-[0.7rem] font-bold uppercase tracking-wide text-muted">Or escalate</div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <a href={`tel:${OFFICIAL.helpline}`} className="btn btn-outline btn-sm"><Phone size={14} /> Call 1533</a>
                <a href={OFFICIAL.clearitUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm"><Building2 size={14} /> CLEARIT</a>
              </div>
            </div>
          </div>

          {/* Trust note */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-[var(--surface-2)] p-4 text-xs leading-relaxed text-muted">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" />
            <span>
              Sent through the official BBMP/BSWML WhatsApp chatbot ({OFFICIAL.waNumberDisplay}). WardHub is an independent citizen tool and is not
              affiliated with BBMP. Keep the complaint number from the chat for follow-up.
            </span>
          </div>
        </aside>
      </div>
    </div>
  )
}
