import type { Metadata } from 'next'
import RegistryClient from '@/components/RegistryClient'

export const metadata: Metadata = {
  title: 'Ward registry',
  description: 'Keep ward office, marshal and helpline numbers in one place, saved privately in this browser.',
}

export default function RegistryPage() {
  return <RegistryClient />
}
