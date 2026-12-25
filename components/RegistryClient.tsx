'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  BookOpen,
  Camera,
  Check,
  Copy,
  Info,
  Phone,
  Plus,
  Search,
  Trash2,
  UserRound,
} from 'lucide-react'
import { DEFAULT_REGISTRY, SAMPLE_CONTACTS } from '@/lib/sample'
import { OFFICIAL } from '@/lib/types'

interface Entry {
  w: string
  p: string
}

const STORAGE_KEY = 'wh-registry-v2'

function formatPhone(p: string): string {
  const d = p.replace(/\D/g, '')
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : p
}

export default function RegistryClient() {
  const [entries, setEntries] = useState<Entry[]>(DEFAULT_REGISTRY)
  const [loaded, setLoaded] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed)) {
          const clean = parsed.filter(
            (x): x is Entry =>
              !!x && typeof x === 'object' && typeof (x as Entry).w === 'string' && typeof (x as Entry).p === 'string',
          )
          setEntries(clean)
        }
      }
    } catch {
      // Corrupt or unavailable storage — fall back to the default entry.
    }
    setLoaded(true)
  }, [])

  function persist(next: Entry[]) {
    setEntries(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      setMsg({ kind: 'err', text: 'Saved for this visit, but your browser would not let WardHub store it permanently (private mode?).' })
    }
  }

  function add(e: React.FormEvent) {
    e.preventDefault()
    const w = name.trim()
    const p = phone.replace(/\D/g, '')
    if (w.length < 2) {
      setMsg({ kind: 'err', text: 'Enter a ward, office or contact name (at least 2 characters).' })
      return
    }
    if (!/^[6-9]\d{9}$/.test(p)) {
      setMsg({ kind: 'err', text: 'Enter a valid 10-digit Indian mobile number (or add a landline number in the National Helplines list).' })
      return
    }
    const next = entries.filter((x) => x.w.toLowerCase() !== w.toLowerCase())
    next.push({ w, p })
    persist(next)
    setMsg({ kind: 'ok', text: `Saved. “${w}” is now in your registry on this device.` })
    setName('')
    setPhone('')
  }

  function remove(w: string) {
    persist(entries.filter((x) => x.w !== w))
    setMsg(null)
  }

  function restore() {
    persist(DEFAULT_REGISTRY)
    setMsg({ kind: 'ok', text: 'Registry reset to the default Ward 41 entry.' })
  }

  async function copyNumber(w: string, p: string) {
    try {
      await navigator.clipboard.writeText(p)
      setCopied(w)
      setTimeout(() => setCopied((c) => (c === w ? null : c)), 1600)
    } catch {
      setMsg({ kind: 'err', text: 'Could not copy — long-press the number to copy it manually.' })
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return entries
    return entries.filter((x) => x.w.toLowerCase().includes(q) || x.p.includes(q))
  }, [entries, query])

  return (
    <div className="wrap-x pb-10 pt-8 md:pt-12">
      <div className="max-w-2xl">
        <span className="kicker"><BookOpen size={14} /> Ward registry</span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">The numbers you actually need.</h1>
        <p className="mt-3 text-[0.98rem] leading-relaxed text-muted">
          Keep the ward office, marshal and helpline numbers you rely on in one place. Saved in this browser only — nothing is uploaded
          to WardHub&apos;s server.
        </p>
      </div>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* Add contact */}
        <section className="card overflow-hidden">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <h2 className="flex items-center gap-2 text-base font-bold"><Plus size={17} className="text-[var(--brand-strong)]" /> Add a contact</h2>
            <p className="mt-1 text-sm text-muted">Ward office, marshal, corporator or a neighbour who coordinates clean-ups.</p>
          </div>
          <form onSubmit={add} className="space-y-4 p-5 sm:p-6" noValidate>
            <div>
              <label className="label" htmlFor="reg-name">Ward, office or contact name</label>
              <input
                id="reg-name"
                className="input"
                maxLength={60}
                placeholder="e.g. Ward 41 — V.V. Puram marshal"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="reg-phone">Mobile number</label>
              <input
                id="reg-phone"
                className="input"
                type="tel"
                inputMode="numeric"
                maxLength={14}
                placeholder="10-digit mobile number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="hint">Indian mobile numbers only (10 digits, starting 6–9). Stored on this device.</p>
            </div>
            <button type="submit" className="btn btn-primary w-full"><Plus size={16} /> Save contact</button>
            {msg && (
              <p role={msg.kind === 'err' ? 'alert' : 'status'} className={msg.kind === 'err' ? 'err' : 'ok-msg'}>
                {msg.text}
              </p>
            )}
          </form>

          <div className="border-t border-line bg-[var(--surface-2)] px-5 py-4 sm:px-6">
            <h3 className="text-sm font-bold">From the original WardHub demo</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              These marshal contacts shipped with the old ward demo. They are <strong className="font-semibold text-ink-2">not verified</strong> as
              current — confirm with the ward office before relying on them.
            </p>
            <ul className="mt-3 space-y-2">
              {SAMPLE_CONTACTS.map((c) => (
                <li key={c.phone} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-[var(--surface)] px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface-2)] text-muted"><UserRound size={15} /></span>
                    <div className="leading-tight">
                      <div className="text-sm font-semibold">{c.name}</div>
                      <div className="text-xs text-muted">{c.role} · {formatPhone(c.phone)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <a className="btn btn-outline btn-sm" href={`tel:+91${c.phone}`} aria-label={`Call ${c.name}`}><Phone size={13} /> Call</a>
                    {entries.some((e) => e.p === c.phone) ? (
                      <span className="chip chip-ok !py-1"><Check size={12} /> Saved</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          if (!entries.some((e) => e.w.toLowerCase() === `${c.name} — ${c.role}`.toLowerCase())) {
                            persist([...entries, { w: `${c.name} — ${c.role}`, p: c.phone }])
                            setMsg({ kind: 'ok', text: `Added ${c.name} to your registry.` })
                          }
                        }}
                      >
                        <Plus size={13} /> Save
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Saved + official numbers */}
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-base font-bold">Your registry</h2>
                <p className="mt-0.5 text-xs text-muted">{entries.length} {entries.length === 1 ? 'contact' : 'contacts'} · saved on this device</p>
              </div>
              <div className="flex items-center gap-2">
                {entries.length > 0 && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={restore}>Reset</button>
                )}
                <div className="relative">
                  <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    className="input !w-40 !py-1.5 !pl-8 !text-sm"
                    placeholder="Search…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="Search your registry"
                  />
                </div>
              </div>
            </div>

            {!loaded ? (
              <div className="space-y-2 p-5">
                <div className="skeleton h-14 w-full" />
                <div className="skeleton h-14 w-full" />
              </div>
            ) : entries.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-semibold">Your registry is empty.</p>
                <p className="mt-1 text-xs text-muted">Add a contact on the left, or reset to the default Ward 41 entry.</p>
                <button type="button" className="btn btn-outline btn-sm mt-4" onClick={restore}>Restore default</button>
              </div>
            ) : filtered.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted">No saved contacts match “{query}”.</p>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {filtered.map((e) => (
                  <li key={e.w} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold">{e.w}</div>
                      <div className="mt-0.5 font-mono text-xs text-muted">{formatPhone(e.p)}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <a className="btn btn-primary btn-sm" href={`tel:+91${e.p}`} aria-label={`Call ${e.w}`}><Phone size={13} /> Call</a>
                      <a className="btn btn-outline btn-sm" href={`https://wa.me/91${e.p}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${e.w}`}>WhatsApp</a>
                      <button type="button" className="btn btn-ghost btn-sm !px-2" onClick={() => copyNumber(e.w, e.p)} aria-label={`Copy number for ${e.w}`} title="Copy number">
                        {copied === e.w ? <Check size={14} className="text-[var(--ok)]" /> : <Copy size={14} />}
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm !px-2 !text-[var(--danger)]" onClick={() => remove(e.w)} aria-label={`Remove ${e.w}`} title="Remove">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <h2 className="text-base font-bold">Official numbers that always work</h2>
              <p className="mt-0.5 text-xs text-muted">Built into WardHub — no need to save these.</p>
            </div>
            <ul className="divide-y divide-[var(--line)]">
              {[
                { name: 'BBMP helpline', sub: '24×7 toll-free · complaints & follow-up', tel: OFFICIAL.helpline, label: OFFICIAL.helpline },
                { name: 'BSWML WhatsApp chatbot', sub: 'Say Hi → photo → location → phone', tel: OFFICIAL.waNumberDisplay.replace(/\D/g, ''), label: OFFICIAL.waNumberDisplay, wa: '919448197197' },
              ].map((o) => (
                <li key={o.name} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                  <div>
                    <div className="text-sm font-bold">{o.name}</div>
                    <div className="text-xs text-muted">{o.sub}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="chip !font-mono">{o.label}</span>
                    <a className="btn btn-outline btn-sm" href={`tel:${o.tel}`}><Phone size={13} /> Call</a>
                    {o.wa && <a className="btn btn-outline btn-sm" href={`https://wa.me/${o.wa}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex items-start gap-2.5 bg-[var(--surface-2)] px-5 py-4 text-xs leading-relaxed text-muted sm:px-6">
              <Info size={15} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" />
              <span>
                This registry is a personal address book, not an official directory. To send a real complaint to BBMP, use the{' '}
                <Link href="/report" className="font-semibold text-ink-2 underline decoration-[var(--line-strong)] underline-offset-2">report page</Link> —
                it goes straight to the official WhatsApp chatbot.
              </span>
            </div>
          </section>

          <Link href="/report" className="btn btn-primary"><Camera size={17} /> Report an issue in Ward 41</Link>
        </div>
      </div>
    </div>
  )
}
