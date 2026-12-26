import { NextResponse } from 'next/server'
import { getAllBotState, getEvents, getStats, getWaMessages, listCommands, listReports } from '@/lib/db'
import { isAdminFromCookieHeader } from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!isAdminFromCookieHeader(req.headers.get('cookie'))) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  }
  const [raw, state, stats, commands, messages] = await Promise.all([
    listReports({ limit: 100 }),
    getAllBotState(),
    getStats(),
    listCommands(15),
    getWaMessages(80),
  ])
  const reports = await Promise.all(
    raw.map(async (r) => ({
      ...r,
      events: await getEvents(r.id),
    })),
  )
  const heartbeat = state.heartbeat ? new Date(state.heartbeat).getTime() : 0
  const bot = {
    status: state.status || 'unlinked',
    phone: state.phone || null,
    pairingCode: state.pairing_code || null,
    pairingPhone: state.pairing_phone || null,
    qrPng: state.qr_png || null,
    lastError: state.last_error || null,
    heartbeat: state.heartbeat || null,
    connectedAt: state.connected_at || null,
    activeReport: state.active_report || null,
    workerAlive: Date.now() - heartbeat < 15000,
  }
  return NextResponse.json({
    bot,
    stats,
    reports,
    commands,
    messages,
    bbmpNumber: process.env.BBMP_WA_NUMBER || '919448197197',
    clearitEnabled: process.env.CLEARIT_ENABLED !== '0',
  })
}
