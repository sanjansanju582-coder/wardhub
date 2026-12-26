/**
 * Unofficial client for BSWML's public CLEARIT citizen request portal
 * (https://bswmlclearit.com/citizen). The page is Laravel + CSRF protected and
 * posts multipart form-data: _token, latitude, longitude, address, images[].
 *
 * This is NOT an official API. It can break at any time; never let a failure
 * here affect the WhatsApp submission. Only called when the user explicitly
 * ticked "also submit to CLEARIT" on their report.
 */

const BASE = 'https://bswmlclearit.com'
const CITIZEN_URL = `${BASE}/citizen`
const MAX_PHOTO_BYTES = 2 * 1024 * 1024
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 WardHub/2.0'

export interface ClearitResult {
  ok: boolean
  requestId?: string
  status?: string
  error?: string
  raw?: string
}

function extractToken(html: string): string | null {
  const patterns = [
    /name=["']_token["'][^>]*value=["']([^"']+)["']/i,
    /value=["']([^"']+)["'][^>]*name=["']_token["']/i,
    /<meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']/i,
    /_token['"]\s*[:,]\s*['"]([A-Za-z0-9]{20,})['"]/,
    /X-CSRF-TOKEN['"]\s*:\s*['"]([A-Za-z0-9]{20,})['"]/,
  ]
  for (const re of patterns) {
    const m = html.match(re)
    if (m) return m[1]
  }
  return null
}

function cookieHeaderFrom(res: Response): string {
  const pairs: string[] = []
  // Node 18+/22 exposes getSetCookie()
  const withGetter = res.headers as Headers & { getSetCookie?: () => string[] }
  const raw = typeof withGetter.getSetCookie === 'function' ? withGetter.getSetCookie() : []
  for (const c of raw) {
    const kv = c.split(';')[0]
    if (kv.includes('=')) pairs.push(kv.trim())
  }
  return pairs.join('; ')
}

export async function submitToClearit(input: {
  lat: number
  lng: number
  address: string
  photo: Buffer
  fileName?: string
}): Promise<ClearitResult> {
  if (process.env.CLEARIT_ENABLED === '0') {
    return { ok: false, error: 'CLEARIT submissions are disabled on this server (CLEARIT_ENABLED=0).' }
  }
  if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) {
    return { ok: false, error: 'Report has no coordinates.' }
  }
  if (input.photo.length > MAX_PHOTO_BYTES) {
    return { ok: false, error: 'Photo is larger than the 2 MB limit on the CLEARIT portal.' }
  }

  try {
    // 1. GET the page for a session cookie + CSRF token.
    const getRes = await fetch(CITIZEN_URL, {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
      redirect: 'follow',
    })
    if (!getRes.ok) return { ok: false, error: `CLEARIT page responded ${getRes.status}` }
    const html = await getRes.text()
    const token = extractToken(html)
    if (!token) return { ok: false, error: 'Could not find the CLEARIT CSRF token (page layout may have changed).' }
    const cookies = cookieHeaderFrom(getRes)

    // 2. POST multipart form data.
    const form = new FormData()
    form.append('_token', token)
    form.append('latitude', String(input.lat))
    form.append('longitude', String(input.lng))
    form.append('address', input.address.slice(0, 500))
    form.append('images[]', new Blob([new Uint8Array(input.photo)], { type: 'image/jpeg' }), input.fileName || 'wardhub-photo.jpg')

    const headers: Record<string, string> = {
      'User-Agent': UA,
      Accept: 'application/json',
      'X-CSRF-TOKEN': token,
      'X-Requested-With': 'XMLHttpRequest',
      Referer: CITIZEN_URL,
      Origin: BASE,
    }
    if (cookies) headers.Cookie = cookies

    const postRes = await fetch(CITIZEN_URL, { method: 'POST', headers, body: form, redirect: 'manual' })
    const text = await postRes.text()
    let json: Record<string, unknown> | null = null
    try {
      json = JSON.parse(text) as Record<string, unknown>
    } catch {
      json = null
    }

    if (postRes.status === 419 || postRes.status === 403) {
      return { ok: false, error: `CLEARIT rejected the request (${postRes.status}) — CSRF/session check failed.` }
    }
    if (!postRes.ok) {
      const msg = (json?.message as string | undefined) || (json?.error as string | undefined) || text.slice(0, 200)
      return { ok: false, error: `CLEARIT responded ${postRes.status}: ${msg}` }
    }
    if (json) {
      const requestId = (json.request_number || json.requestNumber || json.request_no || json.data) as string | undefined
      if (requestId) {
        return { ok: true, requestId: String(requestId), status: 'pending AE site verification', raw: text.slice(0, 500) }
      }
      if (json.success === false || json.status === 'error') {
        return { ok: false, error: String(json.message || 'CLEARIT reported an error'), raw: text.slice(0, 300) }
      }
    }
    // Some success responses are HTML redirects / success pages without JSON.
    if (postRes.status >= 300 && postRes.status < 400) {
      return { ok: false, error: 'CLEARIT redirected instead of returning a request number (validation may have failed).' }
    }
    return { ok: false, error: 'CLEARIT accepted the request but did not return a request number.', raw: text.slice(0, 300) }
  } catch (e) {
    return { ok: false, error: `CLEARIT request failed: ${(e as Error).message}` }
  }
}
