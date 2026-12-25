/** Tiny in-memory sliding-window rate limiter (per server process). */
const buckets = new Map<string, number[]>()

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now()
  const cutoff = now - windowMs
  const arr = (buckets.get(key) || []).filter((t) => t > cutoff)
  if (arr.length >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((arr[0] + windowMs - now) / 1000))
    buckets.set(key, arr)
    return { ok: false, retryAfterSec }
  }
  arr.push(now)
  buckets.set(key, arr)
  // Opportunistic cleanup so the map does not grow unbounded.
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (!v.some((t) => t > cutoff)) buckets.delete(k)
  }
  return { ok: true, retryAfterSec: 0 }
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return req.headers.get('x-real-ip') || 'local'
}
