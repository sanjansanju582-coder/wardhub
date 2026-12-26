import { NextResponse } from 'next/server'
import { createReport, listReports, addEvent } from '@/lib/db'
import { toPublicReport, formatIndianPhone } from '@/lib/format'
import { CATEGORIES } from '@/lib/types'
import { rateLimit, clientIp } from '@/lib/rate'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BYTES = 6 * 1024 * 1024

export async function GET(req: Request) {
  const url = new URL(req.url)
  const limit = Math.min(Number(url.searchParams.get('limit')) || 50, 200)
  const reports = await listReports({ publicOnly: true, limit })
  return NextResponse.json({ reports: reports.map(toPublicReport) })
}

export async function POST(req: Request) {
  const ip = clientIp(req)
  const rl = rateLimit(`report:${ip}`, 12, 10 * 60_000)
  if (!rl.ok) {
    return NextResponse.json({ error: 'Too many reports submitted from this device. Please wait a few minutes.' }, { status: 429 })
  }

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Expected multipart form data' }, { status: 400 })
  }

  const str = (k: string) => {
    const v = form.get(k)
    return typeof v === 'string' ? v.trim() : ''
  }

  const category = str('category')
  if (!CATEGORIES.some((c) => c.id === category)) {
    return NextResponse.json({ error: 'Pick a valid issue category.' }, { status: 400 })
  }
  const description = str('description').slice(0, 1000)
  if (description.length < 5) {
    return NextResponse.json({ error: 'Please describe the issue in a few words.' }, { status: 400 })
  }
  const landmark = str('landmark').slice(0, 200)
  const reporterName = str('reporterName').slice(0, 80)
  const rawPhone = str('reporterPhone')
  const phoneDigits = rawPhone.replace(/\D/g, '')
  if (phoneDigits.length < 10 || phoneDigits.length > 13) {
    return NextResponse.json({ error: 'Enter a valid 10-digit Indian mobile number (the BBMP bot asks for it).' }, { status: 400 })
  }
  const reporterPhone = formatIndianPhone(rawPhone)

  const lat = Number(str('lat'))
  const lng = Number(str('lng'))
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: 'A geotagged location is required. Enable location access or upload a photo with GPS EXIF.' }, { status: 400 })
  }
  if (lat < 12.6 || lat > 13.35 || lng < 77.2 || lng > 77.95) {
    return NextResponse.json({ error: 'This location is outside Bengaluru. WardHub only accepts Ward 41 / Bengaluru reports.' }, { status: 422 })
  }
  const accuracyRaw = Number(str('accuracy'))
  const accuracy = Number.isFinite(accuracyRaw) && accuracyRaw > 0 ? accuracyRaw : null
  const address = str('address').slice(0, 400)
  const isPublic = str('isPublic') !== 'false'
  const clearitRequested = str('clearitRequested') === 'true'

  const photo = form.get('photo')
  if (!(photo instanceof File) || photo.size === 0) {
    return NextResponse.json({ error: 'A geotagged photo is required.' }, { status: 400 })
  }
  if (photo.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Photo is too large (max 6 MB).' }, { status: 413 })
  }
  const type = photo.type || 'image/jpeg'
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : type === 'image/jpeg' || type === 'image/jpg' ? 'jpg' : null
  if (!ext) {
    return NextResponse.json({ error: 'Photo must be a JPEG, PNG or WebP image.' }, { status: 415 })
  }
  const buf = Buffer.from(await photo.arrayBuffer())
  // Magic-byte sniffing so a mislabelled file cannot be stored.
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  const isWebp = buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP'
  if (!isJpeg && !isPng && !isWebp) {
    return NextResponse.json({ error: 'The uploaded file is not a valid image.' }, { status: 415 })
  }

  const report = await createReport({
    category,
    description,
    landmark: landmark || null,
    reporterName: reporterName || null,
    reporterPhone,
    lat,
    lng,
    accuracy,
    address: address || null,
    photoBuffer: buf,
    photoExt: isPng ? 'png' : isWebp ? 'webp' : 'jpg',
    isPublic,
    clearitRequested,
  })
  await addEvent(report.id, 'status', 'Queued for submission through the BBMP WhatsApp chatbot')
  return NextResponse.json({ report: toPublicReport(report) }, { status: 201 })
}
