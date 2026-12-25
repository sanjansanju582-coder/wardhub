'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import exifr from 'exifr'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Crosshair,
  Image as ImageIcon,
  Info,
  Loader2,
  MapPin,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { CATEGORIES, OFFICIAL, WARD } from '@/lib/types'
import { formatISTCompact, formatIST, mapLink } from '@/lib/format'

/* ------------------------------ helpers ------------------------------ */

interface ExifInfo {
  lat: number | null
  lng: number | null
  takenAt: Date | null
}

interface Geotag {
  blob: Blob
  previewUrl: string
  lat: number
  lng: number
  accuracy: number | null
  gpsSource: 'exif' | 'live'
  address: string
  fullAddress: string
  takenAt: Date
  width: number
  height: number
  size: number
}

type Phase = 'idle' | 'processing' | 'ready' | 'details'

function inBengaluru(lat: number, lng: number): boolean {
  return lat >= 12.6 && lat <= 13.35 && lng >= 77.2 && lng <= 77.95
}

async function readExif(file: File): Promise<ExifInfo> {
  const out: ExifInfo = { lat: null, lng: null, takenAt: null }
  try {
    const ex = (await exifr.parse(file, { gps: true, exif: true, tiff: true })) as Record<string, unknown> | undefined
    if (ex) {
      if (typeof ex.latitude === 'number' && typeof ex.longitude === 'number' && Number.isFinite(ex.latitude) && Number.isFinite(ex.longitude)) {
        if (!(ex.latitude === 0 && ex.longitude === 0)) {
          out.lat = ex.latitude
          out.lng = ex.longitude
        }
      }
      const d = (ex.DateTimeOriginal || ex.CreateDate || ex.ModifyDate) as Date | string | undefined
      if (d) {
        const dd = d instanceof Date ? d : new Date(d)
        if (!Number.isNaN(dd.getTime())) out.takenAt = dd
      }
    }
  } catch {
    // No EXIF or unreadable metadata — live location will be used.
  }
  return out
}

function getLivePosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('Location is not supported on this device.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => {
        const map: Record<number, string> = {
          1: 'Location permission was denied. Allow location access in your browser settings and try again.',
          2: 'Your location is unavailable right now. Move to an open area or try again.',
          3: 'Getting your location timed out. Try again.',
        }
        reject(new Error(map[err.code] || 'Could not get your location.'))
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    )
  })
}

async function decodeImage(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file)
      return { source: bmp, width: bmp.width, height: bmp.height }
    } catch {
      // fall through to <img>
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('decode failed'))
      el.src = url
    })
    return { source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height }
  } finally {
    URL.revokeObjectURL(url)
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  let consumed = 0
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const test = current ? `${current} ${w}` : w
    if (ctx.measureText(test).width <= maxWidth || !current) {
      current = test
      consumed = i + 1
    } else {
      lines.push(current)
      current = w
      consumed = i + 1
      if (lines.length === maxLines) break
    }
  }
  if (lines.length < maxLines && current) lines.push(current)
  // If words remain, trim the last line to make room for an ellipsis.
  if (consumed < words.length && lines.length) {
    let last = lines[lines.length - 1]
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1)
    lines[lines.length - 1] = `${last.trimEnd()}…`
  }
  return lines
}

interface WatermarkInfo {
  lat: number
  lng: number
  accuracy: number | null
  gpsLabel: string
  address: string
  takenAt: Date
}

const SANS = '"Segoe UI", system-ui, -apple-system, Roboto, "Noto Sans", Arial, sans-serif'

