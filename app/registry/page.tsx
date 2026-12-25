import type { Metadata } from 'next'
import RegistryClient from '@/components/RegistryClient'

export const metadata: Metadata = {
  title: 'Ward registry',
  description: 'Keep the ward office, marshal and helpline numbers you rely on — saved privately in your browser.',
}

export default function RegistryPage() {
  return <RegistryClient />
}
