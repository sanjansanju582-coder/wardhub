import { NextResponse } from 'next/server'
import fs from 'node:fs'
import path from 'node:path'
import { getReport, UPLOAD_DIR } from '@/lib/db'
import { isAdminFromCookieHeader } from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!/^WH-[A-Z0-9]{3,20}$/.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const r = getReport(id)
  if (!r) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const admin = isAdminFromCookieHeader(req.headers.get('cookie'))
  if (!r.is_public && !admin) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Only allow our own stored filename inside UPLOAD_DIR.
  const base = path.basename(r.photo_file)
  const file = path.join(UPLOAD_DIR, base)
  if (!file.startsWith(UPLOAD_DIR)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!fs.existsSync(file)) return NextResponse.json({ error: 'Photo file missing' }, { status: 404 })

  const ext = base.split('.').pop()?.toLowerCase() || 'jpg'
  const data = fs.readFileSync(file)
  return new NextResponse(new Uint8Array(data), {
    status: 200,
    headers: {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': String(data.length),
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
