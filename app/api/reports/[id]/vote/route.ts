import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { addVote, getReport } from '@/lib/db'
import { rateLimit, clientIp } from '@/lib/rate'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VOTER_COOKIE = 'wardhub_voter'

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get('cookie')
  if (!header) return null
  const m = header.split(/;\s*/).find((c) => c.startsWith(`${name}=`))
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const rl = rateLimit(`vote:${clientIp(req)}`, 40, 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Too many votes, try again shortly.' }, { status: 429 })

  const r = await getReport(id)
  if (!r || !r.is_public) return NextResponse.json({ error: 'Report not found' }, { status: 404 })

  let voter = readCookie(req, VOTER_COOKIE)
  let setCookie = false
  if (!voter || !/^[a-f0-9]{16,64}$/.test(voter)) {
    voter = crypto.randomBytes(16).toString('hex')
    setCookie = true
  }
  const result = await addVote(id, voter)
  const res = NextResponse.json(result)
  if (setCookie) {
    res.cookies.set(VOTER_COOKIE, voter, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 })
  }
  return res
}
