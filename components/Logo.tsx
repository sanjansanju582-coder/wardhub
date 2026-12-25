import Link from 'next/link'

export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="40" height="40" rx="11" fill="var(--brand)" />
      <path d="M20 30.5c-5.5 0-9.3-3.9-9.3-9.2 0-6.4 5-9.6 10.4-10.8 3.2-.7 5.6-1.5 7-3 .8 2.2 1.2 4.6 1.2 7 0 8.9-3.6 16-9.3 16Z" fill="var(--on-brand)" opacity=".95" />
      <path d="M13.5 27.5c3.4-5.2 7.4-8.4 12.8-10.6" stroke="var(--brand)" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M18.4 21.2c.5 2 1.2 4.1 2.2 6.1M22.4 18.9c.4 2.3 1.1 4.7 2.1 7" stroke="var(--brand)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 no-underline" aria-label="WardHub home">
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[1.12rem] font-extrabold tracking-tight text-ink">WardHub</span>
          <span className="mt-0.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">Ward 41 · V.V. Puram</span>
        </span>
      )}
    </Link>
  )
}
