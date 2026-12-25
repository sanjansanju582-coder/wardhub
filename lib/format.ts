import { CATEGORIES, WARD, OFFICIAL, type ReportStatus, type Report } from './types'

export function categoryLabel(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? 'Sanitation issue'
}

export function categoryEmoji(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.emoji ?? '📝'
}

const STATUS_LABELS: Record<ReportStatus, string> = {
  queued: 'Queued for WhatsApp',
  sending: 'Sending to BBMP',
  submitted: 'Sent to BBMP',
  needs_attention: 'Needs your attention',
  failed: 'Failed',
  resolved: 'Resolved',
  cancelled: 'Cancelled',
}

export function statusLabel(s: ReportStatus | string): string {
  return STATUS_LABELS[s as ReportStatus] ?? s
}

/** Human-friendly tag to show next to status; follows the tracker semantics. */
export function isActiveStatus(s: ReportStatus | string): boolean {
  return s === 'queued' || s === 'sending'
}

/** Format a timestamp in IST (Asia/Kolkata), e.g. "25 Dec 2026, 4:05 pm". */
export function formatIST(iso: string | number | Date | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d)
}

/** Short IST stamp printed on the watermarked photo: "25-12-2026 16:05 IST". */
export function formatISTCompact(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')} IST`
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—'
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return '—'
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000))
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d}d ago`
  return formatIST(iso)
}

export function coordsText(lat: number | null, lng: number | null): string {
  if (lat == null || lng == null) return 'Location not shared'
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}

/** Map link: Google Maps works well on Android in India; OSM link is the neutral fallback. */
export function mapLink(lat: number | null, lng: number | null): string | null {
  if (lat == null || lng == null) return null
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

export function osmLink(lat: number | null, lng: number | null): string | null {
  if (lat == null || lng == null) return null
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`
}

/**
 * Plain-text complaint message used for WhatsApp (both automation captions and
 * the manual wa.me fallback). Kept compact so the bot's keyword matcher sees
 * all the essentials in the first lines.
 */
export function buildComplaintText(input: {
  category: string
  description?: string | null
  landmark?: string | null
  address?: string | null
  lat?: number | null
  lng?: number | null
  reporterPhone?: string | null
  reporterName?: string | null
  complaintId?: string | null
}): string {
  const lines: string[] = []
  lines.push(`*WardHub complaint — Ward ${WARD.number} (${WARD.name})*`)
  lines.push(`Category: ${categoryLabel(input.category)}`)
  if (input.description?.trim()) lines.push(`Details: ${input.description.trim()}`)
  if (input.landmark?.trim()) lines.push(`Landmark: ${input.landmark.trim()}`)
  const loc = [input.address, coordsText(input.lat ?? null, input.lng ?? null)].filter(Boolean).join(' | ')
  if (loc) lines.push(`Location: ${loc}`)
  if (input.reporterPhone?.trim()) lines.push(`Phone: ${input.reporterPhone.trim()}`)
  if (input.reporterName?.trim()) lines.push(`Name: ${input.reporterName.trim()}`)
  lines.push(`Ward ${WARD.number}, ${WARD.zone} zone, ${WARD.city} ${WARD.pincode}`)
  if (input.complaintId) lines.push(`BBMP complaint no.: ${input.complaintId}`)
  return lines.join('\n')
}

/**
 * Text sent in the automated flow, after the photo + location pin have been sent.
 * The BBMP bot asks for a phone number; we include everything in one message with
 * the phone on its own line, in +91 format, so it is easy for a human/agent reading
 * the chat to copy.
 */
export function buildPhoneMessage(report: Pick<Report, 'category' | 'description' | 'landmark' | 'address' | 'id' | 'reporter_name' | 'reporter_phone'>): string {
  const phone = formatIndianPhone(report.reporter_phone)
  const lines: string[] = []
  lines.push(phone || 'Phone number not provided')
  lines.push('')
  lines.push(`Ward ${WARD.number} (${WARD.name}) — ${categoryLabel(report.category)}`)
  if (report.landmark) lines.push(`Near: ${report.landmark}`)
  if (report.description) lines.push(report.description.slice(0, 300))
  lines.push(`Ref: WardHub ${report.id}`)
  return lines.join('\n')
}

/** Normalise an Indian phone number to +91 XXXXX XXXXX for display. */
export function formatIndianPhone(raw: string | null | undefined): string {
  if (!raw) return ''
  const d = raw.replace(/\D/g, '')
  let ten = ''
  if (d.length === 10) ten = d
  else if (d.length === 12 && d.startsWith('91')) ten = d.slice(2)
  else if (d.length === 13 && d.startsWith('091')) ten = d.slice(3)
  else if (d.length === 11 && d.startsWith('0')) ten = d.slice(1)
  if (ten.length === 10) return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`
  return raw.trim()
}

/** Digits-only international form for wa.me links and Baileys JIDs. */
export function toWaDigits(raw: string | null | undefined): string {
  if (!raw) return ''
  const d = raw.replace(/\D/g, '')
  if (d.length === 10) return `91${d}`
  if (d.length === 11 && d.startsWith('0')) return `91${d.slice(1)}`
  if (d.length === 12 && d.startsWith('91')) return d
  if (d.length === 13 && d.startsWith('091')) return d.slice(1)
  return d
}

/** wa.me deep link with prefilled text (manual fallback — no attachments via wa.me). */
export function waLink(phoneDigits: string, text: string): string {
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`
}

/** Public-safe report shape: never returns the reporter phone, rounds coordinates. */
export function toPublicReport(r: Report) {
  const lat = r.lat == null ? null : Math.round(r.lat * 1e4) / 1e4
  const lng = r.lng == null ? null : Math.round(r.lng * 1e4) / 1e4
  return {
    id: r.id,
    created_at: r.created_at,
    updated_at: r.updated_at,
    category: r.category,
    description: r.description,
    landmark: r.landmark,
    ward: r.ward,
    lat,
    lng,
    address: r.address,
    status: r.status,
    status_detail: r.status_detail,
    complaint_id: r.complaint_id,
    stage: r.stage,
    votes: r.votes,
    flow_state: r.flow_state,
    clearit_request_id: r.clearit_request_id,
    clearit_status: r.clearit_status,
    stage_locked: r.status === 'cancelled',
    photo_url: `/api/reports/${r.id}/photo`,
    map_url: mapLink(lat, lng),
    osm_url: osmLink(lat, lng),
  }
}

export type PublicReport = ReturnType<typeof toPublicReport>

export { OFFICIAL, WARD }
