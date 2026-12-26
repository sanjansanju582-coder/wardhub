'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Camera,
  Download,
  ExternalLink,
  Info,
  Pause,
  Play,
  Search,
  Truck,
  Weight,
} from 'lucide-react'
import {
  BIN_POS,
  DROP_POINTS,
  DROP_POS,
  INITIAL_BINS,
  INITIAL_TRUCKS,
  WEEK,
  WEEK_COLORS,
  binColor,
  binStatus,
  dropHours,
  isDropOpen,
  type BinStatusKey,
  type DropPoint,
  type SampleBin,
  type SampleTruck,
} from '@/lib/sample'

interface Sim {
  bins: SampleBin[]
  trucks: SampleTruck[]
  collected: number
}

const STATUS_TINT: Record<BinStatusKey, string> = {
  ok: 'chip-ok',
  filling: 'chip-accent',
  full: 'chip-accent',
  overflow: 'chip-danger',
}

export default function MonitorClient() {
  const [sim, setSim] = useState<Sim>(() => ({
    bins: INITIAL_BINS.map((b) => ({ ...b })),
    trucks: INITIAL_TRUCKS.map((t) => ({ ...t })),
    collected: 4.2,
  }))
  const [paused, setPaused] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sel, setSel] = useState<{ kind: 'b' | 'd'; i: number } | null>(null)
  const [showBins, setShowBins] = useState(true)
  const [showDrops, setShowDrops] = useState(true)
  const [hour, setHour] = useState<number | null>(null)
  const [openReports, setOpenReports] = useState<number | null>(null)

  // Simulation tick — ported from the original demo (5 s cadence, pauses cleanly).
  useEffect(() => {
    if (paused) return
    const tick = () => {
      setSim((prev) => {
        const bins = prev.bins.map((b) => ({ ...b, f: Math.min(100, b.f + b.r * (0.5 + Math.random())) }))
        let collected = prev.collected
        const trucks = prev.trucks.map((t) => {
          let p = t.p + 4 + Math.random() * 5
          let i = t.i
          if (p >= 100) {
            if (bins[t.route[i]].f > 20) collected += 0.1 + Math.random() * 0.2
            bins[t.route[i]] = { ...bins[t.route[i]], f: 3 + Math.random() * 5 }
            i = (i + 1) % t.route.length
            p = 0
          }
          return { ...t, p, i }
        })
        return { bins, trucks, collected }
      })
      setLastUpdated(new Date())
    }
    const id = setInterval(tick, 5000)
    return () => clearInterval(id)
  }, [paused])

  // Client-only values (avoid SSR/CSR hydration drift).
  useEffect(() => {
    setHour(new Date().getHours())
    let alive = true
    fetch('/api/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { pending?: number } | null) => {
        if (alive && d && typeof d.pending === 'number') setOpenReports(d.pending)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  const avg = Math.round(sim.bins.reduce((s, b) => s + b.f, 0) / sim.bins.length)
  const needNow = sim.bins.filter((b) => b.f >= 85).length
  const weekTotal = WEEK.reduce((s, d) => s + d.wet + d.dry + d.plastic, 0)
  const maxDay = Math.max(...WEEK.map((d) => d.wet + d.dry + d.plastic))

  const filteredBins = useMemo(() => {
    const q = query.trim().toLowerCase()
    return sim.bins
      .map((b, i) => ({ b, i }))
      .filter(
        ({ b }) =>
          (!q || b.n.toLowerCase().includes(q)) &&
          (!typeFilter || b.t === typeFilter) &&
          (!statusFilter || binStatus(b.f).key === statusFilter),
      )
  }, [sim.bins, query, typeFilter, statusFilter])

  function downloadCsv() {
    const rows = [['Bin', 'Type', 'Fill %', 'Status'], ...sim.bins.map((b) => [b.n, b.t, String(Math.round(b.f)), binStatus(b.f).label])]
    const csv = rows.map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'ward41-bin-levels.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }

  function pickMarker(kind: 'b' | 'd', i: number) {
    setSel({ kind, i })
  }

  const selBin = sel?.kind === 'b' ? sim.bins[sel.i] : null
  const selDrop = sel?.kind === 'd' ? DROP_POINTS[sel.i] : null
  const selDropOpen = selDrop && hour != null ? isDropOpen(selDrop, hour) : null

  return (
    <div className="wrap-x pb-10 pt-8 md:pt-12">
      {/* Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <span className="section-label"><Activity size={14} /> Waste monitor, Ward 41</span>
          <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Ward 41 waste monitor</h1>
          <p className="mt-3 text-[0.98rem] leading-relaxed text-muted">
            Simulated bin fill levels, collection trucks and weekly tonnage for V.V. Puram, with the ward map below.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip chip-accent !py-1.5"><Info size={13} /> Simulated sample data</span>
          <button type="button" onClick={() => setPaused((p) => !p)} className="btn btn-outline btn-sm" aria-pressed={paused}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? 'Resume updates' : 'Pause updates'}
          </button>
          <button type="button" onClick={downloadCsv} className="btn btn-outline btn-sm">
            <Download size={14} /> Download CSV
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          {paused ? <span className="h-2 w-2 rounded-full bg-[var(--muted)]" /> : <span className="live-dot" />}
          {paused ? 'Updates paused' : 'Simulation running, updates every 5 seconds'}
        </span>
        <span>{lastUpdated ? `Last updated ${lastUpdated.toLocaleTimeString('en-IN')}` : 'Starting readings…'}</span>
        <span className="text-[var(--warn)]">Bins, trucks and tonnage are illustrative sample data, not real sensor feeds.</span>
      </div>

      {/* KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi icon={<Activity size={18} />} value={String(sim.bins.length)} label="Smart bins online" />
        <Kpi icon={<AlertTriangle size={18} />} value={String(needNow)} label="Need collection now" tone={needNow ? 'warn' : 'default'} />
        <Kpi icon={<Weight size={18} />} value={`${avg}%`} label="Average fill level" />
        <Kpi icon={<Truck size={18} />} value={`${sim.collected.toFixed(1)} t`} label="Collected today" />
        <Kpi
          icon={<Camera size={18} />}
          value={openReports == null ? '—' : String(openReports)}
          label="Open WardHub reports (live)"
          tone="live"
        />
      </div>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* ------------------------------ Bins ------------------------------ */}
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-base font-bold">Smart bin levels</h2>
              <p className="mt-0.5 text-xs text-muted">{filteredBins.length} of {sim.bins.length} bins shown</p>
            </div>
          </div>
          <div className="grid gap-3 border-b border-line bg-[var(--surface-2)] p-4 sm:grid-cols-[1fr_auto_auto]">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input className="input !pl-9" placeholder="Search bins…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search bins" />
            </div>
            <select className="select sm:w-36" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by waste type">
              <option value="">All types</option>
              {['Wet', 'Dry', 'Plastic', 'Mixed', 'Hazardous'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <select className="select sm:w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by fill status">
              <option value="">All statuses</option>
              <option value="ok">Normal</option>
              <option value="filling">Filling</option>
              <option value="full">Almost full</option>
              <option value="overflow">Overflow risk</option>
            </select>
          </div>
          <div className="p-4 sm:p-5">
            {filteredBins.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted">No bins match these filters.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredBins.map(({ b, i }) => {
                  const st = binStatus(b.f)
                  const fill = Math.round(b.f)
                  return (
                    <div key={i} className="rounded-2xl border border-line bg-[var(--surface)] p-4 transition-shadow hover:shadow-[var(--shadow)]">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold leading-snug">{b.n}</h3>
                        <span className={`chip ${STATUS_TINT[st.key]} !py-0.5`}>{st.label}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">{b.t} waste, bin #{i + 1}</p>
                      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--surface-3)]" role="progressbar" aria-valuenow={fill} aria-valuemin={0} aria-valuemax={100} aria-label={`${b.n} fill level`}>
                        <div className="h-full rounded-full transition-[width] duration-700 ease-linear" style={{ width: `${fill}%`, background: binColor(b.f) }} />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        <strong className="text-sm tabular-nums">{fill}% full</strong>
                        <Link href="/report" className="text-xs font-semibold text-[var(--brand-strong)] no-underline hover:underline">
                          Report an issue here
                        </Link>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* ------------------------------ Trucks + chart ------------------------------ */}
        <div className="space-y-6">
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Collection vehicles</h2>
              <span className="chip">{sim.trucks.length} on route</span>
            </div>
            <div className="mt-4 space-y-4">
              {sim.trucks.map((t, i) => {
                const target = sim.bins[t.route[t.i]]
                const eta = Math.max(1, Math.round((100 - t.p) * 0.15))
                return (
                  <div key={i}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold">{t.n}</div>
                        <div className="font-mono text-[0.7rem] text-muted">{t.id}</div>
                      </div>
                      <span className="chip chip-info shrink-0 !py-0.5">ETA ~{eta} min</span>
                    </div>
                    <div className="mt-1 text-xs text-muted">Heading to {target.n}</div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-3)]">
                      <div className="h-full rounded-full bg-[var(--info)] transition-[width] duration-700 ease-linear" style={{ width: `${Math.min(100, Math.round(t.p))}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-bold">Collected this week</h2>
              <span className="text-xs text-muted">{weekTotal.toFixed(1)} t total</span>
            </div>
            <div className="mt-5 flex h-44 items-end gap-2.5 sm:gap-3.5" role="img" aria-label={`Stacked bar chart of waste collected per day this week, totalling ${weekTotal.toFixed(1)} tonnes`}>
              {WEEK.map((d) => {
                const total = d.wet + d.dry + d.plastic
                const h = (total / maxDay) * 100
                return (
                  <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${d.day}: ${total.toFixed(1)} t (wet ${d.wet}, dry ${d.dry}, plastic ${d.plastic})`}>
                    <span className="text-[0.62rem] font-semibold tabular-nums text-muted">{total.toFixed(1)}</span>
                    <div className="flex w-full flex-col-reverse overflow-hidden rounded-lg" style={{ height: `${h}%` }}>
                      <div style={{ height: `${(d.wet / total) * 100}%`, background: WEEK_COLORS.wet }} />
                      <div style={{ height: `${(d.dry / total) * 100}%`, background: WEEK_COLORS.dry }} />
                      <div style={{ height: `${(d.plastic / total) * 100}%`, background: WEEK_COLORS.plastic }} />
                    </div>
                    <span className="text-[0.68rem] font-semibold text-muted">{d.day}</span>
                  </div>
                )
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: WEEK_COLORS.wet }} /> Wet</span>
              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: WEEK_COLORS.dry }} /> Dry</span>
              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: WEEK_COLORS.plastic }} /> Plastic</span>
              <span className="ml-auto">tonnes / day</span>
            </div>
          </section>
        </div>
      </div>

      {/* ------------------------------ WardMap ------------------------------ */}
      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-base font-bold">WardMap, Ward 41, V.V. Puram</h2>
            <p className="mt-0.5 text-sm text-muted">Tap a marker to see live bin levels or drop point details. Bin colours follow the monitor above.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={showBins} onChange={(e) => setShowBins(e.target.checked)} />
              Smart bins
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={showDrops} onChange={(e) => setShowDrops(e.target.checked)} />
              Drop points
            </label>
          </div>
        </div>

        <div className="grid gap-0 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="bg-[var(--surface-2)] p-4 sm:p-5">
            <svg viewBox="0 0 600 380" className="wh-map h-auto w-full select-none" role="group" aria-label="Schematic map of Ward 41 with sample smart bins and drop points">
              <rect className="mbg" width="600" height="380" rx="22" />
              <rect className="mbg2" x="20" y="20" width="560" height="340" rx="18" opacity=".55" />
              {['M0,110 L600,150', 'M0,250 L600,230', 'M150,0 L200,380', 'M420,0 L380,380', 'M60,330 L560,60'].map((d) => (
                <path key={d} className="rd0" d={d} />
              ))}
              {['M0,110 L600,150', 'M0,250 L600,230', 'M150,0 L200,380', 'M420,0 L380,380', 'M60,330 L560,60'].map((d) => (
                <path key={`${d}-in`} className="rd1" d={d} />
              ))}
              <polygon className="wp" points="120,40 480,30 535,230 445,335 140,345 85,200" />
              <rect className="park" x="245" y="215" width="95" height="50" rx="10" />
              <text x="292" y="244" textAnchor="middle" className="mt2">Ward Park</text>
              <text x="300" y="368" textAnchor="middle" className="wl">Ward 41, V.V. Puram</text>

              {showDrops &&
                DROP_POS.map(([x, y], i) => {
                  const selected = sel?.kind === 'd' && sel.i === i
                  return (
                    <rect
                      key={`d${i}`}
                      className={`marker${selected ? ' sel' : ''}`}
                      x={x - 9}
                      y={y - 9}
                      width="18"
                      height="18"
                      rx="4"
                      transform={`rotate(45 ${x} ${y})`}
                      fill="var(--map-drop)"
                      stroke="var(--marker-ring)"
                      strokeWidth="2.5"
                      tabIndex={0}
                      role="button"
                      aria-label={`Drop point: ${DROP_POINTS[i].n}`}
                      onClick={() => pickMarker('d', i)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          pickMarker('d', i)
                        }
                      }}
                    />
                  )
                })}

              {showBins &&
                BIN_POS.map(([x, y], i) => {
                  const b = sim.bins[i]
                  const selected = sel?.kind === 'b' && sel.i === i
                  return (
                    <circle
                      key={`b${i}`}
                      className={`marker${selected ? ' sel' : ''}${b.f >= 95 ? ' pulse' : ''}`}
                      cx={x}
                      cy={y}
                      r="11"
                      fill={binColor(b.f)}
                      stroke="var(--marker-ring)"
                      strokeWidth="2.5"
                      tabIndex={0}
                      role="button"
                      aria-label={`Bin: ${b.n}, ${Math.round(b.f)}% full, ${binStatus(b.f).label}`}
                      onClick={() => pickMarker('b', i)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          pickMarker('b', i)
                        }
                      }}
                    />
                  )
                })}
            </svg>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
              {[
                ['Normal', 'var(--bin-ok)'],
                ['Filling', 'var(--bin-filling)'],
                ['Almost full', 'var(--bin-full)'],
                ['Overflow risk', 'var(--bin-overflow)'],
              ].map(([label, color]) => (
                <span key={label} className="inline-flex items-center gap-1.5">
                  <i className="h-3 w-3 rounded-full border-2 border-[var(--surface)]" style={{ background: color }} />
                  {label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <i className="h-3 w-3 rotate-45 rounded-[2px] border-2 border-[var(--surface)] bg-[var(--map-drop)]" /> Drop point
              </span>
            </div>
          </div>

          <div className="border-t border-line p-5 lg:border-l lg:border-t-0">
            {!sel && (
              <>
                <h3 className="text-base font-bold">Ward 41 overview</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">Select a marker on the map to see details.</p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[var(--surface-2)] p-3">
                    <div className="text-2xl font-extrabold tabular-nums">{sim.bins.length}</div>
                    <div className="text-xs text-muted">smart bins (sample)</div>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-2)] p-3">
                    <div className="text-2xl font-extrabold tabular-nums">{DROP_POINTS.length}</div>
                    <div className="text-xs text-muted">drop points</div>
                  </div>
                </div>
                <p className="mt-4 text-xs leading-relaxed text-muted">
                  This is a schematic, not to scale. For a real location, drop a geotagged report from the report page.
                </p>
                <Link href="/report" className="btn btn-primary btn-sm mt-4"><Camera size={14} /> Report an issue</Link>
              </>
            )}

            {selBin && (
              <>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold">{selBin.n}</h3>
                  <span className={`chip ${STATUS_TINT[binStatus(selBin.f).key]}`}>{binStatus(selBin.f).label}</span>
                </div>
                <p className="mt-1 text-sm text-muted">{selBin.t} waste, bin #{sel && sel.i + 1}</p>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--surface-3)]">
                  <div className="h-full rounded-full transition-[width] duration-700 ease-linear" style={{ width: `${Math.round(selBin.f)}%`, background: binColor(selBin.f) }} />
                </div>
                <p className="mt-2 text-sm"><strong className="tabular-nums">{Math.round(selBin.f)}% full</strong></p>
                <Link href="/report" className="btn btn-primary btn-sm mt-4"><Camera size={14} /> Report an issue here</Link>
              </>
            )}

            {selDrop && <DropInfo d={selDrop} open={selDropOpen} />}
          </div>
        </div>
      </section>

      <p className="mt-4 text-xs leading-relaxed text-muted">
        The smart bins, truck positions and weekly tonnage on this page are simulated sample data from the original WardHub demo.
        To file a real complaint, use the <Link href="/report" className="font-semibold text-ink-2 underline decoration-[var(--line-strong)] underline-offset-2">report page</Link>.
      </p>
    </div>
  )
}

