import type { Metadata } from 'next'
import TrackerClient from '@/components/TrackerClient'

export const metadata: Metadata = {
  title: 'Public tracker',
  description: 'Ward 41, V.V. Puram waste complaints filed through WardHub, with live status, photos and BBMP complaint numbers.',
}

export default function TrackerPage() {
  return <TrackerClient />
}
