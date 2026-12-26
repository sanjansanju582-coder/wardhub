import fs from 'node:fs/promises'
import path from 'node:path'
import { get, put } from '@vercel/blob'

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

const DATA_DIR = process.env.WARDHUB_DATA_DIR || path.join(process.cwd(), 'data')
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')

/**
 * Photos live in the local data/uploads folder during local development, and in a
 * private Vercel Blob store when one is connected to the project.
 */
export function usingPhotoBlob(): boolean {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN)
}

export function photoMime(filename: string): string {
  const ext = path.basename(filename).split('.').pop()?.toLowerCase() || ''
  return MIME[ext] || 'application/octet-stream'
}

function blobPathname(filename: string): string {
  return `reports/${path.basename(filename)}`
}

export async function savePhoto(filename: string, data: Buffer, contentType = photoMime(filename)): Promise<void> {
  const base = path.basename(filename)
  if (usingPhotoBlob()) {
    await put(blobPathname(base), data, {
      access: 'private',
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
    })
    return
  }
  await fs.mkdir(UPLOAD_DIR, { recursive: true })
  await fs.writeFile(path.join(UPLOAD_DIR, base), data)
}

export async function loadPhoto(filename: string): Promise<{ data: Uint8Array; contentType: string } | null> {
  const base = path.basename(filename)
  if (usingPhotoBlob()) {
    const result = await get(blobPathname(base), { access: 'private' })
    if (!result || result.statusCode !== 200 || !result.stream) return null
    const data = new Uint8Array(await new Response(result.stream).arrayBuffer())
    return { data, contentType: result.blob.contentType || photoMime(base) }
  }
  const file = path.join(UPLOAD_DIR, base)
  if (!file.startsWith(UPLOAD_DIR)) return null
  try {
    const buf = await fs.readFile(file)
    return { data: new Uint8Array(buf), contentType: photoMime(base) }
  } catch {
    return null
  }
}
