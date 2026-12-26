/**
 * Pure logic for driving the BBMP/BSWML waste-complaint WhatsApp chatbot
 * (+91 94481 97197). No I/O here so it can be unit-tested without WhatsApp.
 *
 * Observed/expected chatbot script (as reported by citizens, Dec 2026):
 *   citizen: "Hi"
 *   bot:     asks for a photo of the garbage
 *   citizen: [photo]
 *   bot:     asks for the location
 *   citizen: [location pin]
 *   bot:     asks for the phone number
 *   citizen: [phone number]
 *   bot:     confirms the complaint is registered (maybe with a complaint number)
 *
 * The real wording is undocumented and can change, so classification is
 * keyword/verb based and anything unrecognised goes to a human ("handoff").
 */
import type { FlowState } from './types'

export type Intent =
  | 'wants_photo'
  | 'wants_location'
  | 'wants_phone'
  | 'complaint_filed'
  | 'ack'
  | 'greeting'
  | 'unknown'

export interface Classification {
  /** Primary intent used by the state machine. */
  intent: Intent
  /** All request intents found, in the order they appear in the message. */
  intents: Intent[]
  /** Complaint/reference number if the message contains one. */
  complaintId: string | null
}

export type Action =
  | { type: 'send_image' }
  | { type: 'send_location' }
  | { type: 'send_phone' }
  | { type: 'wait' }
  | { type: 'done'; complaintId: string | null; reason: string }
  | { type: 'handoff'; reason: string }

export interface FlowCounters {
  photo: number
  location: number
  phone: number
}

export const MAX_RESENDS = 2

/* ------------------------------ complaint id ------------------------------ */

