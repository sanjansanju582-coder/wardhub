'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Camera, CheckCircle2, RefreshCw, Send, ThumbsUp, TriangleAlert, Wifi, WifiOff } from 'lucide-react'
import type { PublicReport } from '@/lib/format'
import type { Stats } from '@/lib/types'
import ReportCard from './ReportCard'

type Filter = 'all' | 'open' | 'submitted' | 'resolved' | 'attention'

const FILTERS: { id: Filter; label: string; match: (r: PublicReport) => boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'open', label: 'In progress', match: (r) => ['queued', 'sending', 'submitted', 'needs_attention'].includes(r.status) },
  { id: 'submitted', label: 'Sent to BBMP', match: (r) => r.status === 'submitted' },
  { id: 'resolved', label: 'Resolved', match: (r) => r.status === 'resolved' },
  { id: 'attention', label: 'Needs attention', match: (r) => r.status === 'needs_attention' || r.status === 'failed' },
]

export default function TrackerClient() {
  const [reports, setReports] = useState<PublicReport[] | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [botAvailable, setBotAvailable] = useState<boolean | null>(null)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setRefreshing(true)
      const [rRes, sRes, bRes] = await Promise.all([fetch('/api/reports?limit=200'), fetch('/api/stats'), fetch('/api/bot/status')])
      if (!rRes.ok) throw new Error('Could not load reports')
      const rData = (await rRes.json()) as { reports: PublicReport[] }
      setReports(rData.reports)
      if (sRes.ok) setStats((await sRes.json()) as Stats)
      if (bRes.ok) setBotAvailable(!!((await bRes.json()) as { available?: boolean }).available)
      setUpdatedAt(new Date())
      setError(null)
    } catch (e) {
      setError((e as Error).message || 'Could not load the tracker')
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 10000)
    return () => clearInterval(id)
  }, [load])

  const counts = useMemo(() => {
    const list = reports ?? []
    return Object.fromEntries(FILTERS.map((f) => [f.id, list.filter(f.match).length])) as Record<Filter, number>
  }, [reports])

  const visible = useMemo(() => (reports ?? []).filter(FILTERS.find((f) => f.id === filter)?.match ?? (() => true)), [reports, filter])

  return (
    <div className="wrap-x pb-10 pt-8 md:pt-12">
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <span className="kicker"><span className="live-dot" /> Public tracker · Ward 41</span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Ward 41 complaints, in the open.</h1>
          <p className="mt-3 text-[0.98rem] leading-relaxed text-muted">
            Every report filed through WardHub — with its geotagged photo, status and the complaint number the BBMP chatbot returns.
            Add <strong className="font-semibold text-ink">“I see this too”</strong> to back a neighbour&apos;s report.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className={`chip ${botAvailable ? 'chip-ok' : 'chip-accent'} !py-1.5`}>
            {botAvailable === null ? 'Checking bot…' : botAvailable ? <><Wifi size={13} /> WhatsApp bot online</> : <><WifiOff size={13} /> Bot offline — manual share</>}
          </span>
          <button type="button" onClick={() => void load()} className="btn btn-outline btn-sm" disabled={refreshing} aria-label="Refresh tracker">
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Reports filed', value: stats?.total ?? reports?.length ?? 0, icon: Camera, tint: 'bg-[var(--brand-soft)] text-[var(--brand-strong)]' },
          { label: 'Sent to BBMP', value: stats?.submitted ?? 0, icon: Send, tint: 'bg-[var(--info-soft)] text-[var(--info)]' },
          { label: 'Resolved', value: stats?.resolved ?? 0, icon: CheckCircle2, tint: 'bg-[var(--ok-soft)] text-[var(--ok)]' },
          { label: 'Neighbour confirmations', value: stats?.votes ?? 0, icon: ThumbsUp, tint: 'bg-[var(--accent-soft)] text-[var(--warn)]' },
        ].map((s) => (
          <div key={s.label} className="card flex items-center gap-3 p-4">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s.tint}`}><s.icon size={19} /></span>
            <div>
              <div className="text-2xl font-extrabold leading-none tabular-nums">{s.value}</div>
              <div className="mt-1 text-xs font-medium text-muted">{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="mt-7 flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter reports">
        {FILTERS.map((f) => {
          const active = filter === f.id
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                active ? 'border-transparent bg-[var(--ink)] text-[var(--bg)]' : 'border-line bg-[var(--surface)] text-ink-2 hover:border-[var(--line-strong)]'
              }`}
            >
              {f.label}
              <span className={`rounded-full px-1.5 text-[0.7rem] tabular-nums ${active ? 'bg-[color-mix(in_srgb,var(--bg)_24%,transparent)]' : 'bg-[var(--surface-2)] text-muted'}`}>{counts[f.id] ?? 0}</span>
            </button>
          )
        })}
        {updatedAt && <span className="ml-auto text-xs text-muted">Updated {updatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>}
      </div>

      {error && (
        <div className="mt-5 flex items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] p-3.5 text-sm text-[var(--danger)]" role="alert">
          <TriangleAlert size={16} /> {error}
        </div>
      )}

      {/* List */}
      <div className="mt-5">
        {reports === null && !error && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card overflow-hidden">
                <div className="skeleton aspect-[16/10] !rounded-none" />
                <div className="space-y-2.5 p-4">
                  <div className="skeleton h-4 w-2/3" />
                  <div className="skeleton h-3 w-full" />
                  <div className="skeleton h-3 w-4/5" />
                </div>
              </div>
            ))}
          </div>
        )}

        {reports !== null && visible.length === 0 && (
          <div className="card flex flex-col items-center px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-strong)]"><Camera size={26} /></span>
            <h2 className="mt-4 text-lg font-bold">{filter === 'all' ? 'No reports yet' : 'Nothing in this view'}</h2>
            <p className="mt-1.5 max-w-md text-sm text-muted">
              {filter === 'all'
                ? 'Ward 41 is waiting for its first WardHub report. Seen garbage that needs clearing? It takes under a minute.'
                : 'Try another filter, or file a new report.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {filter !== 'all' && <button type="button" className="btn btn-outline" onClick={() => setFilter('all')}>Show all reports</button>}
              <Link href="/report" className="btn btn-primary"><Camera size={16} /> Report an issue</Link>
            </div>
          </div>
        )}

        {visible.length > 0 && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((r) => (
              <ReportCard key={r.id} r={r} />
            ))}
          </div>
        )}
      </div>

      <p className="mt-8 text-xs leading-relaxed text-muted">
        Only reports shared publicly appear here. Phone numbers are never exposed; coordinates are rounded to ~11 m for privacy.
        Complaint numbers are captured from the BBMP chatbot&apos;s reply. WardHub is an independent citizen project, not an official BBMP/BSWML service.
      </p>
    </div>
  )
}
