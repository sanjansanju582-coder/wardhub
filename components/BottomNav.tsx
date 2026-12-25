'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Camera, Home, Map, Radar, GraduationCap } from 'lucide-react'

const ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/tracker', label: 'Tracker', icon: Map },
  { href: '/report', label: 'Report', icon: Camera, primary: true },
  { href: '/monitor', label: 'Monitor', icon: Radar },
  { href: '/learn', label: 'Learn', icon: GraduationCap },
]

export default function BottomNav() {
  const pathname = usePathname() || '/'
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'))

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-end px-2">
        {ITEMS.map((it) => {
          const Icon = it.icon
          const active = isActive(it.href)
          if (it.primary) {
            return (
              <li key={it.href} className="flex justify-center">
                <Link
                  href={it.href}
                  aria-label="Report an issue"
                  aria-current={active ? 'page' : undefined}
                  className="-mt-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand)] text-[var(--on-brand)] shadow-[0_12px_24px_-10px_color-mix(in_srgb,var(--brand)_85%,transparent)] ring-4 ring-[var(--bg)] transition-transform active:scale-95"
                >
                  <Icon size={24} strokeWidth={2.2} />
                </Link>
              </li>
            )
          }
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-2 text-[0.66rem] font-semibold no-underline transition-colors ${
                  active ? 'text-[var(--brand-strong)]' : 'text-[var(--muted)]'
                }`}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 2} />
                {it.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
