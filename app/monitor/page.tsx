import type { Metadata } from 'next'
import MonitorClient from '@/components/MonitorClient'

export const metadata: Metadata = {
  title: 'Waste Monitor & WardMap',
  description: 'Simulated smart-bin levels, collection trucks, weekly tonnage and the Ward 41 map, plus live WardHub report counts.',
}

export default function MonitorPage() {
  return <MonitorClient />
}
