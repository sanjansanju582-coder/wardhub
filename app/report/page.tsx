import type { Metadata } from 'next'
import ReportForm from '@/components/ReportForm'

export const metadata: Metadata = {
  title: 'Report an issue',
  description: 'Take a geotagged photo of garbage in Ward 41, V.V. Puram and send it to the BBMP / BSWML WhatsApp chatbot.',
}

export default function ReportPage() {
  return <ReportForm />
}
