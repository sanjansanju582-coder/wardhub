import { NextResponse } from 'next/server'
import { ADMIN_COOKIE, adminCookieOptions, checkPin, makeSessionToken } from '@/lib/auth'
import { rateLimit, clientIp } from '@/lib/rate'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const ip = clientIp(req)
  const rl = rateLimit(`login:${ip}`, 8, 15 * 60_000)
  if (!rl.ok) {
    return NextResponse.json({ error: `Too many attempts. Try again in ${rl.retryAfterSec}s.` }, { status: 429 })
  }
  let pin = ''
  try {
    const body = (await req.json()) as { pin?: string }
    pin = String(body?.pin ?? '')
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  if (!checkPin(pin)) {
    return NextResponse.json({ error: 'Incorrect PIN' }, { status: 401 })
  }
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ADMIN_COOKIE, makeSessionToken(), adminCookieOptions())
  return res
}