const ID_PATTERNS: RegExp[] = [
  // Explicit prefixed ids seen from BSWML's CLEARIT queue or older BBMP tools
  /\b(?:PSA|SWM|BBMP|GBA|CLEARIT|WM)[-\s]?(?:\d{2,4}[-\s]?)?\d{4,}\b/i,
  /\bPSA-\d{4}-\d+\b/i,
  // "Complaint number: ABC123" / "Complaint No is 12345678" / "Reference ID - XY-12345"
  /(?:complaint|request|reference|ref|ticket|grievance|registration)\s*(?:number|no\.?|id|#)\s*(?:is|:|is\s*:|-|–)?\s*([A-Z0-9][A-Z0-9/-]{2,})/i,
  // "registered with number 123456789" / "filed. Your id is 99887766"
  /(?:registered|filed|submitted|logged|received|generated|created)[^.\n]{0,50}?\b(?:number|no\.?|id|ref(?:erence)?)\s*(?:is|:|is\s*:|-|–)?\s*([A-Z0-9][A-Z0-9/-]{2,})/i,
]

const ID_STOPWORDS = new Set([
  'the', 'your', 'this', 'that', 'has', 'have', 'been', 'with', 'and', 'for', 'will', 'not', 'our', 'from', 'you',
])

export function extractComplaintId(text: string): string | null {
  if (!text) return null
  for (const re of ID_PATTERNS) {
    const m = text.match(re)
    if (m) {
      const raw = (m[1] ?? m[0]).trim().replace(/[.,;:]+$/, '')
      if (raw.length >= 4 && !ID_STOPWORDS.has(raw.toLowerCase())) return raw.toUpperCase()
    }
  }
  return null
}

/* ------------------------------ classification ------------------------------ */

const NOUNS: Record<'wants_photo' | 'wants_location' | 'wants_phone', RegExp> = {
  wants_photo: /\b(?:photo|photograph|picture|image|pic|snapshot|snap)\b/i,
  wants_location: /\b(?:location|latitude|longitude|gps|co-?ordinates?|map\s*pin|geo-?tag(?:ged)?\s*location)\b/i,
  wants_phone: /\b(?:phone|mobile|contact\s*number|contact\s*details|whatsapp\s*number|10[\s-]?digit|ten[\s-]?digit)\b/i,
}

const REQUEST_VERB = /\b(?:send|share|upload|provide|click|attach|post|forward|give|enter|confirm|pin|drop|reply\s+with|what(?:'s| is))\b/gi

const FILED_RE =
  /\b(?:complaint|request|grievance|issue)\b[^.\n]{0,60}\b(?:registered|filed|submitted|logged|received|created|recorded|forwarded|escalated)\b|\b(?:we\s+(?:have|'ve)\s+)?(?:received|registered|logged|recorded)\s+your\s+(?:complaint|request|grievance|issue)\b|\b(?:has|have)\s+been\s+(?:registered|filed|submitted|logged|forwarded|escalated)\b|\bwill\s+be\s+(?:resolved|attended|looked\s+into|addressed|cleared|taken\s+care)\b/i

const ACK_RE = /\b(?:thank|thanks|noted|acknowledge(?:d)?|our\s+team|concerned\s+(?:officer|department|authority|ward)|will\s+(?:get\s+back|look|check|forward|escalate|update)|working\s+on|escalated|forwarded|duly)\b/i

const GREETING_RE = /\b(?:hi|hello|hey|welcome|namaskara|namaste|vanakkam|greetings|good\s+(?:morning|afternoon|evening))\b/i

/** Find request intents in the order their request verbs appear in the message. */
function findRequestIntents(text: string): Intent[] {
  const found: { pos: number; intent: Intent }[] = []
  REQUEST_VERB.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = REQUEST_VERB.exec(text)) !== null) {
    const window = text.slice(m.index, m.index + 70)
    // "what is your phone number" - the noun comes after the verb, same window.
    // Order by where the noun appears, so "mobile number and location" prefers the phone.
    for (const intent of ['wants_photo', 'wants_location', 'wants_phone'] as const) {
      const n = NOUNS[intent].exec(window)
      if (n) found.push({ pos: m.index + n.index, intent })
    }
  }
  found.sort((a, b) => a.pos - b.pos)
  const out: Intent[] = []
  for (const f of found) if (!out.includes(f.intent)) out.push(f.intent)
  return out
}

export function classifyInbound(text: string): Classification {
  const raw = (text ?? '').trim()
  const complaintId = extractComplaintId(raw)

  // Registration confirmation wins over everything else.
  if (complaintId && /(?:complaint|request|reference|ticket|grievance|registered|filed|submitted|logged)/i.test(raw) && FILED_RE.test(raw)) {
    return { intent: 'complaint_filed', intents: ['complaint_filed'], complaintId }
  }
  if (FILED_RE.test(raw)) {
    return { intent: 'complaint_filed', intents: ['complaint_filed'], complaintId }
  }

  const req = findRequestIntents(raw)
  if (req.length) {
    return { intent: req[0], intents: req, complaintId }
  }

  // Short follow-ups without a verb, e.g. "Your location?" or "Photo please".
  if (raw.length <= 90 && !/thank/i.test(raw)) {
    for (const intent of ['wants_photo', 'wants_location', 'wants_phone'] as const) {
      if (NOUNS[intent].test(raw)) return { intent, intents: [intent], complaintId }
    }
  }

  if (ACK_RE.test(raw)) return { intent: 'ack', intents: ['ack'], complaintId }
  if (GREETING_RE.test(raw)) return { intent: 'greeting', intents: ['greeting'], complaintId }
  return { intent: 'unknown', intents: ['unknown'], complaintId }
}

/* ------------------------------ state machine ------------------------------ */

/**
 * Decide what to do after the bot sends `inbound` while we are at `flowState`.
 * `flowState` is the state *after* our last outbound message:
 *   starting    -> we sent "Hi", nothing else yet
 *   greeted     -> (legacy/alias) waiting for the first prompt
 *   photo_sent  -> we sent the geotagged photo
 *   location_sent -> we sent the location pin
 *   phone_sent  -> we sent the phone/contact message
 *   done / stuck -> terminal
 */
export function nextAction(
  flowState: FlowState,
  inbound: Classification,
  counters: FlowCounters = { photo: 0, location: 0, phone: 0 },
): Action {
  if (flowState === 'none' || flowState === 'done' || flowState === 'stuck') {
    return { type: 'wait' }
  }

  // If the bot gives a complaint number after we have sent at least the photo, we are done.
  if (inbound.complaintId && flowState !== 'starting' && flowState !== 'greeted') {
    return { type: 'done', complaintId: inbound.complaintId, reason: `BBMP complaint ${inbound.complaintId} registered` }
  }

  switch (inbound.intent) {
    case 'wants_photo': {
      const alreadySent = flowState === 'photo_sent' || flowState === 'location_sent' || flowState === 'phone_sent'
      if (alreadySent && counters.photo >= MAX_RESENDS) {
        return { type: 'handoff', reason: 'The BBMP bot keeps asking for the photo even after it was sent.' }
      }
      return { type: 'send_image' }
    }
    case 'wants_location': {
      if (flowState === 'starting' || flowState === 'greeted') {
        // The bot may ask for location before the photo; continue from the start of the flow.
        return { type: 'send_image' }
      }
      if (flowState === 'phone_sent' || flowState === 'location_sent') {
        if (counters.location >= MAX_RESENDS) {
          return { type: 'handoff', reason: 'The BBMP bot keeps asking for the location even after it was sent.' }
        }
      }
      return { type: 'send_location' }
    }
    case 'wants_phone': {
      if (flowState === 'starting' || flowState === 'greeted') {
        return { type: 'send_image' }
      }
      if (flowState === 'phone_sent') {
        if (counters.phone >= MAX_RESENDS) {
          return { type: 'handoff', reason: 'The BBMP bot keeps asking for the phone number even after it was sent.' }
        }
      }
      return { type: 'send_phone' }
    }
    case 'complaint_filed': {
      if (flowState === 'starting' || flowState === 'greeted') {
        return { type: 'handoff', reason: 'The BBMP bot said the complaint was registered before any details were sent.' }
      }
      return { type: 'done', complaintId: inbound.complaintId, reason: 'BBMP bot confirmed the complaint is registered' }
    }
    case 'ack':
    case 'greeting':
      return { type: 'wait' }
    default:
      return { type: 'handoff', reason: 'Unrecognised reply from the BBMP bot — a human needs to look at the chat.' }
  }
}

/** State to store after an action has been carried out. */
export function stateAfterAction(state: FlowState, action: Action): FlowState {
  switch (action.type) {
    case 'send_image':
      return 'photo_sent'
    case 'send_location':
      return 'location_sent'
    case 'send_phone':
      return 'phone_sent'
    case 'done':
      return 'done'
    case 'handoff':
      return 'stuck'
    default:
      return state
  }
}

/** Which counters to bump for resend limiting. */
export function bumpCounter(counters: FlowCounters, flowState: FlowState, action: Action): FlowCounters {
  const next = { ...counters }
  if (action.type === 'send_image' && (flowState === 'photo_sent' || flowState === 'location_sent' || flowState === 'phone_sent')) next.photo++
  if (action.type === 'send_location' && (flowState === 'location_sent' || flowState === 'phone_sent')) next.location++
  if (action.type === 'send_phone' && flowState === 'phone_sent') next.phone++
  return next
}

export const FLOW_STEP_LABELS: Record<FlowState, string> = {
  none: 'Waiting in queue',
  starting: 'Said Hi to the BBMP bot',
  greeted: 'Waiting for the BBMP bot',
  photo_sent: 'Geotagged photo sent',
  location_sent: 'Location pin sent',
  phone_sent: 'Contact details sent',
  done: 'Complaint registered',
  stuck: 'Needs a human',
}