function Kpi({ icon, value, label, tone = 'default' }: { icon: React.ReactNode; value: string; label: string; tone?: 'default' | 'warn' | 'live' }) {
  const tint =
    tone === 'warn'
      ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
      : tone === 'live'
        ? 'bg-[var(--info-soft)] text-[var(--info)]'
        : 'bg-[var(--brand-soft)] text-[var(--brand-strong)]'
  return (
    <div className="card flex items-center gap-3 p-4">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tint}`}>{icon}</span>
      <div className="min-w-0">
        <div className="text-[1.45rem] font-extrabold leading-none tabular-nums">{value}</div>
        <div className="mt-1 text-xs font-medium leading-tight text-muted">{label}</div>
      </div>
    </div>
  )
}

export function DropInfo({ d, open }: { d: DropPoint; open: boolean | null }) {
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-bold">{d.n}</h3>
        <span className={`chip ${open === false ? 'chip-danger' : open ? 'chip-ok' : ''}`}>{open == null ? '…' : open ? 'Open now' : 'Closed now'}</span>
      </div>
      <p className="mt-1 text-sm text-muted">{d.a}, V.V. Puram</p>
      <p className="mt-0.5 text-xs text-muted">Hours: {dropHours(d)}</p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {d.k.map((k) => (
          <span key={k} className="chip">{k}</span>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a
          className="btn btn-outline btn-sm"
          href={`https://www.google.com/maps/search/${encodeURIComponent(`${d.n} V.V. Puram Bengaluru`)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={14} /> Get directions
        </a>
        <Link href="/learn" className="btn btn-ghost btn-sm">
          All drop points <ArrowRight size={14} />
        </Link>
      </div>
    </>
  )
}
