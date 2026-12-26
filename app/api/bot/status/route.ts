import { NextResponse } from 'next/server'
import { getBotState } from '@/lib/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Minimal, public-safe bot availability. Never exposes the linked phone
 * number, pairing code, QR or session details.
 */
export async function GET() {
  const status = (await getBotState('status')) || 'unlinked'
  const heartbeat = await getBotState('heartbeat')
  const hbAge = heartbeat ? Date.now() - new Date(heartbeat).getTime() : Infinity
  const workerAlive = hbAge < 15000
  const connected = status === 'connected' && workerAlive
  return NextResponse.json(
    { available: connected, linked: status === 'connected', workerAlive, updatedAt: heartbeat },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
