import { NextResponse } from 'next/server'
import { enqueueCommand } from '@/lib/db'
import { isAdminFromCookieHeader } from '@/lib/auth'
import { rateLimit, clientIp } from '@/lib/rate'
import type { BotCommandType } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ALLOWED: BotCommandType[] = ['pair', 'logout', 'reconnect', 'reply']

export async function POST(req: Request) {
  if (!isAdminFromCookieHeader(req.headers.get('cookie'))) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  }
  const rl = rateLimit(`cmd:${clientIp(req)}`, 60, 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Too many commands, slow down.' }, { status: 429 })

  let body: { type?: string; payload?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const type = body.type as BotCommandType
  if (!ALLOWED.includes(type)) {
    return NextResponse.json({ error: 'Unknown command type' }, { status: 400 })
  }

  let payload: string | undefined
  if (type === 'pair') {
    const digits = String((body.payload as { phone?: string } | undefined)?.phone ?? '').replace(/\D/g, '')
    if (digits.length < 10 || digits.length > 13) {
      return NextResponse.json({ error: 'Enter the WhatsApp number with country code, e.g. 919876543210.' }, { status: 400 })
    }
    payload = digits.length === 10 ? `91${digits}` : digits
  } else if (type === 'reply') {
    const p = (body.payload || {}) as { text?: string; reportId?: string }
    const text = String(p.text ?? '').trim()
    if (!text || text.length > 2000) {
      return NextResponse.json({ error: 'Reply text is required (max 2000 characters).' }, { status: 400 })
    }
    payload = JSON.stringify({ text, reportId: p.reportId ? String(p.reportId) : null })
  }

  const cmd = await enqueueCommand(type, payload ?? null)
  return NextResponse.json({ command: cmd })
}
