/**
 * WardHub WhatsApp worker.
 *
 * A separate Node process that links YOUR WhatsApp number as a companion device
 * (via an 8-character pairing code) and submits queued WardHub reports to the
 * official BBMP/BSWML waste-complaint chatbot (+91 94481 97197) by following
 * its prompts: "Hi" -> geotagged photo -> location pin -> phone number.
 *
 * It shares data/wardhub.db with the Next.js app, executes admin commands from
 * bot_commands, and logs every message in wa_messages for the admin console.
 *
 * Unofficial automation: keep one report at a time, respect the rate limits
 * and never use it for bulk messaging. Manual share / 1533 call fallbacks
 * always remain available in the UI.
 */
import './env'
import fs from 'node:fs'
import path from 'node:path'
import QRCode from 'qrcode'
import pino from 'pino'
import {
  makeWASocket,
  useMultiFileAuthState,
  makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion,
  normalizeMessageContent,
  getContentType,
  DisconnectReason,
  Browsers,
  type WAMessage,
  type WASocket,
} from 'baileys'
import type { ConnectionState } from 'baileys'
import { BOT_AUTH_DIR } from '../lib/db-local'
import {
  addEvent,
  claimNextClearitReport,
  claimNextQueuedReport,
  clearBotState,
  finishCommand,
  findRecentReportForComplaintId,
  getBotState,
  getReport,
  logWaMessage,
  markFailed,
  markNeedsAttention,
  markSubmitted,
  pendingCommands,
  recoverInterruptedReports,
  setBotState,
  setFlowState,
  updateReport,
  usingRemoteDb,
} from '../lib/db'
import { loadPhoto } from '../lib/photos'
import { classifyInbound, nextAction, bumpCounter, FLOW_STEP_LABELS, type Action, type FlowCounters } from '../lib/flow'
import { buildComplaintText, buildPhoneMessage, categoryLabel, WARD } from '../lib/format'
import type { BotCommand, FlowState, Report } from '../lib/types'
import { submitToClearit } from '../lib/clearit'

/* ------------------------------ config ------------------------------ */

const BBMP_DIGITS = (process.env.BBMP_WA_NUMBER || '919448197197').replace(/\D/g, '')
const BBMP_JID = `${BBMP_DIGITS}@s.whatsapp.net`
const BBMP_DISPLAY = `+${BBMP_DIGITS}`
const FLOW_TIMEOUT_MS = Number(process.env.FLOW_TIMEOUT_MS) || 180_000
const POLL_MS = Number(process.env.BOT_POLL_MS) || 2000
const MIN_GAP_MS = Number(process.env.MIN_SEND_GAP_MS) || 4000
const REPLY_BATCH_MS = 1500
const RECONNECT_MAX_MS = 30_000
const EMPTY_COUNTERS: FlowCounters = { photo: 0, location: 0, phone: 0 }

const logger = pino({ level: process.env.BOT_LOG_LEVEL || 'warn' })
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const nowIso = () => new Date().toISOString()

/* ------------------------------ runtime state ------------------------------ */

interface ActiveFlow {
  reportId: string
  counters: FlowCounters
}

let sock: WASocket | null = null
let connGen = 0
let reconnectAttempts = 0
let reconnectTimer: NodeJS.Timeout | null = null
let closing = false
let pairingPhone: string | null = null
let pairingInFlight = false
let lastOutboundAt = 0
let active: ActiveFlow | null = null
let pollBusy = false
let clearitRunning = false
let pendingBatch: string[] = []
let batchTimer: NodeJS.Timeout | null = null
let inboundChain: Promise<void> = Promise.resolve()
let pollTimer: NodeJS.Timeout | null = null
let heartbeatTimer: NodeJS.Timeout | null = null

/* ------------------------------ helpers ------------------------------ */

function logErr(...args: unknown[]) {
  console.error('[bot]', ...args)
}

