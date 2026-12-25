export const WARD = {
  number: 41,
  name: 'V.V. Puram',
  zone: 'Gandhinagara',
  corporation: 'Bengaluru Central City Corporation (GBA)',
  constituency: 'Chickpet',
  pincode: '560004',
  city: 'Bengaluru',
} as const

export const OFFICIAL = {
  waNumberDisplay: '+91 94481 97197',
  helpline: '1533',
  clearitUrl: 'https://bswmlclearit.com/citizen',
  clearitTrackerUrl: 'https://bswmlclearit.com/citizenrequests',
  sahaayaUrl: 'https://nammabengaluru.org.in/',
  bbmpUrl: 'https://www.bbmp.gov.in',
  ipgrsUrl: 'https://ipgrs.karnataka.gov.in',
} as const

export type ReportStatus =
  | 'queued'
  | 'sending'
  | 'submitted'
  | 'needs_attention'
  | 'failed'
  | 'resolved'
  | 'cancelled'

export type FlowState =
  | 'none'
  | 'starting'
  | 'greeted'
  | 'photo_sent'
  | 'location_sent'
  | 'phone_sent'
  | 'done'
  | 'stuck'

export interface ReportInput {
  category: string
  description: string
  landmark?: string
  reporterName?: string
  reporterPhone?: string
  lat: number | null
  lng: number | null
  accuracy?: number | null
  address?: string
  isPublic?: boolean
  clearitRequested?: boolean
}

export interface Report {
  id: string
  created_at: string
  updated_at: string
  category: string
  description: string
  landmark: string | null
  ward: number
  reporter_name: string | null
  reporter_phone: string | null
  /** reporter phone is never returned by public endpoints */
  reporter_phone_hidden?: number
  lat: number | null
  lng: number | null
  accuracy: number | null
  address: string | null
  photo_file: string
  status: ReportStatus
  status_detail: string | null
  complaint_id: string | null
  flow_state: FlowState
  flow_updated_at: string | null
  stage: number
  votes: number
  is_public: number
  clearit_requested: number
  clearit_request_id: string | null
  clearit_status: string | null
  last_error: string | null
  received_at: string | null
}

export interface ReportEvent {
  id: number
  report_id: string
  at: string
  kind: 'created' | 'status' | 'whatsapp' | 'clearit' | 'officer' | 'vote'
  message: string
}

export interface WaMessage {
  id: number
  at: string
  direction: 'in' | 'out'
  chat_jid: string
  text: string
  msg_type: string
  report_id: string | null
  raw: string | null
}

export type BotCommandType = 'pair' | 'logout' | 'reconnect' | 'reply' | 'retry'

export interface BotCommand {
  id: number
  created_at: string
  type: BotCommandType
  payload: string | null
  status: 'pending' | 'done' | 'error'
  result: string | null
  updated_at: string
}

export interface Stats {
  total: number
  submitted: number
  resolved: number
  pending: number
  needs_attention: number
  votes: number
}

/** Categories citizens can pick from. Order matters (shown in this order). */
export const CATEGORIES: { id: string; label: string; emoji: string; hint: string }[] = [
  { id: 'overflowing_bin', label: 'Overflowing bin / bulk garbage', emoji: '🗑️', hint: 'Garbage bin or pile not cleared' },
  { id: 'blackspot', label: 'Garbage blackspot', emoji: '📍', hint: 'Recurring open dumping spot' },
  { id: 'construction_debris', label: 'Construction debris', emoji: '🧱', hint: 'Malba / C&D waste dumped on road or vacant site' },
  { id: 'dead_animal', label: 'Dead animal', emoji: '🐾', hint: 'Animal carcass needing removal' },
  { id: 'open_drain', label: 'Open drain / sewage', emoji: '💧', hint: 'Blocked or overflowing drain' },
  { id: 'other', label: 'Other sanitation issue', emoji: '📝', hint: 'Anything else the ward should fix' },
]

export const STATUSES: ReportStatus[] = [
  'queued',
  'sending',
  'submitted',
  'needs_attention',
  'failed',
  'resolved',
  'cancelled',
]

export const STAGES = [
  { n: 1, label: 'Acknowledged by ward' },
  { n: 2, label: 'Crew dispatched' },
  { n: 3, label: 'Resolved & verified' },
] as const