async function renderWatermarked(
  source: CanvasImageSource,
  imgW: number,
  imgH: number,
  info: WatermarkInfo,
): Promise<{ blob: Blob; width: number; height: number }> {
  const MAX_DIM = 1600
  const scale = Math.min(1, MAX_DIM / Math.max(imgW, imgH))
  const cw = Math.max(1, Math.round(imgW * scale))
  const ch = Math.max(1, Math.round(imgH * scale))
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not supported on this browser.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, cw, ch)

  const fs = Math.max(11, Math.min(34, Math.round(cw * 0.021)))
  const pad = Math.round(fs * 0.9)
  const brandFont = `800 ${Math.round(fs * 1.04)}px ${SANS}`
  const boldFont = `700 ${fs}px ${SANS}`
  const addrFont = `500 ${Math.round(fs * 0.92)}px ${SANS}`
  const smallFont = `600 ${Math.round(fs * 0.8)}px ${SANS}`

  const maxW = cw - pad * 2
  ctx.font = addrFont
  const addrLines = info.address ? wrapLines(ctx, info.address, maxW, 2) : []

  const lh = Math.round(fs * 1.4)
  const brandH = Math.round(fs * 1.5)
  const smallH = Math.round(fs * 1.32)
  const bandH = pad + brandH + lh + addrLines.length * lh + smallH + pad
  const bandTop = Math.max(0, ch - bandH)

  // Gradient fade above the band + solid band behind text for legibility.
  const gradTop = Math.max(0, bandTop - Math.round(fs * 3.2))
  if (bandTop > gradTop) {
    const g = ctx.createLinearGradient(0, gradTop, 0, bandTop)
    g.addColorStop(0, 'rgba(5,14,9,0)')
    g.addColorStop(1, 'rgba(5,14,9,0.86)')
    ctx.fillStyle = g
    ctx.fillRect(0, gradTop, cw, bandTop - gradTop)
  }
  ctx.fillStyle = 'rgba(5,14,9,0.86)'
  ctx.fillRect(0, bandTop, cw, ch - bandTop)

  // Top-left "GEO-TAGGED" pill.
  const pillFont = `700 ${Math.round(fs * 0.68)}px ${SANS}`
  const pillText = 'WARDHUB · GEO-TAGGED · WARD 41'
  ctx.font = pillFont
  const pillPadX = Math.round(fs * 0.62)
  const pillH = Math.round(fs * 1.55)
  const pillW = Math.min(maxW, Math.round(ctx.measureText(pillText).width + pillPadX * 2))
  const px = pad
  const py = pad
  if (py + pillH < bandTop - fs) {
    ctx.fillStyle = 'rgba(5,14,9,0.62)'
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath()
      ctx.roundRect(px, py, pillW, pillH, pillH / 2)
      ctx.fill()
    } else {
      ctx.fillRect(px, py, pillW, pillH)
    }
    ctx.fillStyle = '#34d399'
    ctx.beginPath()
    ctx.arc(px + Math.round(pillH * 0.5), py + Math.round(pillH * 0.5), Math.max(2, Math.round(fs * 0.16)), 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.fillText(pillText, px + Math.round(pillH * 0.78), py + Math.round(pillH * 0.5) + 1)
  }

  // Band text.
  let y = bandTop + pad
  const barW = Math.max(3, Math.round(fs * 0.2))
  ctx.fillStyle = '#34d399'
  ctx.fillRect(pad, y + Math.round(brandH * 0.2), barW, Math.round(brandH * 0.62))
  ctx.textBaseline = 'alphabetic'
  ctx.font = brandFont
  ctx.fillStyle = '#ffffff'
  ctx.fillText(`WardHub · Ward ${WARD.number}, ${WARD.name}`, pad + barW + Math.round(fs * 0.4), y + Math.round(brandH * 0.76))
  y += brandH

  ctx.font = boldFont
  ctx.fillStyle = 'rgba(255,255,255,0.97)'
  const coords = `${info.lat.toFixed(5)}, ${info.lng.toFixed(5)}${info.accuracy ? ` (±${Math.round(info.accuracy)} m)` : ''} · ${info.gpsLabel}`
  ctx.fillText(coords, pad, y + Math.round(lh * 0.78), maxW)
  y += lh

  ctx.font = addrFont
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  for (const line of addrLines) {
    ctx.fillText(line, pad, y + Math.round(lh * 0.76), maxW)
    y += lh
  }

  ctx.font = smallFont
  ctx.fillStyle = 'rgba(255,255,255,0.74)'
  ctx.fillText(`${formatISTCompact(info.takenAt)} · Ward ${WARD.number}, ${WARD.city} ${WARD.pincode}`, pad, y + Math.round(smallH * 0.8), maxW)

  // Encode as JPEG, stepping quality down until it fits comfortably under 1.8 MB
  // (keeps it under CLEARIT's 2 MB limit and quick to upload on mobile data).
  const MAX_BYTES = 1_800_000
  for (const q of [0.86, 0.78, 0.7, 0.62, 0.54, 0.46, 0.4]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', q))
    if (!blob) continue
    if (blob.size <= MAX_BYTES || q === 0.4) {
      if (blob.size > 6 * 1024 * 1024) throw new Error('The photo is still too large after compression. Try a different photo.')
      return { blob, width: cw, height: ch }
    }
  }
  throw new Error('Could not prepare the photo for upload.')
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

