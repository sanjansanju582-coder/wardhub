/**
 * Sample data ported from the original WardHub demo. Everything here is
 * illustrative — it is clearly labelled as sample data in the UI.
 */

export interface SampleBin {
  n: string
  t: 'Wet' | 'Dry' | 'Plastic' | 'Mixed' | 'Hazardous'
  f: number
  r: number
}

export const INITIAL_BINS: SampleBin[] = [
  { n: '5th Cross Junction', t: 'Wet', f: 72, r: 1.6 },
  { n: 'Ward Park Gate', t: 'Dry', f: 41, r: 1 },
  { n: 'Market Road', t: 'Wet', f: 90, r: 2.2 },
  { n: '12th Main Corner', t: 'Plastic', f: 58, r: 1.2 },
  { n: 'Community Centre', t: 'Dry', f: 25, r: 0.8 },
  { n: 'Bus Stop, Kanakapura Rd', t: 'Mixed', f: 80, r: 1.9 },
  { n: 'Ward Office Lane', t: 'Hazardous', f: 33, r: 0.5 },
  { n: 'Temple Street', t: 'Wet', f: 66, r: 1.4 },
]

export const BIN_POS: [number, number][] = [
  [170, 110], [250, 195], [330, 90], [400, 160], [195, 275], [470, 235], [310, 305], [125, 200],
]

export interface SampleTruck {
  n: string
  id: string
  route: number[]
  i: number
  p: number
}

export const INITIAL_TRUCKS: SampleTruck[] = [
  { n: 'Wet waste truck', id: 'KA-01-AB-1234', route: [2, 0, 7], i: 0, p: 35 },
  { n: 'Dry & plastic truck', id: 'KA-01-CD-5678', route: [3, 1, 4], i: 0, p: 60 },
  { n: 'Mixed & hazardous van', id: 'KA-01-EF-9012', route: [5, 6], i: 0, p: 10 },
]

export const WEEK: { day: string; wet: number; dry: number; plastic: number }[] = [
  { day: 'Mon', wet: 1.2, dry: 0.8, plastic: 0.4 },
  { day: 'Tue', wet: 1.4, dry: 0.7, plastic: 0.5 },
  { day: 'Wed', wet: 1.1, dry: 0.9, plastic: 0.3 },
  { day: 'Thu', wet: 1.5, dry: 0.8, plastic: 0.6 },
  { day: 'Fri', wet: 1.3, dry: 1.0, plastic: 0.5 },
  { day: 'Sat', wet: 1.8, dry: 0.6, plastic: 0.7 },
  { day: 'Sun', wet: 0.9, dry: 0.4, plastic: 0.2 },
]

export const WEEK_COLORS = { wet: '#1f9d55', dry: '#2563eb', plastic: '#d99a00' } as const

export type BinStatusKey = 'ok' | 'filling' | 'full' | 'overflow'

export function binStatus(f: number): { key: BinStatusKey; label: string } {
  if (f < 60) return { key: 'ok', label: 'Normal' }
  if (f < 85) return { key: 'filling', label: 'Filling' }
  if (f < 95) return { key: 'full', label: 'Almost full' }
  return { key: 'overflow', label: 'Overflow risk' }
}

export function binColor(f: number): string {
  return { ok: '#1f9d55', filling: '#d99a00', full: '#e8590c', overflow: '#d62839' }[binStatus(f).key]
}

export interface DropPoint {
  n: string
  a: string
  k: string[]
  o: [number, number]
}

export const DROP_POINTS: DropPoint[] = [
  { n: 'Ward Park Dry Waste Centre', a: 'Ward Park, 4th Main', k: ['Dry', 'Plastic'], o: [7, 19] },
  { n: 'E-Waste Collection Hub', a: 'Community Centre, 12th Main', k: ['E-waste', 'Hazardous'], o: [10, 17] },
  { n: 'Wet Waste Composting Unit', a: 'Behind Market Road', k: ['Wet'], o: [6, 14] },
  { n: 'Battery & Bulb Drop Box', a: 'Ward Office Lane', k: ['Hazardous'], o: [9, 18] },
  { n: 'Plastic Recycling Point', a: 'Bus Stop, Kanakapura Rd', k: ['Plastic', 'Dry'], o: [8, 20] },
  { n: 'Textile & Reuse Corner', a: 'Temple Street', k: ['Textile', 'Dry'], o: [9, 17] },
]

export const DROP_POS: [number, number][] = [
  [225, 150], [375, 245], [290, 55], [440, 95], [505, 170], [155, 310],
]

export function isDropOpen(d: DropPoint, hour: number): boolean {
  return hour >= d.o[0] && hour < d.o[1]
}

export function dropHours(d: DropPoint): string {
  const fmt = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h >= 12 ? ' pm' : ' am'}`
  return `${fmt(d.o[0])} – ${fmt(d.o[1])}`
}

export interface QuizQuestion {
  emoji: string
  item: string
  answer: 'Wet' | 'Dry' | 'Hazardous'
  explain: string
}

export const QUIZ: QuizQuestion[] = [
  { emoji: '🍌', item: 'Banana peel', answer: 'Wet', explain: 'Food scraps are wet waste and can be composted.' },
  { emoji: '📰', item: 'Old newspaper', answer: 'Dry', explain: 'Clean paper is dry, recyclable waste.' },
  { emoji: '🔋', item: 'Used battery', answer: 'Hazardous', explain: 'Batteries must go to a hazardous or e-waste drop box.' },
  { emoji: '🧴', item: 'Plastic bottle', answer: 'Dry', explain: 'Empty, rinsed plastic goes in the dry recyclable bin.' },
  { emoji: '💡', item: 'Tube light', answer: 'Hazardous', explain: 'Tube lights contain mercury, so use a hazardous drop point.' },
  { emoji: '🥬', item: 'Vegetable scraps', answer: 'Wet', explain: 'Kitchen scraps are wet waste for composting.' },
]

/** Existing ward contacts from the original demo (illustrative — verify before relying on them). */
export const SAMPLE_CONTACTS = [
  { role: 'Chief Marshal Officer', name: 'Shashank R', phone: '9611924575' },
  { role: 'Marshal', name: 'Shreyank', phone: '8660257350' },
]

export const DEFAULT_REGISTRY: { w: string; p: string }[] = [{ w: 'Ward 41 — V.V. Puram', p: '8660257350' }]
