import type { Metadata } from 'next'
import LearnClient from '@/components/LearnClient'

export const metadata: Metadata = {
  title: 'Drop points, sorting quiz & escalation guide',
  description: 'Where to drop dry, wet, e-waste and hazardous waste in Ward 41 V.V. Puram, a quick sorting quiz, and how to escalate a stalled BBMP complaint.',
}

export default function LearnPage() {
  return <LearnClient />
}