/* ------------------------------ component ------------------------------ */

export default function ReportForm() {
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>('idle')
  const [statusText, setStatusText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [geotag, setGeotag] = useState<Geotag | null>(null)
  const [botAvailable, setBotAvailable] = useState<boolean | null>(null)

  const [category, setCategory] = useState<string>('')
  const [description, setDescription] = useState('')
  const [landmark, setLandmark] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [isPublic, setIsPublic] = useState(true)
  const [clearit, setClearit] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const jobRef = useRef(0)
  const lastFileRef = useRef<File | null>(null)
  const geotagRef = useRef<Geotag | null>(null)
  const detailsRef = useRef<HTMLDivElement>(null)
  geotagRef.current = geotag

  // Revoke the preview URL when leaving.
  useEffect(() => {
    return () => {
      if (geotagRef.current?.previewUrl) URL.revokeObjectURL(geotagRef.current.previewUrl)
    }
  }, [])

  // Prefill reporter details remembered on this device, and check bot status.
  useEffect(() => {
    try {
      const p = localStorage.getItem('wh-phone')
      const n = localStorage.getItem('wh-name')
      if (p) setPhone(p)
      if (n) setName(n)
    } catch {
      // ignore
    }
    let alive = true
    fetch('/api/bot/status')
      .then((r) => r.json())
      .then((d: { available?: boolean }) => {
        if (alive) setBotAvailable(!!d.available)
      })
      .catch(() => {
        if (alive) setBotAvailable(null)
      })
    return () => {
      alive = false
    }
  }, [])

  const replaceGeotag = useCallback((next: Geotag | null) => {
    const prev = geotagRef.current
    if (prev?.previewUrl && prev.previewUrl !== next?.previewUrl) URL.revokeObjectURL(prev.previewUrl)
    setGeotag(next)
    geotagRef.current = next
  }, [])

  const processFile = useCallback(
    async (file: File) => {
      const job = ++jobRef.current
      const stale = () => job !== jobRef.current
      setError(null)
      setFormError(null)
      if (!file.type.startsWith('image/')) {
        setError('Please choose a photo (JPEG, PNG, HEIC or WebP).')
        setPhase(geotagRef.current ? 'ready' : 'idle')
        return
      }
      if (file.size > 30 * 1024 * 1024) {
        setError('That photo is larger than 30 MB. Please pick a smaller one.')
        setPhase(geotagRef.current ? 'ready' : 'idle')
        return
      }
      lastFileRef.current = file
      setPhase('processing')
      setStatusText('Reading photo & GPS metadata…')

      const exif = await readExif(file)
      if (stale()) return

      let lat: number | null = null
      let lng: number | null = null
      let accuracy: number | null = null
      let gpsSource: 'exif' | 'live' = 'exif'

      if (exif.lat != null && exif.lng != null && inBengaluru(exif.lat, exif.lng)) {
        lat = exif.lat
        lng = exif.lng
        gpsSource = 'exif'
      } else {
        setStatusText('No GPS in the photo — getting your live location…')
        try {
          const pos = await getLivePosition()
          if (stale()) return
          lat = pos.coords.latitude
          lng = pos.coords.longitude
          accuracy = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null
          gpsSource = 'live'
        } catch (e) {
          if (stale()) return
          setError(
            `${(e as Error).message} A geotagged photo needs a GPS location — turn on location access (or use a photo whose camera recorded GPS) and try again.`,
          )
          setPhase(geotagRef.current ? 'ready' : 'idle')
          return
        }
      }

      if (lat == null || lng == null || !inBengaluru(lat, lng)) {
        setError('This photo was taken outside Bengaluru. WardHub only accepts reports for Ward 41 (V.V. Puram) and the rest of the city.')
        setPhase(geotagRef.current ? 'ready' : 'idle')
        return
      }

      setStatusText('Looking up the address…')
      let address = ''
      let fullAddress = ''
      try {
        const res = await fetch(`/api/geocode?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`)
        if (res.ok) {
          const geo = (await res.json()) as { shortAddress?: string; displayName?: string }
          address = geo.shortAddress || geo.displayName || ''
          fullAddress = geo.displayName || ''
        }
      } catch {
        // Address is optional — coordinates still go in the watermark.
      }
      if (stale()) return

      setStatusText('Watermarking photo with location & time…')
      try {
        const decoded = await decodeImage(file)
        if (stale()) return
        const takenAt = exif.takenAt ?? new Date()
        const rendered = await renderWatermarked(decoded.source, decoded.width, decoded.height, {
          lat,
          lng,
          accuracy,
          gpsLabel: gpsSource === 'exif' ? 'GPS from photo' : 'Live GPS',
          address,
          takenAt,
        })
        if (stale()) return
        const previewUrl = URL.createObjectURL(rendered.blob)
        replaceGeotag({
          blob: rendered.blob,
          previewUrl,
          lat,
          lng,
          accuracy,
          gpsSource,
          address,
          fullAddress,
          takenAt,
          width: rendered.width,
          height: rendered.height,
          size: rendered.blob.size,
        })
        setPhase('ready')
        setStatusText('')
      } catch (e) {
        if (stale()) return
        setError(`Couldn't process that image (${(e as Error).message}). Try a JPEG or PNG photo from your camera or gallery.`)
        setPhase(geotagRef.current ? 'ready' : 'idle')
      }
    },
    [replaceGeotag],
  )

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void processFile(file)
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) void processFile(file)
  }

  function clearPhoto() {
    jobRef.current++
    lastFileRef.current = null
    replaceGeotag(null)
    setPhase('idle')
    setError(null)
    setStatusText('')
  }

  function retryWithLastFile() {
    if (lastFileRef.current) void processFile(lastFileRef.current)
  }

  function goToDetails() {
    if (!geotag) return
    setPhase('details')
    setFormError(null)
    setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    if (!geotag) {
      setFormError('Add a geotagged photo first.')
      setPhase(geotagRef.current ? 'ready' : 'idle')
      return
    }
    if (!category) {
      setFormError('Pick the type of issue.')
      return
    }
    if (description.trim().length < 5) {
      setFormError('Describe the issue in a few words (at least 5 characters).')
      return
    }
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10 || digits.length > 13) {
      setFormError('Enter a valid 10-digit mobile number — the BBMP bot asks for it.')
      return
    }
    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('photo', new File([geotag.blob], `wardhub-${Date.now()}.jpg`, { type: 'image/jpeg' }))
      fd.append('category', category)
      fd.append('description', description.trim())
      fd.append('landmark', landmark.trim())
      fd.append('reporterName', name.trim())
      fd.append('reporterPhone', phone.trim())
      fd.append('lat', geotag.lat.toFixed(6))
      fd.append('lng', geotag.lng.toFixed(6))
      if (geotag.accuracy != null) fd.append('accuracy', String(geotag.accuracy))
      fd.append('address', geotag.address || geotag.fullAddress || '')
      fd.append('isPublic', isPublic ? 'true' : 'false')
      fd.append('clearitRequested', clearit ? 'true' : 'false')

      const res = await fetch('/api/reports', { method: 'POST', body: fd })
      const data = (await res.json().catch(() => ({}))) as { report?: { id: string }; error?: string }
      if (!res.ok || !data.report?.id) {
        throw new Error(data.error || `Submission failed (${res.status}). Please try again.`)
      }
      try {
        localStorage.setItem('wh-phone', phone.trim())
        if (name.trim()) localStorage.setItem('wh-name', name.trim())
      } catch {
        // ignore
      }
      router.push(`/tracker/${data.report.id}?new=1`)
    } catch (err) {
      setFormError((err as Error).message || 'Something went wrong. Please try again.')
      setSubmitting(false)
    }
  }

  const stepIndex = phase === 'details' ? 2 : phase === 'ready' || phase === 'processing' ? 1 : 1

  return (
    <div className="wrap-x pb-10 pt-8 md:pt-12">
      {/* Header */}
      <div className="mx-auto max-w-2xl text-center">
        <span className="kicker"><Camera size={14} /> Report an issue · Ward {WARD.number}</span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Snap it. Geotag it. Send it.</h1>
        <p className="mt-3 text-[0.98rem] leading-relaxed text-muted">
          Your photo gets a location and time watermark on your device, then goes to the official BBMP / BSWML WhatsApp chatbot
          {botAvailable ? ' automatically' : ''} — and shows up in the public tracker.
        </p>
      </div>

      {/* Stepper */}
      <ol className="mx-auto mt-7 flex max-w-md items-center gap-2" aria-label="Report steps">
        {[
          { n: 1, label: 'Photo & location' },
          { n: 2, label: 'Details' },
          { n: 3, label: 'Sent to BBMP' },
        ].map((s, i) => {
          const done = s.n === 1 && stepIndex > 1
          const active = s.n === stepIndex
          return (
            <li key={s.n} className="flex flex-1 items-center gap-2">
              <span
                aria-current={active ? 'step' : undefined}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  active
                    ? 'bg-[var(--brand)] text-[var(--on-brand)] shadow-[0_0_0_4px_var(--brand-soft)]'
                    : done
                      ? 'bg-[var(--brand-soft)] text-[var(--brand-strong)]'
                      : 'bg-[var(--surface-2)] text-muted ring-1 ring-[var(--line)]'
                }`}
              >
                {done ? <Check size={15} /> : s.n}
              </span>
              <span className={`hidden text-xs font-semibold sm:block ${active ? 'text-ink' : 'text-muted'}`}>{s.label}</span>
              {i < 2 && <span className="ml-auto h-px flex-1 bg-[var(--line)]" aria-hidden="true" />}
            </li>
          )
        })}
      </ol>

      <div className="mx-auto mt-7 grid max-w-5xl gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        {/* ------------------------------ Step 1: photo ------------------------------ */}
        <section className="card overflow-hidden">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--brand)] text-xs font-bold text-[var(--on-brand)]">1</span>
              Photo &amp; location
            </h2>
            <p className="mt-1 text-sm text-muted">A clear photo of the garbage, taken on the spot works best.</p>
          </div>

          <div className="p-5 sm:p-6">
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={onPick} aria-label="Take a photo with the camera" />
            <input ref={galleryRef} type="file" accept="image/*" className="sr-only" onChange={onPick} aria-label="Upload a photo from your device" />

            {/* Idle / error with no photo */}
            {!geotag && phase !== 'processing' && (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
                className="rounded-2xl border-2 border-dashed border-[var(--line-strong)] bg-[var(--surface-2)] px-5 py-8 text-center"
              >
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                  <Camera size={30} />
                </span>
                <h3 className="mt-4 text-lg font-bold">Take or choose a photo</h3>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
                  The camera records your live GPS; uploaded photos use their built-in EXIF GPS.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button type="button" className="btn btn-primary" onClick={() => cameraRef.current?.click()}>
                    <Camera size={17} /> Take photo
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => galleryRef.current?.click()}>
                    <ImageIcon size={17} /> Upload photo
                  </button>
                </div>
                <p className="mt-4 text-xs text-muted">On a computer you can also drag &amp; drop an image here.</p>
              </div>
            )}

            {/* Processing */}
            {phase === 'processing' && (
              <div className="relative overflow-hidden rounded-2xl border border-line bg-[var(--surface-2)] px-5 py-12 text-center" aria-live="polite">
                <Loader2 size={34} className="spin mx-auto text-[var(--brand-strong)]" />
                <p className="mt-4 text-sm font-semibold">{statusText || 'Processing photo…'}</p>
                <p className="mt-1 text-xs text-muted">Everything happens on your device except the address lookup.</p>
                <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-transparent via-[color-mix(in_srgb,var(--brand)_14%,transparent)] to-transparent" aria-hidden="true" />
              </div>
            )}

            {/* Ready preview */}
            {geotag && phase !== 'processing' && (
              <div>
                <div className="overflow-hidden rounded-2xl border border-line bg-black shadow-[var(--shadow)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={geotag.previewUrl} alt="Your photo with the WardHub location and time watermark burned in" className="max-h-[26rem] w-full object-contain" />
                </div>

                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  <div className="flex items-start gap-2.5 rounded-xl border border-line bg-[var(--surface-2)] p-3">
                    <MapPin size={16} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wide text-muted">Location</div>
                      <div className="font-mono text-[0.82rem] font-semibold">
                        {geotag.lat.toFixed(5)}, {geotag.lng.toFixed(5)}
                        {geotag.accuracy != null && <span className="font-sans font-normal text-muted"> ±{geotag.accuracy} m</span>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`chip ${geotag.gpsSource === 'exif' ? 'chip-info' : 'chip-brand'} !py-0 !text-[0.66rem]`}>
                          <Crosshair size={11} /> {geotag.gpsSource === 'exif' ? 'GPS from photo (EXIF)' : 'Live GPS'}
                        </span>
                        {mapLink(geotag.lat, geotag.lng) && (
                          <a href={mapLink(geotag.lat, geotag.lng)!} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[var(--brand-strong)] underline decoration-[var(--line-strong)] underline-offset-2">
                            Open map
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-xl border border-line bg-[var(--surface-2)] p-3">
                    <Info size={16} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wide text-muted">Address &amp; time</div>
                      <div className="text-[0.84rem] font-medium leading-snug">{geotag.address || <span className="text-muted">Address not found — your landmark helps</span>}</div>
                      <div className="mt-1 text-xs text-muted">{formatIST(geotag.takenAt)} · {formatBytes(geotag.size)} · {geotag.width}×{geotag.height}</div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => cameraRef.current?.click()}>
                    <Camera size={15} /> Retake
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => galleryRef.current?.click()}>
                    <RefreshCw size={15} /> Change photo
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm !text-[var(--danger)]" onClick={clearPhoto}>
                    <Trash2 size={15} /> Remove
                  </button>
                </div>
              </div>
            )}

            {/* Error */}
            {error && (
              <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] p-3.5 text-sm text-[var(--danger)]">
                <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold leading-snug">{error}</p>
                  {lastFileRef.current && (
                    <button type="button" className="btn btn-outline btn-sm mt-2.5" onClick={retryWithLastFile}>
                      <RefreshCw size={14} /> Try again
                    </button>
                  )}
                </div>
              </div>
            )}

            {geotag && phase !== 'processing' && (
              <div className="mt-5 flex justify-end">
                <button type="button" className="btn btn-primary" onClick={goToDetails}>
                  Continue to details <ArrowRight size={16} />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ------------------------------ Side column ------------------------------ */}
        <aside className="flex flex-col gap-5">
          <div className="card p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold"><ShieldCheck size={17} className="text-[var(--brand-strong)]" /> What happens to your photo</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-muted">
              <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" /><span><strong className="font-semibold text-ink">Watermarked on your device.</strong> We burn the map coordinates, address and IST time into the image itself.</span></li>
              <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" /><span><strong className="font-semibold text-ink">Sent to the official chatbot.</strong> The linked WhatsApp bot sends it to {OFFICIAL.waNumberDisplay} and follows its prompts.</span></li>
              <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" /><span><strong className="font-semibold text-ink">Your number stays private.</strong> It is only used in the complaint, never shown on the public tracker.</span></li>
            </ul>
          </div>

          <div className={`card p-5 ${botAvailable === false ? '!border-[color-mix(in_srgb,var(--warn)_40%,transparent)]' : ''}`}>
            <h2 className="flex items-center gap-2 text-sm font-bold">
              {botAvailable ? <Wifi size={17} className="text-[var(--ok)]" /> : <WifiOff size={17} className="text-[var(--warn)]" />}
              WhatsApp bot
            </h2>
            {botAvailable === null && <p className="mt-2 text-sm text-muted">Checking whether the auto-send bot is online…</p>}
            {botAvailable === true && (
              <p className="mt-2 text-sm leading-relaxed text-muted">
                <strong className="font-semibold text-ink">Online.</strong> Reports are submitted automatically through the linked WhatsApp number — usually within a minute.
              </p>
            )}
            {botAvailable === false && (
              <p className="mt-2 text-sm leading-relaxed text-muted">
                <strong className="font-semibold text-ink">Not linked right now.</strong> You can still file the report — it will be queued, and the tracker gives you a
                one-tap <em>Share to WhatsApp</em> button so you can send the geotagged photo and details yourself.
              </p>
            )}
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-[var(--surface-2)] p-2.5 text-xs text-muted">
              <Info size={14} className="mt-0.5 shrink-0" />
              <span>The chatbot&apos;s exact wording can change. WardHub reacts to photo / location / phone prompts and flags anything unusual for a human.</span>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="text-sm font-bold">Prefer to do it yourself?</h2>
            <p className="mt-2 text-sm text-muted">You can always message the BBMP chatbot directly on WhatsApp or call the helpline.</p>
            <div className="mt-3 flex flex-col gap-2">
              <a className="btn btn-outline btn-sm !justify-start" href={`https://wa.me/919448197197?text=${encodeURIComponent('Hi')}`} target="_blank" rel="noopener noreferrer">
                Open WhatsApp chat with {OFFICIAL.waNumberDisplay}
              </a>
              <a className="btn btn-outline btn-sm !justify-start" href={`tel:${OFFICIAL.helpline}`}>
                Call BBMP helpline {OFFICIAL.helpline}
              </a>
            </div>
          </div>
        </aside>
      </div>

      {/* ------------------------------ Step 2: details ------------------------------ */}
      {phase === 'details' && geotag && (
        <section ref={detailsRef} className="mx-auto mt-8 max-w-5xl scroll-mt-24">
          <form onSubmit={submit} className="card overflow-hidden" noValidate>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--brand)] text-xs font-bold text-[var(--on-brand)]">2</span>
                  Tell us what&apos;s wrong
                </h2>
                <p className="mt-1 text-sm text-muted">This text goes into your complaint along with the geotagged photo.</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setPhase('ready')
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              >
                <ArrowLeft size={15} /> Back to photo
              </button>
            </div>

            <div className="grid gap-7 p-5 sm:p-6 lg:grid-cols-[1fr_18rem]">
              <div className="space-y-5">
                {/* Category */}
                <fieldset>
                  <legend className="label">What kind of issue is it? <span className="text-[var(--danger)]">*</span></legend>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {CATEGORIES.map((c) => {
                      const on = category === c.id
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setCategory(c.id)}
                          className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                            on ? 'border-[var(--brand)] bg-[var(--brand-soft)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_16%,transparent)]' : 'border-line bg-[var(--surface)] hover:border-[var(--line-strong)]'
                          }`}
                        >
                          <span className="text-xl leading-none" aria-hidden="true">{c.emoji}</span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold leading-snug">{c.label}</span>
                            <span className="mt-0.5 block text-xs leading-snug text-muted">{c.hint}</span>
                          </span>
                          {on && <CheckCircle2 size={17} className="ml-auto mt-0.5 shrink-0 text-[var(--brand-strong)]" />}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>

                <div>
                  <label className="label" htmlFor="desc">Describe the issue <span className="text-[var(--danger)]">*</span></label>
                  <textarea
                    id="desc"
                    className="textarea"
                    maxLength={1000}
                    required
                    placeholder="e.g. Garbage bin near the park gate has been overflowing for three days and stray dogs are scattering it."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                  <div className="hint flex justify-between"><span>Mention how long it&apos;s been like this and anything a crew should know.</span><span className="tabular-nums">{description.length}/1000</span></div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="landmark">Nearest landmark <span className="font-normal text-muted">(optional)</span></label>
                    <input id="landmark" className="input" maxLength={200} placeholder="e.g. Opposite Gandhi Bazaar park gate" value={landmark} onChange={(e) => setLandmark(e.target.value)} />
                  </div>
                  <div>
                    <label className="label" htmlFor="name">Your name <span className="font-normal text-muted">(optional)</span></label>
                    <input id="name" className="input" maxLength={80} autoComplete="name" placeholder="e.g. Asha" value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="phone">Mobile number <span className="text-[var(--danger)]">*</span></label>
                  <input
                    id="phone"
                    className="input"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    required
                    maxLength={16}
                    placeholder="10-digit mobile number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <div className="hint">The BBMP WhatsApp bot asks for a phone number as the last step — this is the number it will receive. Saved on this device for next time; never shown publicly.</div>
                </div>

                <div className="space-y-3 rounded-2xl border border-line bg-[var(--surface-2)] p-4">
                  <label className="flex cursor-pointer items-start gap-3 text-sm">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--brand)]" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
                    <span>
                      <span className="font-semibold">Show on the public Ward 41 tracker</span>
                      <span className="block text-xs leading-snug text-muted">Neighbours can see the photo, status and complaint number and add “I see this too”. Your name and phone are never shown.</span>
                    </span>
                  </label>
                  <div className="h-px bg-[var(--line)]" />
                  <label className="flex cursor-pointer items-start gap-3 text-sm">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--brand)]" checked={clearit} onChange={(e) => setClearit(e.target.checked)} />
                    <span>
                      <span className="font-semibold">Also file on the BSWML CLEARIT portal <span className="chip chip-accent ml-1 !py-0 !text-[0.64rem]">Optional</span></span>
                      <span className="block text-xs leading-snug text-muted">
                        Fills CLEARIT&apos;s public citizen form automatically with the pin, address and photo (≤ 2 MB) and records the <span className="font-mono">PSA-…</span> request number. This is an unofficial integration and can break if the portal changes. Off by default.
                      </span>
                    </span>
                  </label>
                </div>

                {formError && (
                  <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] p-3.5 text-sm text-[var(--danger)]">
                    <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                    <span className="font-semibold leading-snug">{formError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                    {submitting ? <Loader2 size={19} className="spin" /> : <Send size={18} />}
                    {submitting ? 'Submitting report…' : 'Send to BBMP WhatsApp'}
                  </button>
                  <p className="max-w-xs text-xs leading-snug text-muted">
                    By submitting you agree to send these details (including your phone number) to BBMP&apos;s WhatsApp chatbot. Don&apos;t include personal info in the photo.
                  </p>
                </div>
              </div>

              {/* Summary column */}
              <aside className="lg:sticky lg:top-24 lg:self-start">
                <div className="overflow-hidden rounded-2xl border border-line bg-[var(--surface-2)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={geotag.previewUrl} alt="Geotagged photo preview" className="aspect-[4/3] w-full object-cover" />
                  <div className="space-y-2 p-4 text-xs">
                    <div className="font-bold uppercase tracking-wide text-muted">Your report</div>
                    <div className="flex gap-2"><MapPin size={14} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" /><span className="font-mono font-semibold">{geotag.lat.toFixed(5)}, {geotag.lng.toFixed(5)}</span></div>
                    <div className="text-muted">{geotag.address || `Ward ${WARD.number}, ${WARD.name}, Bengaluru`}</div>
                    <div className="text-muted">{formatIST(geotag.takenAt)}</div>
                    <div className="pt-1">
                      <span className="chip chip-brand">{geotag.gpsSource === 'exif' ? 'EXIF GPS' : 'Live GPS'}</span>{' '}
                      <span className="chip">{formatBytes(geotag.size)}</span>
                    </div>
                  </div>
                </div>
                <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[var(--brand-strong)]" />
                  After submission you&apos;ll get a live tracker page showing each step: photo sent → location sent → complaint registered.
                </p>
                <button type="button" className="btn btn-outline btn-sm mt-3 w-full" onClick={() => galleryRef.current?.click()}>
                  <Upload size={14} /> Use a different photo
                </button>
              </aside>
            </div>
          </form>
        </section>
      )}
    </div>
  )
}
