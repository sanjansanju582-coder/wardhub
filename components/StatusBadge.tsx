import { AlertTriangle, Ban, CheckCircle2, Clock, Loader2, Wrench, XCircle } from 'lucide-react'
import { statusLabel } from '@/lib/format'
import type { ReportStatus } from '@/lib/types'

const STYLE: Record<ReportStatus, { cls: string; Icon: typeof Clock; spin?: boolean }> = {
  queued: { cls: 'chip chip-accent', Icon: Clock },
  sending: { cls: 'chip chip-info', Icon: Loader2, spin: true },
  submitted: { cls: 'chip chip-brand', Icon: CheckCircle2 },
  needs_attention: { cls: 'chip chip-danger', Icon: AlertTriangle },
  failed: { cls: 'chip chip-danger', Icon: XCircle },
  resolved: { cls: 'chip chip-ok', Icon: Wrench },
  cancelled: { cls: 'chip', Icon: Ban },
}

export default function StatusBadge({ status, size = 'sm' }: { status: ReportStatus | string; size?: 'sm' | 'lg' }) {
  const s = STYLE[status as ReportStatus] ?? STYLE.queued
  const Icon = s.Icon
  return (
    <span className={`${s.cls} ${size === 'lg' ? '!px-3 !py-1 !text-[0.8rem]' : ''}`}>
      <Icon size={size === 'lg' ? 15 : 13} className={s.spin ? 'spin' : ''} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  )
}
