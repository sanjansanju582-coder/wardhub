import Link from 'next/link'
import { Phone, ShieldCheck } from 'lucide-react'
import { LogoMark } from './Logo'
import { OFFICIAL, WARD } from '@/lib/types'

const FOOTER_LINKS = [
  { href: '/report', label: 'Report an issue' },
  { href: '/tracker', label: 'Public tracker' },
  { href: '/monitor', label: 'Waste monitor and map' },
  { href: '/learn', label: 'Drop points and quiz' },
  { href: '/registry', label: 'Ward registry' },
]

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-[var(--surface-2)] md:mt-24">
      <div className="wrap-x grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoMark size={32} />
            <span className="text-lg font-bold tracking-tight">WardHub</span>
          </div>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
            A citizen-built tool for Ward {WARD.number}, {WARD.name}. Take a geotagged photo of garbage, send it to the official
            BBMP / BSWML WhatsApp chatbot, and track it in the open.
          </p>
          <a href={`tel:${OFFICIAL.helpline}`} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-ink no-underline">
            <Phone size={15} className="text-[var(--brand-strong)]" />
            BBMP helpline <span className="font-mono">{OFFICIAL.helpline}</span>
          </a>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink">Pages</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {FOOTER_LINKS.map((l) => (
              <li key={l.href}>
                <Link className="text-ink-2 no-underline hover:text-[var(--brand-strong)]" href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink">Official channels</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><a className="text-ink-2 no-underline hover:text-[var(--brand-strong)]" href="https://wa.me/919448197197" target="_blank" rel="noopener noreferrer">WhatsApp chatbot {OFFICIAL.waNumberDisplay}</a></li>
            <li><a className="text-ink-2 no-underline hover:text-[var(--brand-strong)]" href={`tel:${OFFICIAL.helpline}`}>Helpline {OFFICIAL.helpline}</a></li>
            <li><a className="text-ink-2 no-underline hover:text-[var(--brand-strong)]" href={OFFICIAL.sahaayaUrl} target="_blank" rel="noopener noreferrer">Namma Bengaluru / Sahaaya 2.0</a></li>
            <li><a className="text-ink-2 no-underline hover:text-[var(--brand-strong)]" href={OFFICIAL.clearitUrl} target="_blank" rel="noopener noreferrer">BSWML CLEARIT portal</a></li>
            <li><a className="text-ink-2 no-underline hover:text-[var(--brand-strong)]" href={OFFICIAL.ipgrsUrl} target="_blank" rel="noopener noreferrer">Janaspandana iPGRS</a></li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink">For the operator</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="text-ink-2 no-underline hover:text-[var(--brand-strong)]" href="/admin">Bot and ward console</Link></li>
          </ul>
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-[var(--surface)] p-3 text-xs leading-relaxed text-muted">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" />
            <span>Independent citizen project. Not affiliated with BBMP, BSWML or the Government of Karnataka.</span>
          </div>
        </div>
      </div>
      <div className="wrap-x flex flex-col gap-1 border-t border-line py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} WardHub. Ward {WARD.number}, {WARD.name}, Bengaluru {WARD.pincode}</span>
        <span>Address lookups © OpenStreetMap contributors (Nominatim).</span>
      </div>
    </footer>
  )
}
