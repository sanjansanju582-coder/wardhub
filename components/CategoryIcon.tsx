import { BrickWall, Droplets, FileText, MapPin, PawPrint, Trash2, type LucideIcon } from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  overflowing_bin: Trash2,
  blackspot: MapPin,
  construction_debris: BrickWall,
  dead_animal: PawPrint,
  open_drain: Droplets,
  other: FileText,
}

export default function CategoryIcon({ id, size = 16, className = '' }: { id: string; size?: number; className?: string }) {
  const Icon = ICONS[id] ?? FileText
  return <Icon size={size} className={`shrink-0 ${className}`} aria-hidden="true" />
}