async function isConnected(): Promise<boolean> {
  return !!sock && (await getBotState('status')) === 'connected'
}

async function setActive(reportId: string) {
  active = { reportId, counters: { ...EMPTY_COUNTERS } }
  await setBotState('active_report', reportId)
}

async function clearActive() {
  active = null
  await setBotState('active_report', null)
}

function clearAuthDir() {
  try {
    fs.rmSync(BOT_AUTH_DIR, { recursive: true, force: true })
  } catch {
    // best effort
  }
  fs.mkdirSync(BOT_AUTH_DIR, { recursive: true })
}

function isBbmpChat(jid: string | null | undefined): boolean {
  if (!jid) return false
  return jid === BBMP_JID || jid.startsWith(`${BBMP_DIGITS}@`) || jid.startsWith(`${BBMP_DIGITS}:`)
}

/* ------------------------------ outbound ------------------------------ */

async function gap() {
  const wait = MIN_GAP_MS - (Date.now() - lastOutboundAt)
  if (wait > 0) await sleep(wait)
  lastOutboundAt = Date.now()
}

async function sendText(jid: string, text: string, reportId: string | null): Promise<string | null | undefined> {
  const s = sock
  if (!s) throw new Error('WhatsApp is not connected')
  await gap()
  const sent = await s.sendMessage(jid, { text })
  await logWaMessage({
    direction: 'out',
    chat_jid: jid,
    text,
    msg_type: 'text',
    report_id: reportId,
    raw: sent?.key?.id ? JSON.stringify({ id: sent.key.id }) : null,
  })
  return sent?.key?.id
}

async function sendImage(jid: string, data: Uint8Array, mimetype: string, fileName: string, caption: string, reportId: string | null): Promise<void> {
  const s = sock
  if (!s) throw new Error('WhatsApp is not connected')
  const buf = Buffer.from(data)
  await gap()
  const sent = await s.sendMessage(jid, { image: buf, caption, mimetype })
  await logWaMessage({
    direction: 'out',
    chat_jid: jid,
    text: caption,
    msg_type: 'image',
    report_id: reportId,
    raw: JSON.stringify({ id: sent?.key?.id ?? null, bytes: buf.length, file: fileName }),
  })
}

