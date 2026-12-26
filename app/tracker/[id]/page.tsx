import type { Metadata } from 'next'
import TrackerDetail from '@/components/TrackerDetail'

export const metadata: Metadata = {
  title: 'Complaint details',
}

export default async function TrackerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <TrackerDetail id={id} />
}
