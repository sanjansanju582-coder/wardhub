import { NextResponse } from 'next/server'
import { reverseGeocode } from '@/lib/geocode'
import { rateLimit, clientIp } from '@/lib/rate'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const ip = clientIp(req)
  const rl = rateLimit(`geocode:${ip}`, 30, 60_000)
  if (!rl.ok) {
    return NextResponse.json({ error: 'Too many location lookups, slow down.' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } })
  }
  const url = new URL(req.url)
  const lat = Number(url.searchParams.get('lat'))
  const lng = Number(url.searchParams.get('lng'))
  if (!url.searchParams.has('lat') || !url.searchParams.has('lng') || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json({ error: 'lat and lng are required numbers' }, { status: 400 })
  }
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: 'lat and lng are out of range' }, { status: 400 })
  }
  try {
    const result = await reverseGeocode(lat, lng)
    return NextResponse.json(result)
  } catch (e) {
    const msg = (e as Error).message || 'Geocoding failed'
    const status = msg.includes('outside Bengaluru') ? 422 : 502
    return NextResponse.json({ error: msg }, { status })
  }
}
