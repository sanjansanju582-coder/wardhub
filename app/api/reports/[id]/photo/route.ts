import { NextResponse } from 'next/server'
import { getReport } from '@/lib/db'
import { loadPhoto } from '@/lib/photos'
import { isAdminFromCookieHeader } from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!/^WH-[A-Z0-9]{3,20}$/.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const r = await getReport(id)
  if (!r) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const admin = isAdminFromCookieHeader(req.headers.get('cookie'))
  if (!r.is_public && !admin) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const photo = await loadPhoto(r.photo_file)
  if (!photo) return NextResponse.json({ error: 'Photo file missing' }, { status: 404 })

  const body = new Uint8Array(photo.data)
  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': photo.contentType,
      'Content-Length': String(body.byteLength),
      // Never let a shared CDN cache a report photo: hiding a report must take effect immediately.
      'Cache-Control': 'private, max-age=300',
      'CDN-Cache-Control': 'no-store',
      'Vercel-CDN-Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
