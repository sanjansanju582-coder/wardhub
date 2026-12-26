import { NextResponse } from 'next/server'
import { addEvent, getReport, markSubmitted, requeueReport, updateReport } from '@/lib/db'
import { isAdminFromCookieHeader } from '@/lib/auth'
import { STAGES } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  if (!isAdminFromCookieHeader(req.headers.get('cookie'))) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  }
  let body: { id?: string; action?: string; stage?: number; complaintId?: string; isPublic?: boolean }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const id = String(body.id ?? '')
  const report = await getReport(id)
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 })

  switch (body.action) {
    case 'set_stage': {
      const stage = Number(body.stage)
      if (![0, 1, 2, 3].includes(stage)) return NextResponse.json({ error: 'Invalid stage' }, { status: 400 })
      if (stage > report.stage && report.status === 'submitted') {
        // Ward has progressed the complaint: reflect it on the public tracker.
        await updateReport(id, { stage })
        await addEvent(id, 'officer', `Ward update: ${STAGES.find((s) => s.n === stage)?.label ?? `stage ${stage}`}`)
        if (stage >= 3) {
          await updateReport(id, { status: 'resolved', status_detail: 'Marked resolved by ward' })
          await addEvent(id, 'status', 'Marked resolved')
        }
      } else {
        await updateReport(id, { stage })
        await addEvent(id, 'officer', `Stage set to ${stage}`)
      }
      break
    }
    case 'set_complaint': {
      const cid = String(body.complaintId ?? '').trim().toUpperCase().slice(0, 60)
      await updateReport(id, { complaint_id: cid || null })
      await addEvent(id, 'officer', cid ? `Complaint number recorded manually: ${cid}` : 'Complaint number cleared')
      break
    }
    case 'manual_submitted': {
      // For reports the admin sent by hand through WhatsApp (share fallback).
      if (report.status === 'sending') return NextResponse.json({ error: 'Report is being sent by the bot right now.' }, { status: 409 })
      const cid = String(body.complaintId ?? '').trim().toUpperCase().slice(0, 60) || null
      await markSubmitted(id, cid, 'Submitted manually via WhatsApp share')
      break
    }
    case 'retry': {
      if (report.status === 'sending') return NextResponse.json({ error: 'Report is already being sent.' }, { status: 409 })
      if (report.status === 'resolved') return NextResponse.json({ error: 'Report is already resolved.' }, { status: 400 })
      await requeueReport(id)
      break
    }
    case 'cancel': {
      if (report.status === 'sending') return NextResponse.json({ error: 'Cannot cancel while the bot is sending it.' }, { status: 409 })
      await updateReport(id, { status: 'cancelled', status_detail: 'Cancelled by admin' })
      await addEvent(id, 'status', 'Cancelled by admin')
      break
    }
    case 'set_public': {
      await updateReport(id, { is_public: body.isPublic ? 1 : 0 })
      await addEvent(id, 'officer', body.isPublic ? 'Report shown on the public tracker' : 'Report hidden from the public tracker')
      break
    }
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  }
  return NextResponse.json({ ok: true, report: await getReport(id) })
}