async function sendLocation(jid: string, lat: number, lng: number, name: string, address: string, reportId: string | null): Promise<void> {
  const s = sock
  if (!s) throw new Error('WhatsApp is not connected')
  await gap()
  const sent = await s.sendMessage(jid, {
    location: { degreesLatitude: lat, degreesLongitude: lng, name: name.slice(0, 120), address: address.slice(0, 200) },
  })
  await logWaMessage({
    direction: 'out',
    chat_jid: jid,
    text: `[live location pin] ${name} — ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    msg_type: 'location',
    report_id: reportId,
    raw: JSON.stringify({ id: sent?.key?.id ?? null, lat, lng }),
  })
}

/* ------------------------------ flow execution ------------------------------ */

async function executeAction(report: Report, action: Action): Promise<void> {
  const id = report.id
  switch (action.type) {
    case 'wait':
      // The bot is chatty (acks/greetings): reset the inactivity timer.
      await updateReport(id, { flow_updated_at: nowIso() })
      return

    case 'handoff':
      await markNeedsAttention(id, action.reason)
      await clearActive()
      return

    case 'done':
      await markSubmitted(id, action.complaintId, action.reason)
      await addEvent(id, 'whatsapp', action.complaintId ? `BBMP complaint number: ${action.complaintId}` : 'BBMP bot confirmed the complaint is registered')
      await clearActive()
      return

    case 'send_image': {
      const counters = active?.counters ?? { ...EMPTY_COUNTERS }
      const nextCounters = bumpCounter(counters, report.flow_state, action)
      const photo = await loadPhoto(report.photo_file)
      if (!photo) throw new Error('The report photo is missing on the server.')
      const caption = buildComplaintText({
        category: report.category,
        description: report.description,
        landmark: report.landmark,
        address: report.address,
        lat: report.lat,
        lng: report.lng,
      })
      await sendImage(BBMP_JID, photo.data, photo.contentType, path.basename(report.photo_file), caption, id)
      await applySentState(report, 'photo_sent', 'Geotagged photo sent to the BBMP bot', nextCounters)
      return
    }

    case 'send_location': {
      if (report.lat == null || report.lng == null) {
        await markNeedsAttention(id, 'The BBMP bot asked for a location pin, but this report has no coordinates. Reply manually with the address.')
        await clearActive()
        return
      }
      const counters = active?.counters ?? { ...EMPTY_COUNTERS }
      const nextCounters = bumpCounter(counters, report.flow_state, action)
      const name = `Ward ${WARD.number}: ${categoryLabel(report.category)}`
      const address = report.address || report.landmark || `Ward ${WARD.number}, ${WARD.name}, ${WARD.city}`
      await sendLocation(BBMP_JID, report.lat, report.lng, name, address, id)
      await applySentState(report, 'location_sent', 'Location pin sent to the BBMP bot', nextCounters)
      return
    }

    case 'send_phone': {
      const counters = active?.counters ?? { ...EMPTY_COUNTERS }
      const nextCounters = bumpCounter(counters, report.flow_state, action)
      const fresh = (await getReport(id)) ?? report
      await sendText(BBMP_JID, buildPhoneMessage(fresh), id)
      await applySentState(report, 'phone_sent', 'Contact details sent — waiting for the BBMP confirmation', nextCounters)
      return
    }
  }
}

async function applySentState(report: Report, state: FlowState, eventMessage: string, counters: FlowCounters) {
  await setFlowState(report.id, state)
  await updateReport(report.id, { status_detail: FLOW_STEP_LABELS[state] })
  await addEvent(report.id, 'whatsapp', eventMessage)
  if (active?.reportId === report.id) active.counters = counters
}

/* ------------------------------ inbound ------------------------------ */

/** Extract readable text from the many message shapes WhatsApp bots use. */
function extractInbound(msg: WAMessage): { text: string; type: string } {
  const content = normalizeMessageContent(msg.message) as Record<string, any> | null | undefined
  if (!content) return { text: '', type: 'none' }
  const type = (getContentType(content) as string) ?? 'unknown'
  const c = content as any
  const labels: string[] = []
  let text = ''

  const safeDisplay = (json: string): string => {
    try {
      const p = JSON.parse(json) as Record<string, unknown>
      return String(p.display_text || p.title || p.id || p.selected_id || '')
    } catch {
      return ''
    }
  }

  switch (type) {
    case 'conversation':
      text = c.conversation || ''
      break
    case 'extendedTextMessage':
      text = c.extendedTextMessage?.text || ''
      break
    case 'imageMessage':
      text = c.imageMessage?.caption || '[photo]'
      break
    case 'videoMessage':
      text = c.videoMessage?.caption || '[video]'
      break
    case 'documentMessage':
      text = c.documentMessage?.caption || c.documentMessage?.fileName || '[document]'
      break
    case 'buttonsResponseMessage':
      text = c.buttonsResponseMessage?.selectedDisplayText || c.buttonsResponseMessage?.selectedButtonId || ''
      break
    case 'listResponseMessage':
      text = c.listResponseMessage?.title || c.listResponseMessage?.singleSelectReply?.selectedRowId || ''
      break
    case 'templateButtonReplyMessage':
      text = c.templateButtonReplyMessage?.selectedDisplayText || c.templateButtonReplyMessage?.selectedId || ''
      break
    case 'interactiveResponseMessage': {
      const nf = c.interactiveResponseMessage?.nativeFlowResponseMessage
      if (nf?.paramsJson) {
        try {
          const p = JSON.parse(nf.paramsJson) as Record<string, unknown>
          text = String(p.display_text || p.title || p.id || p.selected_id || '')
        } catch {
          text = ''
        }
      }
      if (!text) text = c.interactiveResponseMessage?.body?.text || ''
      break
    }
    case 'buttonsMessage': {
      const m = c.buttonsMessage
      text = [m?.headerText, m?.contentText, m?.footerText].filter(Boolean).join(' ')
      for (const b of m?.buttons || []) labels.push(b?.buttonText?.displayText || b?.buttonText || '')
      break
    }
    case 'listMessage': {
      const m = c.listMessage
      text = [m?.title, m?.description, m?.buttonText].filter(Boolean).join(' ')
      for (const s of m?.sections || []) for (const r of s?.rows || []) labels.push(r?.title || r?.rowId || '')
      break
    }
    case 'templateMessage': {
      const m = c.templateMessage?.hydratedTemplate || c.templateMessage?.hydratedFourRowTemplate
      text = [m?.hydratedContentText, m?.hydratedTitleText].filter(Boolean).join(' ')
      for (const b of m?.hydratedButtons || []) labels.push(b?.quickReplyButton?.displayText || b?.urlButton?.displayText || b?.callButton?.displayText || '')
      break
    }
    case 'interactiveMessage': {
      const m = c.interactiveMessage
      text = [m?.header?.title, m?.header?.subtitle, m?.body?.text, m?.footer?.text].filter(Boolean).join(' ')
      for (const b of m?.nativeFlowMessage?.buttons || []) {
        const d = b?.buttonParamsJson ? safeDisplay(b.buttonParamsJson) : ''
        if (d) labels.push(d)
      }
      break
    }
    case 'locationMessage':
      text = c.locationMessage?.name || c.locationMessage?.address || '[location]'
      break
    case 'reactionMessage':
    case 'protocolMessage':
    case 'senderKeyDistributionMessage':
      return { text: '', type }
    default:
      text = c[type]?.text || c[type]?.caption || ''
  }
  if (labels.filter(Boolean).length) text = `${text} ${labels.filter(Boolean).join(' | ')}`.trim()
  return { text: String(text || '').trim(), type }
}

async function handleUpsert(ev: { messages: WAMessage[]; type: string }) {
  if (ev.type !== 'notify') return
  for (const msg of ev.messages) {
    try {
      if (!msg.message || !msg.key) continue
      if (msg.key.fromMe) continue
      const remote = msg.key.remoteJid || ''
      const alt = (msg.key as { remoteJidAlt?: string }).remoteJidAlt || ''
      if (!isBbmpChat(remote) && !isBbmpChat(alt)) continue
      const { text, type } = extractInbound(msg)
      if (type === 'reactionMessage' || type === 'protocolMessage' || type === 'senderKeyDistributionMessage' || type === 'none') continue
      await logWaMessage({
        direction: 'in',
        chat_jid: BBMP_JID,
        text: text || `[${type}]`,
        msg_type: type,
        report_id: active?.reportId ?? null,
      })
      if (text) enqueueBatch(text)
    } catch (e) {
      logErr('failed to handle inbound message', e)
    }
  }
}

function enqueueBatch(text: string) {
  pendingBatch.push(text)
  if (batchTimer) clearTimeout(batchTimer)
  batchTimer = setTimeout(flushBatch, REPLY_BATCH_MS)
}

function flushBatch() {
  batchTimer = null
  const texts = pendingBatch.splice(0)
  const joined = texts.join('\n').trim()
  if (!joined) return
  inboundChain = inboundChain
    .then(() => processInbound(joined))
    .catch((e) => logErr('inbound processing error', e))
}

async function processInbound(text: string) {
  const classification = classifyInbound(text)
  const report = active ? await getReport(active.reportId) : null

  if (report && report.status === 'sending' && active) {
    const action = nextAction(report.flow_state, classification, active.counters)
    try {
      await executeAction(report, action)
    } catch (e) {
      await markNeedsAttention(report.id, `Could not complete the next step automatically: ${(e as Error).message}`)
      await clearActive()
    }
    return
  }

  // No active submission: a late confirmation / complaint number can still be
  // attached to a recent report that is missing its complaint id.
  if (classification.complaintId) {
    const recent = await findRecentReportForComplaintId(30)
    if (recent) {
      if (recent.status === 'needs_attention') {
        await markSubmitted(recent.id, classification.complaintId, `BBMP complaint ${classification.complaintId} registered`)
        await addEvent(recent.id, 'whatsapp', `BBMP complaint number: ${classification.complaintId}`)
      } else {
        await updateReport(recent.id, { complaint_id: classification.complaintId })
        await addEvent(recent.id, 'whatsapp', `BBMP complaint number: ${classification.complaintId}`)
      }
    }
  }
}

/* ------------------------------ socket lifecycle ------------------------------ */

async function connect(): Promise<void> {
  if (closing) return
  const gen = ++connGen
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (sock) {
    try {
      sock.end(undefined)
    } catch {
      // ignore
    }
    sock = null
  }
  await setBotState('heartbeat', nowIso())
  await setBotState('status', pairingPhone ? 'pairing' : 'connecting')

  try {
    fs.mkdirSync(BOT_AUTH_DIR, { recursive: true })
    const { state, saveCreds } = await useMultiFileAuthState(BOT_AUTH_DIR)
    let version: [number, number, number] | undefined
    try {
      const latest = await fetchLatestBaileysVersion()
      version = latest.version as [number, number, number]
    } catch {
      // fall back to Baileys' bundled version
    }

    const s = makeWASocket({
      ...(version ? { version } : {}),
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger as never) },
      logger: logger as never,
      browser: Browsers.macOS('Desktop'),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      getMessage: async () => undefined,
    })
    sock = s

    s.ev.on('creds.update', () => {
      void saveCreds().catch((e) => logErr('saveCreds failed', e))
    })
    s.ev.on('connection.update', (u) => {
      if (gen !== connGen) return
      void handleConnectionUpdate(u, s, gen).catch((e) => logErr('connection update error', e))
    })
    s.ev.on('messages.upsert', (ev) => {
      if (gen !== connGen) return
      void handleUpsert(ev).catch((e) => logErr('failed to handle inbound message', e))
    })

    if (pairingPhone && !state.creds.registered) {
      const phone = pairingPhone
      // Give the websocket a moment to come up, then ask for the pairing code.
      setTimeout(() => {
        if (gen === connGen) void requestPairing(phone, s, gen)
      }, 2500)
    }
  } catch (e) {
    await setBotState('last_error', `Failed to start the WhatsApp connection: ${(e as Error).message}`)
    await setBotState('status', 'error')
    scheduleReconnect()
  }
}

async function requestPairing(phone: string, s: WASocket, gen: number) {
  if (pairingInFlight || gen !== connGen) return
  pairingInFlight = true
  try {
    const raw = await s.requestPairingCode(phone)
    if (gen !== connGen) return
    const code = raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw
    await setBotState('pairing_code', code)
    await setBotState('pairing_phone', phone)
    await setBotState('status', 'pairing')
    await setBotState('last_error', null)
    console.log(`[bot] pairing code generated for ${phone.slice(0, 4)}… (valid for about a minute)`)
  } catch (e) {
    if (gen !== connGen) return
    pairingInFlight = false
    pairingPhone = null
    await setBotState('pairing_code', null)
    await setBotState('status', 'error')
    await setBotState('last_error', `Pairing failed: ${(e as Error).message}. Wait a few seconds and request a new code.`)
    logErr('pairing failed', (e as Error).message)
    scheduleReconnect()
  }
}

async function handleConnectionUpdate(u: Partial<ConnectionState>, s: WASocket, gen: number) {
  if (gen !== connGen) return

  if (u.qr && !pairingPhone) {
    try {
      const png = await QRCode.toDataURL(u.qr, { width: 260, margin: 1, errorCorrectionLevel: 'M' })
      if (gen === connGen) {
        await setBotState('qr_png', png)
        if ((await getBotState('status')) !== 'pairing') await setBotState('status', 'awaiting_qr')
        await setBotState('last_error', null)
      }
    } catch (e) {
      logErr('QR generation failed', e)
    }
  }

  if (u.connection === 'open') {
    reconnectAttempts = 0
    const me = s.user?.id || ''
    const phone = me.split('@')[0].split(':')[0] || null
    const firstConnect = (await getBotState('status')) !== 'connected'
    await setBotState('status', 'connected')
    await setBotState('phone', phone)
    await setBotState('heartbeat', nowIso())
    if (firstConnect || !(await getBotState('connected_at'))) await setBotState('connected_at', nowIso())
    await setBotState('last_error', null)
    await setBotState('qr_png', null)
    await setBotState('pairing_code', null)
    await setBotState('pairing_phone', null)
    await setBotState('active_report', null)
    pairingPhone = null
    pairingInFlight = false
    console.log(`[bot] WhatsApp connected as ${phone ?? 'unknown'}`)
    return
  }

  if (u.connection === 'close') {
    const err = u.lastDisconnect?.error as (Error & { output?: { statusCode?: number } }) | undefined
    const code = err?.output?.statusCode
    const reason = err?.message || 'connection closed'
    console.log(`[bot] WhatsApp connection closed (code ${code ?? '?'}): ${reason}`)
    if (closing) return

    if (code === DisconnectReason.loggedOut) {
      await handleLoggedOut('Logged out from WhatsApp (removed from Linked Devices or session expired). Link your number again to resume auto-submission.')
      return
    }
    if (code === DisconnectReason.connectionReplaced) {
      await failActiveOnDisconnect('The WhatsApp session was replaced by another session.')
      await setBotState('status', 'error')
      await setBotState('last_error', 'This WhatsApp session was replaced by another WhatsApp Web/desktop session. Click Reconnect to link again.')
      return
    }

    // Transient close (network, QR timeout, pairing not completed...)
    await failActiveOnDisconnect('The WhatsApp connection dropped while this report was being sent.')
    try {
      s.end(undefined)
    } catch {
      // ignore
    }
    await setBotState('status', pairingPhone ? 'pairing' : 'reconnecting')
    await setBotState('qr_png', null)
    scheduleReconnect()
  }
}

async function failActiveOnDisconnect(reason: string) {
  // An active submission cannot continue without a live connection.
  if (active) {
    const r = await getReport(active.reportId)
    if (r && r.status === 'sending') await markNeedsAttention(r.id, reason)
    await clearActive()
  }
}

async function handleLoggedOut(message: string) {
  await failActiveOnDisconnect('WhatsApp logged out while this report was being sent.')
  clearAuthDir()
  await resetAfterUnlink(message)
}

async function resetAfterUnlink(message: string | null) {
  pairingPhone = null
  pairingInFlight = false
  await clearBotState(['pairing_code', 'pairing_phone', 'qr_png', 'phone', 'connected_at', 'active_report'])
  await setBotState('status', 'unlinked')
  await setBotState('last_error', message)
  await clearActive()
}

function scheduleReconnect() {
  if (closing || reconnectTimer) return
  const delay = Math.min(RECONNECT_MAX_MS, 2000 * 2 ** reconnectAttempts) + Math.floor(Math.random() * 750)
  reconnectAttempts = Math.min(reconnectAttempts + 1, 6)
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    void connect()
  }, delay)
}

/* ------------------------------ commands ------------------------------ */

async function processCommands() {
  for (const cmd of await pendingCommands()) {
    try {
      const result = await runCommand(cmd)
      await finishCommand(cmd.id, 'done', result)
    } catch (e) {
      try {
        await finishCommand(cmd.id, 'error', (e as Error).message || 'Command failed')
      } catch (finishErr) {
        logErr('could not record command failure', finishErr)
      }
    }
  }
}

async function runCommand(cmd: BotCommand): Promise<string> {
  switch (cmd.type) {
    case 'pair': {
      if (!cmd.payload) throw new Error('Missing phone number for pairing.')
      if (await isConnected()) throw new Error('This WhatsApp number is already linked. Log out first to link a different number.')
      pairingPhone = cmd.payload
      pairingInFlight = false
      clearAuthDir()
      await clearBotState(['pairing_code', 'pairing_phone', 'qr_png', 'last_error'])
      await setBotState('status', 'pairing')
      await setBotState('heartbeat', nowIso())
      await connect()
      return 'Pairing started. The 8-character code will appear here in a few seconds.'
    }
    case 'logout': {
      if (sock && (await getBotState('status')) === 'connected') {
        try {
          await sock.logout()
        } catch {
          try {
            sock.end(undefined)
          } catch {
            // ignore
          }
        }
      }
      connGen++
      sock = null
      clearAuthDir()
      await resetAfterUnlink(null)
      return 'Logged out and removed the local WhatsApp session.'
    }
    case 'reconnect': {
      pairingPhone = null
      pairingInFlight = false
      reconnectAttempts = 0
      await setBotState('last_error', null)
      await connect()
      return 'Reconnecting to WhatsApp…'
    }
    case 'reply': {
      if (!(await isConnected())) throw new Error('WhatsApp is not connected. Link your number first.')
      let parsed: { text?: string; reportId?: string | null } = {}
      try {
        parsed = JSON.parse(cmd.payload || '{}')
      } catch {
        throw new Error('Invalid reply payload.')
      }
      const text = String(parsed.text || '').trim()
      if (!text) throw new Error('Reply text is empty.')
      await sendText(BBMP_JID, text, parsed.reportId || null)
      if (parsed.reportId) await addEvent(parsed.reportId, 'whatsapp', `Manual reply from admin: ${text.slice(0, 160)}`)
      return 'Reply sent to the BBMP chat.'
    }
    default:
      throw new Error(`Unknown command: ${cmd.type}`)
  }
}

/* ------------------------------ polling loops ------------------------------ */

async function poll() {
  if (pollBusy || closing) return
  pollBusy = true
  try {
    await processCommands()
    if (await isConnected()) await driveFlows()
    if (!closing) void driveClearit()
  } catch (e) {
    logErr('poll error', e)
  } finally {
    pollBusy = false
  }
}

async function driveFlows() {
  // Reconcile in-memory active report with the database first.
  let r = active ? await getReport(active.reportId) : null
  if (active && (!r || r.status !== 'sending')) {
    await clearActive()
    r = null
  }

  if (!r) {
    // Small pause between consecutive reports — keeps the linked number safe.
    if (Date.now() - lastOutboundAt < MIN_GAP_MS) return
    const next = await claimNextQueuedReport()
    if (!next) return
    await setActive(next.id)
    try {
      await sendText(BBMP_JID, 'Hi', next.id)
      await setFlowState(next.id, 'starting')
      await updateReport(next.id, { status_detail: 'Said "Hi" — waiting for the BBMP bot to ask for the photo' })
      await addEvent(next.id, 'whatsapp', `Sent "Hi" to the BBMP WhatsApp chatbot (${BBMP_DISPLAY})`)
      await addEvent(next.id, 'status', 'Contacted the BBMP WhatsApp chatbot — waiting for its reply')
      console.log(`[bot] started WhatsApp submission for ${next.id}`)
    } catch (e) {
      await markFailed(next.id, `Could not message the BBMP number: ${(e as Error).message}`)
      await clearActive()
    }
    return
  }

  const last = r.flow_updated_at ? new Date(r.flow_updated_at).getTime() : 0
  if (Date.now() - last > FLOW_TIMEOUT_MS) {
    const mins = Math.max(1, Math.round(FLOW_TIMEOUT_MS / 60_000))
    await markNeedsAttention(r.id, `No reply from the BBMP bot for ${mins} min. Check the chat transcript, reply manually if needed, or retry.`)
    await clearActive()
  }
}

async function driveClearit() {
  if (clearitRunning || process.env.CLEARIT_ENABLED === '0' || closing) return
  const row = await claimNextClearitReport()
  if (!row) return
  clearitRunning = true
  try {
    const loaded = await loadPhoto(row.photo_file)
    const photo = loaded ? Buffer.from(loaded.data) : Buffer.alloc(0)
    console.log(`[bot] submitting ${row.id} to the CLEARIT portal (optional channel)`)
    const result = await submitToClearit({
      lat: row.lat ?? NaN,
      lng: row.lng ?? NaN,
      address: row.address || row.landmark || `${categoryLabel(row.category)}, Ward ${WARD.number}, ${WARD.city}`,
      photo,
      fileName: `wardhub-${row.id}.jpg`,
    })
    if (result.ok && result.requestId) {
      await updateReport(row.id, { clearit_request_id: result.requestId, clearit_status: result.status || 'submitted' })
      await addEvent(row.id, 'clearit', `CLEARIT request ${result.requestId} registered (unofficial submission)`)
    } else {
      const err = (result.error || 'Unknown error').slice(0, 180)
      await updateReport(row.id, { clearit_status: `error: ${err}` })
      await addEvent(row.id, 'clearit', `CLEARIT submission failed: ${err}`)
    }
  } catch (e) {
    const err = (e as Error).message.slice(0, 180)
    await updateReport(row.id, { clearit_status: `error: ${err}` })
    await addEvent(row.id, 'clearit', `CLEARIT submission failed: ${err}`)
  } finally {
    clearitRunning = false
  }
}

/* ------------------------------ main ------------------------------ */

async function shutdown(sig: string) {
  if (closing) return
  closing = true
  console.log(`[bot] ${sig} received — shutting down`)
  if (reconnectTimer) clearTimeout(reconnectTimer)
  if (pollTimer) clearInterval(pollTimer)
  if (heartbeatTimer) clearInterval(heartbeatTimer)
  if (batchTimer) {
    clearTimeout(batchTimer)
    batchTimer = null
  }
  try {
    await failActiveOnDisconnect('The bot stopped while sending this report. Restart it and retry.')
    sock?.end(undefined)
  } catch {
    // ignore
  }
  try {
    await setBotState('status', 'stopped')
    await setBotState('active_report', null)
  } catch {
    // ignore
  }
  setTimeout(() => process.exit(0), 150)
}

async function main() {
  await recoverInterruptedReports()
  await clearBotState(['pairing_code', 'pairing_phone', 'qr_png', 'active_report', 'phone', 'connected_at', 'last_error'])
  await setBotState('heartbeat', nowIso())
  await setBotState('status', 'connecting')

  console.log('[bot] WardHub WhatsApp worker starting')
  console.log(`[bot] data store: ${usingRemoteDb() ? 'remote (Turso + Blob)' : 'local SQLite + uploads folder'}`)
  console.log(`[bot] target BBMP chatbot: ${BBMP_DISPLAY} · poll ${POLL_MS}ms · gap ${MIN_GAP_MS}ms · timeout ${Math.round(FLOW_TIMEOUT_MS / 1000)}s`)

  await connect()

  heartbeatTimer = setInterval(() => {
    if (closing) return
    setBotState('heartbeat', nowIso()).catch((e) => logErr('heartbeat failed', e))
  }, 3000)

  pollTimer = setInterval(() => {
    void poll()
  }, POLL_MS)
  void poll()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('unhandledRejection', (e) => logErr('unhandled rejection:', e))
process.on('uncaughtException', (e) => logErr('uncaught exception:', e))

main().catch((e) => {
  logErr('fatal startup error', e)
  process.exit(1)
})
