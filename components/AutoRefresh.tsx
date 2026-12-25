'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Periodically refreshes server-rendered data while the tab is visible. */
export default function AutoRefresh({ intervalMs = 20000 }: { intervalMs?: number }) {
  const router = useRouter()
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, intervalMs)
    return () => clearInterval(id)
  }, [router, intervalMs])
  return null
}
