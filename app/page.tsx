import Link from 'next/link'
import {
  ArrowRight,
  BookOpen,
  Building2,
  Camera,
  CheckCircle2,
  GraduationCap,
  Landmark,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Radar,
  Recycle,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { getBotState, getStats, listReports } from '@/lib/db'
import { OFFICIAL, WARD, CATEGORIES } from '@/lib/types'
import { categoryLabel, toPublicReport } from '@/lib/format'
import ReportCard from '@/components/ReportCard'
import AutoRefresh from '@/components/AutoRefresh'
import { LogoMark } from '@/components/Logo'

export const dynamic = 'force-dynamic'

function botOnline(): boolean {
  const status = getBotState('status') || 'unlinked'
  const hb = getBotState('heartbeat')
  const age = hb ? Date.now() - new Date(hb).getTime() : Infinity
  return status === 'connected' && age < 15000
}

export default function HomePage() {
  const stats = getStats()
  const recent = listReports({ publicOnly: true, limit: 3 }).map(toPublicReport)
  const online = botOnline()

  return (
    <>
      <AutoRefresh intervalMs={20000} />

      {/* ------------------------------ Hero ------------------------------ */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 grid-lines opacity-60" aria-hidden="true" />
        <div className="wrap-x relative grid items-center gap-12 pb-14 pt-10 md:pb-20 md:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip chip-brand !py-1 !pl-2 !pr-3">
                <MapPin size={13} /> Ward {WARD.number} · {WARD.name} · Bengaluru
              </span>
              <span className={`chip ${online ? 'chip-ok' : 'chip-accent'} !py-1`}>
                {online ? <Wifi size={13} /> : <WifiOff size={13} />}
                {online ? 'WhatsApp bot online' : 'WhatsApp bot not linked — manual share available'}
              </span>
            </div>

            <h1 className="mt-6 text-[2.35rem] font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.5rem]">
              Garbage reported in seconds.
              <span className="block text-[var(--brand-strong)]">Fixed in the open.</span>
            </h1>

            <p className="mt-5 max-w-xl text-[1.02rem] leading-relaxed text-muted sm:text-lg">
              Snap a photo in Ward {WARD.number} — WardHub stamps it with your GPS location, time and address, then sends it
              to the official <strong className="font-semibold text-ink">BBMP / BSWML WhatsApp chatbot</strong> and tracks the
              complaint here for everyone to see.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/report" className="btn btn-primary btn-lg">
                <Camera size={19} />
                Report an issue
              </Link>
              <Link href="/tracker" className="btn btn-outline btn-lg">
                Track complaints
                <ArrowRight size={17} />
              </Link>
            </div>

            <dl className="mt-9 grid max-w-lg grid-cols-3 gap-3">
              {[
                { label: 'Reports filed', value: stats.total, icon: Camera },
                { label: 'Sent to BBMP', value: stats.submitted, icon: Send },
                { label: 'Resolved', value: stats.resolved, icon: CheckCircle2 },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-line bg-[color-mix(in_srgb,var(--surface)_78%,transparent)] px-4 py-3 backdrop-blur">
                  <dt className="flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-wide text-muted">
                    <s.icon size={12} /> {s.label}
                  </dt>
                  <dd className="mt-1 text-2xl font-extrabold tabular-nums">{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Illustrative complaint journey card */}
          <div className="relative mx-auto w-full max-w-[27rem] lg:mx-0">
            <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--brand)_24%,transparent),transparent)] blur-2xl" aria-hidden="true" />
            <div className="card overflow-hidden !rounded-[1.6rem] !shadow-[var(--shadow-lg)]">
              <div className="flex items-center justify-between border-b border-line bg-[var(--surface)] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <LogoMark size={30} />
                  <div className="leading-tight">
                    <div className="text-sm font-bold">BBMP Waste Bot</div>
                    <div className="text-[0.7rem] text-muted">WhatsApp · {OFFICIAL.waNumberDisplay}</div>
                  </div>
                </div>
                <span className="chip chip-ok"><span className="live-dot" /> online</span>
              </div>

              <div className="space-y-2.5 bg-[var(--surface-2)] px-4 py-4">
                <Bubble side="out">Hi</Bubble>
                <Bubble side="in">Welcome to BSWML! Please upload a photo of the garbage.</Bubble>

                <div className="flex justify-end">
                  <div className="w-[82%] overflow-hidden rounded-2xl rounded-br-md border border-line bg-[var(--surface)] shadow-[var(--shadow-sm)]">
                    <div className="relative h-36 overflow-hidden bg-[linear-gradient(155deg,#1c3a2b_0%,#2f5b42_42%,#6b5a3f_78%,#3b3127_100%)]">
                      <Recycle size={92} className="absolute right-4 top-3 text-white/15" strokeWidth={1.3} />
                      <div className="absolute left-3 top-3 rounded-full bg-black/45 px-2 py-0.5 text-[0.62rem] font-semibold text-white backdrop-blur">
                        📍 Geotagged in-app
                      </div>
                      <div className="absolute inset-x-0 bottom-0 bg-black/55 px-3 py-1.5 text-[0.6rem] leading-snug text-white backdrop-blur-sm">
                        <div className="font-bold">WardHub · Ward 41, V.V. Puram</div>
                        <div className="font-mono opacity-90">12.94330, 77.57380 · 25-12-2026 16:05 IST</div>
                        <div className="truncate opacity-85">Gandhi Bazaar, Bengaluru</div>
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 text-[0.68rem] leading-snug text-muted">
                      WardHub complaint — Ward 41 (V.V. Puram)
                      <br />
                      Category: Overflowing bin / bulk garbage
                    </div>
                  </div>
                </div>

                <Bubble side="in">Thank you. Please share the location.</Bubble>
                <div className="flex justify-end">
                  <div className="flex w-[70%] items-center gap-2 rounded-2xl rounded-br-md border border-line bg-[var(--surface)] px-3 py-2 shadow-[var(--shadow-sm)]">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e8f0ff] text-[#1d4ed8]">
                      <Navigation size={16} />
                    </span>
                    <div className="leading-tight">
                      <div className="text-[0.72rem] font-semibold">Live location pin</div>
                      <div className="text-[0.64rem] text-muted">Ward 41: overflowing bin</div>
                    </div>
                  </div>
                </div>

                <Bubble side="in">Please share your mobile number.</Bubble>
                <Bubble side="out">+91 98765 43210</Bubble>
                <Bubble side="in">
                  Your complaint has been registered.
                  <br />
                  Complaint No: <strong className="font-mono">PSA-2026-00236</strong>
                </Bubble>
              </div>

              <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-[0.72rem] text-muted">
                <Sparkles size={14} className="shrink-0 text-[var(--brand-strong)]" />
                Illustrative flow. WardHub follows the bot&apos;s prompts automatically — and hands over to you if the bot says something unexpected.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ How it works ------------------------------ */}
      <section className="wrap-x pb-6 pt-4 md:pb-10">
        <div className="mb-7 max-w-2xl">
          <span className="kicker"><Sparkles size={14} /> How it works</span>
          <h2 className="section-title mt-2">From footpath to complaint number in three steps</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              icon: Camera,
              step: '01',
              title: 'Snap & geotag',
              body: 'Take a photo in the app or upload one. WardHub reads GPS from EXIF or your live location, looks up the address and burns a location + time watermark into the image.',
              tag: 'Works on your phone',
            },
            {
              icon: Send,
              step: '02',
              title: 'Auto-sent to BBMP WhatsApp',
              body: 'A linked WhatsApp bot says “Hi” to the official BSWML chatbot, follows its prompts — photo, location pin, phone number — and captures the complaint number from the reply.',
              tag: `Official chatbot ${OFFICIAL.waNumberDisplay}`,
            },
            {
              icon: Users,
              step: '03',
              title: 'Track it in the open',
              body: 'Follow your complaint live, add neighbours’ “I see this too” confirmations, and escalate with one tap to 1533 or the CLEARIT portal if it stalls.',
              tag: 'Public Ward 41 tracker',
            },
          ].map((c) => (
            <div key={c.step} className="card relative flex flex-col p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                  <c.icon size={21} />
                </span>
                <span className="font-mono text-xs font-bold text-muted">{c.step}</span>
              </div>
              <h3 className="mt-4 text-lg font-bold">{c.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{c.body}</p>
              <span className="chip mt-4 self-start">{c.tag}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------ Recent reports ------------------------------ */}
      <section className="wrap-x py-10 md:py-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="kicker"><MapPin size={14} /> Live in Ward 41</span>
            <h2 className="section-title mt-2">Recent reports</h2>
          </div>
          <Link href="/tracker" className="btn btn-outline btn-sm">
            Open the tracker <ArrowRight size={15} />
          </Link>
        </div>
        {recent.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((r) => (
              <ReportCard key={r.id} r={r} />
            ))}
          </div>
        ) : (
          <div className="card flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
              <Camera size={26} />
            </span>
            <h3 className="mt-4 text-lg font-bold">No reports yet — spotted something?</h3>
            <p className="mt-1.5 max-w-md text-sm text-muted">
              An overflowing bin, a blackspot on your street, debris dumped on a vacant site: be the first to report it for Ward {WARD.number}.
            </p>
            <Link href="/report" className="btn btn-primary mt-5">
              <Camera size={17} /> File the first report
            </Link>
          </div>
        )}
      </section>

      {/* ------------------------------ Official channels ------------------------------ */}
      <section className="wrap-x py-10 md:py-14">
        <div className="grid gap-6 lg:grid-cols-[1.35fr_0.9fr]">
          <div className="card p-6 md:p-8">
            <span className="kicker"><Landmark size={14} /> Official channels</span>
            <h2 className="section-title mt-2">How Bengaluru actually takes a complaint</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              These are the BBMP / Bengaluru Solid Waste Management Ltd (BSWML) channels verified in December 2026. WardHub automates the
              WhatsApp one; the rest are one tap away as fallbacks.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <a href={`https://wa.me/${OFFICIAL.waNumberDisplay.replace(/\D/g, '')}?text=${encodeURIComponent('Hi')}`} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-3 rounded-2xl border border-line bg-[var(--surface)] p-4 no-underline transition-colors hover:border-[var(--brand)]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f8ee] text-[#128c4b]"><MessageCircle size={19} /></span>
                <span>
                  <span className="block text-sm font-bold text-ink">WhatsApp chatbot</span>
                  <span className="block font-mono text-xs text-muted">{OFFICIAL.waNumberDisplay}</span>
                  <span className="mt-1 block text-xs leading-snug text-muted">Say Hi → send a photo → location → phone number. Launched June 2025.</span>
                </span>
              </a>
              <a href={`tel:${OFFICIAL.helpline}`} className="group flex items-start gap-3 rounded-2xl border border-line bg-[var(--surface)] p-4 no-underline transition-colors hover:border-[var(--brand)]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--info-soft)] text-[var(--info)]"><Phone size={19} /></span>
                <span>
                  <span className="block text-sm font-bold text-ink">Helpline 1533</span>
                  <span className="block text-xs text-muted">24×7 toll-free</span>
                  <span className="mt-1 block text-xs leading-snug text-muted">When the bot is down, a human can register the same complaint.</span>
                </span>
              </a>
              <a href={OFFICIAL.sahaayaUrl} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-3 rounded-2xl border border-line bg-[var(--surface)] p-4 no-underline transition-colors hover:border-[var(--brand)]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--violet-soft)] text-[var(--violet)]"><Smartphone size={19} /></span>
                <span>
                  <span className="block text-sm font-bold text-ink">Namma Bengaluru · Sahaaya 2.0</span>
                  <span className="mt-1 block text-xs leading-snug text-muted">The civic app &amp; portal for BBMP grievances, with OTP login and ticket tracking.</span>
                </span>
              </a>
              <a href={OFFICIAL.clearitUrl} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-3 rounded-2xl border border-line bg-[var(--surface)] p-4 no-underline transition-colors hover:border-[var(--brand)]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--warn)]"><Building2 size={19} /></span>
                <span>
                  <span className="block text-sm font-bold text-ink">BSWML CLEARIT portal</span>
                  <span className="mt-1 block text-xs leading-snug text-muted">Pin the spot, attach a photo (≤ 2 MB) and get a PSA request number. WardHub can submit here too (optional).</span>
                </span>
              </a>
            </div>
            <p className="mt-4 text-xs text-muted">
              Escalation: <a className="font-semibold text-ink-2 underline decoration-line underline-offset-2" href={OFFICIAL.ipgrsUrl} target="_blank" rel="noopener noreferrer">Janaspandana iPGRS</a> (state grievance portal) ·{' '}
              <a className="font-semibold text-ink-2 underline decoration-line underline-offset-2" href={OFFICIAL.bbmpUrl} target="_blank" rel="noopener noreferrer">bbmp.gov.in</a>
            </p>
          </div>

          <div className="card overflow-hidden p-0">
            <div className="border-b border-line bg-[linear-gradient(135deg,var(--brand-soft),transparent)] p-6">
              <span className="kicker"><MapPin size={14} /> Ward profile</span>
              <h3 className="mt-2 text-2xl font-extrabold">Ward {WARD.number} — {WARD.name}</h3>
              <p className="mt-1 text-sm text-muted">Your ward at a glance</p>
            </div>
            <dl className="divide-y divide-[var(--line)] px-6 text-sm">
              {[
                ['Local body', WARD.corporation],
                ['Zone', `${WARD.zone} zone`],
                ['Assembly constituency', WARD.constituency],
                ['PIN code', WARD.pincode],
                ['City', `${WARD.city}, Karnataka`],
              ].map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-4 py-3">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="p-6 pt-4">
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => (
                  <span key={c.id} className="chip">{c.emoji} {c.label.split(' /')[0]}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ Explore ------------------------------ */}
      <section className="wrap-x py-10 md:py-14">
        <div className="mb-6 max-w-2xl">
          <span className="kicker"><Radar size={14} /> Explore WardHub</span>
          <h2 className="section-title mt-2">More than a complaint box</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            The best of the original WardHub demo, kept alive and clearly labelled where it uses sample data.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: '/monitor', icon: Radar, title: 'Waste Monitor & WardMap', body: 'Simulated bin fill levels, collection trucks, weekly tonnage and an interactive ward map.', tint: 'bg-[var(--brand-soft)] text-[var(--brand-strong)]' },
            { href: '/learn', icon: GraduationCap, title: 'Drop points & sorting quiz', body: 'Six drop points with opening hours, plus a quick “which bin does it go in?” quiz.', tint: 'bg-[var(--violet-soft)] text-[var(--violet)]' },
            { href: '/registry', icon: BookOpen, title: 'Ward registry', body: 'Keep the officer / ward contact numbers you rely on, saved in this browser.', tint: 'bg-[var(--accent-soft)] text-[var(--warn)]' },
            { href: '/tracker', icon: MapIcon, title: 'Public tracker', body: 'Every Ward 41 report with photos, status, complaint numbers and community confirmations.', tint: 'bg-[var(--info-soft)] text-[var(--info)]' },
          ].map((c) => (
            <Link key={c.href} href={c.href} className="card card-hover group flex flex-col p-5 no-underline !text-[var(--ink)]">
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${c.tint}`}><c.icon size={21} /></span>
              <h3 className="mt-4 text-base font-bold">{c.title}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{c.body}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-strong)]">
                Open <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ------------------------------ Disclaimer ------------------------------ */}
      <section className="wrap-x pb-4">
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-[var(--surface-2)] p-5 text-sm text-muted sm:flex-row sm:items-center">
          <ShieldCheck size={20} className="shrink-0 text-[var(--brand-strong)]" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-ink">Independent citizen tool.</strong> WardHub is not affiliated with BBMP, BSWML or the
            Government of Karnataka. It uses the publicly advertised WhatsApp chatbot and portal; the automated bot runs on the operator&apos;s
            own linked WhatsApp number with rate limits. Always keep your complaint number from the official reply.
          </p>
        </div>
      </section>
    </>
  )
}

function Bubble({ side, children }: { side: 'in' | 'out'; children: React.ReactNode }) {
  return <div className={`bubble ${side === 'in' ? 'bubble-in' : 'bubble-out'}`}>{children}</div>
}
