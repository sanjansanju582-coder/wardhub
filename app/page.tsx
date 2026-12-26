import Link from 'next/link'
import {
  ArrowRight,
  BookOpen,
  Building2,
  Camera,
  CheckCircle2,
  GraduationCap,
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
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { getBotState, getStats, listReports } from '@/lib/db'
import { OFFICIAL, WARD, CATEGORIES } from '@/lib/types'
import { toPublicReport } from '@/lib/format'
import ReportCard from '@/components/ReportCard'
import AutoRefresh from '@/components/AutoRefresh'
import CategoryIcon from '@/components/CategoryIcon'

export const dynamic = 'force-dynamic'

async function botOnline(): Promise<boolean> {
  const [status, hb] = await Promise.all([getBotState('status'), getBotState('heartbeat')])
  const age = hb ? Date.now() - new Date(hb).getTime() : Infinity
  return (status || 'unlinked') === 'connected' && age < 15000
}

const CHANNELS = [
  {
    icon: MessageCircle,
    tint: 'bg-[var(--wa-soft)] text-[var(--wa)]',
    title: 'WhatsApp chatbot',
    meta: OFFICIAL.waNumberDisplay,
    body: 'Say Hi, send a photo, share a location pin and your phone number. Replies with a complaint number.',
  },
  {
    icon: Phone,
    tint: 'bg-[var(--info-soft)] text-[var(--info)]',
    title: 'Helpline 1533',
    meta: '24×7, toll-free',
    body: 'A person can register the same complaint when the chatbot is unavailable.',
  },
  {
    icon: Smartphone,
    tint: 'bg-[var(--violet-soft)] text-[var(--violet)]',
    title: 'Namma Bengaluru / Sahaaya 2.0',
    meta: 'App and web portal',
    body: 'BBMP grievance portal with OTP login and ticket tracking.',
  },
  {
    icon: Building2,
    tint: 'bg-[var(--accent-soft)] text-[var(--warn)]',
    title: 'BSWML CLEARIT portal',
    meta: 'Public citizen form',
    body: 'Drop a pin, attach a photo (2 MB max) and get a PSA request number. Optional in WardHub.',
  },
]

const EXPLORE = [
  { href: '/monitor', icon: Radar, title: 'Waste monitor and WardMap', body: 'Sample bin fill levels, collection trucks, weekly tonnage and a ward map.' },
  { href: '/learn', icon: GraduationCap, title: 'Drop points and sorting quiz', body: 'Sample drop points with opening hours, a six-question bin quiz and an escalation guide.' },
  { href: '/registry', icon: BookOpen, title: 'Ward registry', body: 'Keep officer and ward contact numbers in this browser.' },
  { href: '/tracker', icon: MapIcon, title: 'Public tracker', body: 'Every public Ward 41 report with photo, status and complaint number.' },
]

export default async function HomePage() {
  const [stats, recentReports, online] = await Promise.all([getStats(), listReports({ publicOnly: true, limit: 3 }), botOnline()])
  const recent = recentReports.map(toPublicReport)

  return (
    <>
      <AutoRefresh intervalMs={20000} />

      <section className="wrap-x pb-10 pt-10 md:pb-14 md:pt-14">
        <div className="grid items-start gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip">
                <MapPin size={13} /> Ward {WARD.number}, {WARD.name}, Bengaluru
              </span>
              <span className={`chip ${online ? 'chip-ok' : 'chip-accent'}`}>
                {online ? <Wifi size={13} /> : <WifiOff size={13} />}
                {online ? 'WhatsApp bot online' : 'WhatsApp bot offline. Manual share available.'}
              </span>
            </div>

            <h1 className="mt-5 text-[2.2rem] font-extrabold leading-[1.1] sm:text-[2.75rem]">
              Report garbage in Ward {WARD.number}.
            </h1>

            <p className="mt-4 max-w-xl text-[1.02rem] leading-relaxed text-muted">
              Take a photo in the app. WardHub adds your GPS location, address and time to the image, sends it to the official{' '}
              <strong className="font-semibold text-ink">BBMP / BSWML WhatsApp chatbot</strong>, and records the complaint number
              on this site.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href="/report" className="btn btn-primary btn-lg">
                <Camera size={19} />
                Report an issue
              </Link>
              <Link href="/tracker" className="btn btn-outline btn-lg">
                Track complaints
                <ArrowRight size={17} />
              </Link>
            </div>

            <dl className="mt-8 grid max-w-lg grid-cols-3 gap-3">
              {[
                { label: 'Reports filed', value: stats.total, icon: Camera },
                { label: 'Sent to BBMP', value: stats.submitted, icon: Send },
                { label: 'Resolved', value: stats.resolved, icon: CheckCircle2 },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-line bg-[var(--surface)] px-4 py-3">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
                    <s.icon size={13} /> {s.label}
                  </dt>
                  <dd className="mt-1 text-2xl font-bold tabular-nums">{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Illustrative example of how the chatbot conversation goes */}
          <figure className="card mx-auto w-full max-w-[27rem] overflow-hidden lg:mx-0">
            <figcaption className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <div className="text-sm font-semibold">Example conversation</div>
                <div className="text-xs text-muted">BBMP waste chatbot, {OFFICIAL.waNumberDisplay}</div>
              </div>
              <span className="chip">Illustration</span>
            </figcaption>

            <div className="space-y-2.5 bg-[var(--surface-2)] px-4 py-4">
              <Bubble side="out">Hi</Bubble>
              <Bubble side="in">Welcome to BSWML! Please upload a photo of the garbage.</Bubble>

              <div className="flex justify-end">
                <div className="w-[80%] overflow-hidden rounded-xl rounded-br-sm border border-line bg-[var(--surface)]">
                  <div className="flex h-24 items-center justify-between bg-[var(--brand-strong)] px-3 text-[var(--on-brand)]">
                    <Recycle size={40} className="opacity-40" />
                    <div className="text-right font-mono text-[0.62rem] leading-relaxed">
                      <div>WardHub, Ward 41</div>
                      <div>12.94330, 77.57380</div>
                      <div>25-12-2026 16:05 IST</div>
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 text-[0.68rem] leading-snug text-muted">
                    WardHub complaint, Ward 41 (V.V. Puram)
                    <br />
                    Category: Garbage blackspot
                  </div>
                </div>
              </div>

              <Bubble side="in">Please share the location.</Bubble>
              <div className="flex justify-end">
                <div className="flex w-[68%] items-center gap-2 rounded-xl rounded-br-sm border border-line bg-[var(--surface)] px-3 py-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--info-soft)] text-[var(--info)]">
                    <Navigation size={15} />
                  </span>
                  <div className="leading-tight">
                    <div className="text-xs font-semibold">Live location pin</div>
                    <div className="text-[0.66rem] text-muted">Ward 41, Bengaluru</div>
                  </div>
                </div>
              </div>

              <Bubble side="in">Please share your mobile number.</Bubble>
              <Bubble side="out">+91 98••• •••10</Bubble>
              <Bubble side="in">
                Your complaint has been registered.
                <br />
                Complaint No: <strong className="font-mono">PSA-2026-00236</strong>
              </Bubble>
            </div>

            <div className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted">
              Example only. The bot follows the chatbot&apos;s prompts and hands over to you if the reply is unexpected.
            </div>
          </figure>
        </div>
      </section>

      {/* How it works */}
      <section className="wrap-x py-8 md:py-10">
        <h2 className="section-title">How it works</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {[
            {
              icon: Camera,
              title: 'Take and geotag a photo',
              body: 'Use the camera or upload a photo. WardHub reads GPS from the file or your live location, looks up the address, and writes the coordinates, address and time into the image.',
            },
            {
              icon: Send,
              title: 'Send to the BBMP WhatsApp bot',
              body: 'A linked WhatsApp bot says Hi to the official BSWML number, follows its prompts for the photo, location pin and phone number, and saves the complaint number from the reply.',
            },
            {
              icon: Users,
              title: 'Track it publicly',
              body: 'Follow the complaint on its tracker page, add “I see this too” to back a neighbour’s report, and escalate to 1533 or another official channel if it stalls.',
            },
          ].map((c) => (
            <div key={c.title} className="card p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                <c.icon size={20} />
              </span>
              <h3 className="mt-3 text-base font-bold">{c.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent reports */}
      <section className="wrap-x py-8 md:py-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <h2 className="section-title">Recent reports</h2>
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
          <div className="card flex flex-col items-center px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
              <Camera size={24} />
            </span>
            <h3 className="mt-3 text-base font-bold">No reports yet</h3>
            <p className="mt-1 max-w-md text-sm text-muted">
              If you see an overflowing bin, a dumping spot or debris on your street, file the first report for Ward {WARD.number}.
            </p>
            <Link href="/report" className="btn btn-primary mt-4">
              <Camera size={17} /> Report an issue
            </Link>
          </div>
        )}
      </section>

      {/* Official channels + ward profile */}
      <section className="wrap-x py-8 md:py-10">
        <h2 className="section-title">Official complaint channels</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          These BBMP and BSWML channels were checked in December 2026. WardHub automates the WhatsApp one and links to the rest
          as fallbacks.
        </p>
        <div className="mt-5 grid gap-6 lg:grid-cols-[1.35fr_0.9fr]">
          <div className="card p-5 md:p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {CHANNELS.map((c) => {
                const href =
                  c.title === 'WhatsApp chatbot'
                    ? `https://wa.me/${OFFICIAL.waNumberDisplay.replace(/\D/g, '')}?text=${encodeURIComponent('Hi')}`
                    : c.title === 'Helpline 1533'
                      ? `tel:${OFFICIAL.helpline}`
                      : c.title.startsWith('Namma Bengaluru')
                        ? OFFICIAL.sahaayaUrl
                        : OFFICIAL.clearitUrl
                const external = href.startsWith('http')
                return (
                  <a
                    key={c.title}
                    href={href}
                    {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="flex items-start gap-3 rounded-xl border border-line bg-[var(--surface)] p-4 no-underline transition-colors hover:border-[var(--brand)]"
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${c.tint}`}>
                      <c.icon size={18} />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">{c.title}</span>
                      <span className="block font-mono text-xs text-muted">{c.meta}</span>
                      <span className="mt-1 block text-xs leading-snug text-muted">{c.body}</span>
                    </span>
                  </a>
                )
              })}
            </div>
            <p className="mt-4 text-xs text-muted">
              Escalation:{' '}
              <a className="font-medium text-ink-2 underline decoration-[var(--line-strong)] underline-offset-2" href={OFFICIAL.ipgrsUrl} target="_blank" rel="noopener noreferrer">
                Janaspandana iPGRS
              </a>{' '}
              or{' '}
              <a className="font-medium text-ink-2 underline decoration-[var(--line-strong)] underline-offset-2" href={OFFICIAL.bbmpUrl} target="_blank" rel="noopener noreferrer">
                bbmp.gov.in
              </a>
            </p>
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-line p-5 md:px-6">
              <h3 className="text-lg font-bold">Ward {WARD.number}, {WARD.name}</h3>
              <p className="mt-1 text-sm text-muted">Ward details used by the app</p>
            </div>
            <dl className="divide-y divide-[var(--line)] px-5 text-sm md:px-6">
              {[
                ['Local body', WARD.corporation],
                ['Zone', `${WARD.zone} zone`],
                ['Assembly constituency', WARD.constituency],
                ['PIN code', WARD.pincode],
                ['City', `${WARD.city}, Karnataka`],
              ].map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="p-5 pt-2 md:px-6">
              <div className="mb-2 text-xs font-medium text-muted">Issue categories</div>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => (
                  <span key={c.id} className="chip">
                    <CategoryIcon id={c.id} size={13} /> {c.label.split(' /')[0]}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Explore */}
      <section className="wrap-x py-8 md:py-10">
        <h2 className="section-title">More in WardHub</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Features from the original WardHub demo. Pages that use sample data say so on the page.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {EXPLORE.map((c) => (
            <Link key={c.href} href={c.href} className="card card-hover group flex flex-col p-5 no-underline !text-[var(--ink)]">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--brand-strong)]">
                <c.icon size={20} />
              </span>
              <h3 className="mt-3 text-base font-bold">{c.title}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{c.body}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-strong)]">
                Open <ArrowRight size={15} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Disclaimer */}
      <section className="wrap-x pb-4">
        <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-[var(--surface-2)] p-5 text-sm text-muted sm:flex-row sm:items-center">
          <ShieldCheck size={20} className="shrink-0 text-[var(--brand-strong)]" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-ink">Independent citizen project.</strong> WardHub is not affiliated with BBMP,
            BSWML or the Government of Karnataka. It uses the publicly advertised WhatsApp chatbot and portal. The automated bot
            runs on the operator&apos;s own linked WhatsApp number with rate limits. Keep the complaint number from the official
            reply.
          </p>
        </div>
      </section>
    </>
  )
}

function Bubble({ side, children }: { side: 'in' | 'out'; children: React.ReactNode }) {
  return <div className={`bubble ${side === 'in' ? 'bubble-in' : 'bubble-out'}`}>{children}</div>
}
