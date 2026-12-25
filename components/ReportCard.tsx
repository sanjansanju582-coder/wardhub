import Link from 'next/link'
import { MapPin, ThumbsUp } from 'lucide-react'
import type { PublicReport } from '@/lib/format'
import { categoryEmoji, categoryLabel, timeAgo } from '@/lib/format'
import StatusBadge from './StatusBadge'

export default function ReportCard({ r }: { r: PublicReport }) {
  return (
    <Link
      href={`/tracker/${r.id}`}
      className="card card-hover group flex flex-col overflow-hidden no-underline !text-[var(--ink)]"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-[var(--surface-2)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={r.photo_url}
          alt={`Geotagged photo for ${categoryLabel(r.category)} in Ward 41`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute left-3 top-3">
          <StatusBadge status={r.status} />
        </div>
        {r.complaint_id && (
          <span className="chip chip-ok absolute right-3 top-3 !font-mono !text-[0.7rem]">
            #{r.complaint_id}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[0.98rem] font-bold leading-snug">
            <span aria-hidden="true" className="mr-1.5">{categoryEmoji(r.category)}</span>
            {categoryLabel(r.category)}
          </h3>
        </div>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">{r.description}</p>
        <div className="mt-3 flex items-start gap-1.5 text-xs text-muted">
          <MapPin size={13} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" />
          <span className="line-clamp-1">{r.landmark || r.address || 'Ward 41, V.V. Puram'}</span>
        </div>
        <div className="mt-auto flex items-center justify-between pt-4 text-xs text-muted">
          <span className="font-mono">{r.id} · {timeAgo(r.created_at)}</span>
          <span className="inline-flex items-center gap-1 font-semibold text-ink-2">
            <ThumbsUp size={13} /> {r.votes}
          </span>
        </div>
      </div>
    </Link>
  )
}
