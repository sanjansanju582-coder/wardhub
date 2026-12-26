import type { Metadata } from 'next'
import AdminClient from '@/components/AdminClient'

export const metadata: Metadata = {
  title: 'Bot and ward console',
  robots: { index: false, follow: false },
}

export default function AdminPage() {
  return <AdminClient />
}
