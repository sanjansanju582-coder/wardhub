import crypto from 'node:crypto'

export const ADMIN_COOKIE = 'wardhub_admin'
const MAX_AGE_SECONDS = 60 * 60 * 12 // 12 hours

function secret(): string {
  return process.env.SESSION_SECRET || 'wardhub-dev-secret'
}

export function adminPin(): string {
  return process.env.ADMIN_PIN || '2026'
}

/** Constant-time PIN comparison. */
export function checkPin(input: string | null | undefined): boolean {
  if (!input) return false
  const a = Buffer.from(String(input))
  const b = Buffer.from(adminPin())
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', secret()).update(payload).digest('base64url')
}

export function makeSessionToken(nowMs = Date.now()): string {
  const exp = Math.floor(nowMs / 1000) + MAX_AGE_SECONDS
  const payload = `admin.${exp}`
  return `${payload}.${sign(payload)}`
}

export function verifySessionToken(token: string | null | undefined, nowMs = Date.now()): boolean {
  if (!token) return false
  const parts = token.split('.')
  if (parts.length !== 3) return false
  const [role, expStr, sig] = parts
  if (role !== 'admin') return false
  const exp = Number(expStr)
  if (!Number.isFinite(exp) || exp * 1000 < nowMs) return false
  const expected = sign(`${role}.${expStr}`)
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/** Read the admin cookie from a Next.js request headers object or Request. */
export function isAdminFromCookieHeader(cookieHeader: string | null | undefined): boolean {
  if (!cookieHeader) return false
  const match = cookieHeader.split(/;\s*/).find((c) => c.startsWith(`${ADMIN_COOKIE}=`))
  if (!match) return false
  const value = decodeURIComponent(match.slice(ADMIN_COOKIE.length + 1))
  return verifySessionToken(value)
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== '1',
  }
}
