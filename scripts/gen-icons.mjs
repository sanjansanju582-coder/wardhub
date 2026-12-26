// Generates the PWA / favicon icons in public/icons from one vector source.
// Run with: npm run icons
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'public', 'icons')
await mkdir(outDir, { recursive: true })

// Leaf mark inside a green rounded square. `bleed` keeps the artwork inside the
// maskable safe zone for the maskable variant.
function svg({ bleed = false } = {}) {
  const inset = bleed ? 96 : 0
  const size = 512
  const art = bleed ? size - inset * 2 : size
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1a9a4b"/>
      <stop offset="1" stop-color="#0f6b33"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" fill="${bleed ? '#12813e' : 'url(#g)'}" rx="${bleed ? 0 : 112}"/>
  <g transform="translate(${inset} ${inset}) scale(${art / 40})">
    <path d="M20 30.5c-5.5 0-9.3-3.9-9.3-9.2 0-6.4 5-9.6 10.4-10.8 3.2-.7 5.6-1.5 7-3 .8 2.2 1.2 4.6 1.2 7 0 8.9-3.6 16-9.3 16Z" fill="#ffffff" opacity=".96"/>
    <path d="M13.5 27.5c3.4-5.2 7.4-8.4 12.8-10.6" stroke="#12813e" stroke-width="2.1" stroke-linecap="round" fill="none"/>
    <path d="M18.4 21.2c.5 2 1.2 4.1 2.2 6.1M22.4 18.9c.4 2.3 1.1 4.7 2.1 7" stroke="#12813e" stroke-width="1.8" stroke-linecap="round" fill="none"/>
  </g>
</svg>`
}

const outputs = [
  { file: 'icon-192.png', size: 192, opts: {} },
  { file: 'icon-512.png', size: 512, opts: {} },
  { file: 'icon-maskable-512.png', size: 512, opts: { bleed: true } },
  { file: 'apple-touch-icon.png', size: 180, opts: { square: true } },
  { file: 'favicon-32.png', size: 32, opts: {} },
]

for (const o of outputs) {
  const src = Buffer.from(svg(o.opts))
  const img = sharp(src).resize(o.size, o.size)
  if (o.opts.square) {
    // Apple applies its own rounding; a full-bleed square avoids dark corners.
    const squareSvg = Buffer.from(
      svg({ bleed: true })
        .replace('fill="#12813e" rx="0"', 'fill="url(#g)"'),
    )
    await sharp(squareSvg).resize(o.size, o.size).png().toFile(path.join(outDir, o.file))
  } else {
    await img.png().toFile(path.join(outDir, o.file))
  }
  console.log(`wrote public/icons/${o.file}`)
}

// app icon for Next.js metadata (served at /icon.png)
await sharp(Buffer.from(svg({}))).resize(64, 64).png().toFile(path.join(root, 'app', 'icon.png'))
console.log('wrote app/icon.png')
