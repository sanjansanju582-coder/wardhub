/**
 * Nominatim (OpenStreetMap) reverse-geocoding proxy.
 * Usage policy: https://operations.osmfoundation.org/policies/nominatim/
 *  - absolute max 1 request/second
 *  - meaningful User-Agent
 *  - cache results; no autocomplete
 */

export interface GeoResult {
  displayName: string
  /** Concise human label: road / neighbourhood / suburb / city. */
  shortAddress: string
  area: string | null
  city: string | null
  postcode: string | null
  lat: number
  lng: number
  cached?: boolean
}

interface NominatimAddress {
  road?: string
  neighbourhood?: string
  suburb?: string
  quarter?: string
  residential?: string
  village?: string
  town?: string
  city?: string
  city_district?: string
  county?: string
  state_district?: string
  state?: string
  postcode?: string
  amenity?: string
  house_number?: string
  [k: string]: string | undefined
}

interface NominatimResponse {
  display_name?: string
  lat?: string
  lon?: string
  address?: NominatimAddress
  error?: string
}

const cache = new Map<string, { at: number; data: GeoResult }>()
const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const CACHE_MAX = 500

let lastRequestAt = 0
let queue: Promise<unknown> = Promise.resolve()

function throttle<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastRequestAt))
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    lastRequestAt = Date.now()
    return fn()
  })
  // keep the chain alive even if this request rejects
  queue = run.catch(() => undefined)
  return run
}

function key(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`
}

function pickShort(a: NominatimAddress): string {
  const parts: string[] = []
  const road = a.road || a.residential || a.amenity
  const area = a.neighbourhood || a.suburb || a.quarter || a.village || a.town
  if (road) parts.push(a.house_number ? `${a.house_number} ${road}` : road)
  if (area && area !== road) parts.push(area)
  if (a.city) parts.push(a.city)
  else if (a.town && a.town !== area) parts.push(a.town)
  return parts.join(', ')
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeoResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Error('Invalid coordinates')
  }
  // Sanity: restrict to a box around Bengaluru (covers all of the city and then some).
  if (lat < 12.6 || lat > 13.35 || lng < 77.2 || lng > 77.95) {
    throw new Error('Location is outside Bengaluru — WardHub only reports issues inside the city.')
  }

  const k = key(lat, lng)
  const hit = cache.get(k)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return { ...hit.data, lat, lng, cached: true }
  }

  const ua = process.env.NOMINATIM_USER_AGENT || 'WardHub/2.0 (Ward 41 civic reporting app)'
  const data = await throttle(async () => {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1&accept-language=en`
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 8000)
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': ua, Accept: 'application/json', 'Accept-Language': 'en' },
        signal: ctrl.signal,
      })
      if (!res.ok) throw new Error(`Nominatim responded ${res.status}`)
      const json = (await res.json()) as NominatimResponse
      if (json.error) throw new Error(json.error)
      const a = json.address || {}
      const area = a.neighbourhood || a.suburb || a.quarter || a.village || a.town || null
      const result: GeoResult = {
        displayName: json.display_name || '',
        shortAddress: pickShort(a) || json.display_name || '',
        area,
        city: a.city || a.town || null,
        postcode: a.postcode || null,
        lat,
        lng,
      }
      return result
    } finally {
      clearTimeout(timer)
    }
  })

  cache.set(k, { at: Date.now(), data })
  if (cache.size > CACHE_MAX) {
    const first = cache.keys().next().value
    if (first !== undefined) cache.delete(first)
  }
  return { ...data, lat, lng, cached: false }
}
