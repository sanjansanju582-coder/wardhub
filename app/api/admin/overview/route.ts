import { NextResponse } from 'next/server'
import { getAllBotState, getEvents, getStats, getWaMessages, listCommands, listReports } from '@/lib/db'
import { isAdminFromCookieHeader } from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!isAdminFromCookieHeader(req.headers.get('cookie'))) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  }
  const reports = listReports({ limit: 100 }).map((r) => ({
    ...r,
    events: getEvents(r.id),
  }))
  const state = getAllBotState()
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
    stats: getStats(),
    reports,
    commands: listCommands(15),
    messages: getWaMessages(80),
    bbmpNumber: process.env.BBMP_WA_NUMBER || '919448197197',
    clearitEnabled: process.env.CLEARIT_ENABLED !== '0',
  })
}
