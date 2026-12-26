import { NextResponse } from 'next/server'
import { getReport, getEvents } from '@/lib/db'
import { toPublicReport } from '@/lib/format'
import { isAdminFromCookieHeader } from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const r = await getReport(id)
  if (!r) return NextResponse.json({ error: 'Report not found' }, { status: 404 })
  const admin = isAdminFromCookieHeader(req.headers.get('cookie'))
  if (!r.is_public && !admin) return NextResponse.json({ error: 'Report not found' }, { status: 404 })
  const events = (await getEvents(id)).map((e) => ({ id: e.id, at: e.at, kind: e.kind, message: e.message }))
  const out: Record<string, unknown> = { report: toPublicReport(r), events }
  if (admin) out.reporter_phone = r.reporter_phone
  return NextResponse.json(out)
}
