'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Camera, Moon, Sun } from 'lucide-react'
import Logo from './Logo'

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/tracker', label: 'Tracker' },
  { href: '/monitor', label: 'Monitor' },
  { href: '/learn', label: 'Learn' },
  { href: '/registry', label: 'Registry' },
]

function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    const t = (document.documentElement.getAttribute('data-theme') as 'light' | 'dark') || 'light'
    setTheme(t)
  }, [])

  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.setAttribute('data-theme', next)
    try {
      localStorage.setItem('wh-theme', next)
    } catch {
      // ignore storage errors (private mode)
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="btn btn-ghost !p-2.5"
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
    >
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}

export default function Header() {
  const pathname = usePathname() || '/'
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'))

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] backdrop-blur-xl">
      <div className="wrap-x flex h-16 items-center justify-between gap-3">
        <Logo />
        <nav className="hidden items-center gap-0.5 md:flex" aria-label="Primary">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="nav-link" data-active={isActive(l.href)} aria-current={isActive(l.href) ? 'page' : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <Link href="/report" className="btn btn-primary btn-sm hidden sm:inline-flex md:!px-4 md:!py-2.5">
            <Camera size={16} />
            Report issue
          </Link>
        </div>
      </div>
    </header>
  )
}
