import { createClient, type Client, type InValue, type ResultSet } from '@libsql/client/web'
import { savePhoto } from './photos'
import type { BotCommand, BotCommandType, FlowState, Report, ReportEvent, Stats, WaMessage } from './types'

/**
 * Data access for the web app.
 *
 * - Local development: SQLite file in data/wardhub.db via better-sqlite3 (lib/db-local.ts).
 * - Hosted on Vercel: the same tables in a Turso (libSQL) database, selected when
 *   TURSO_DATABASE_URL is set. Photos go to Vercel Blob in that mode (lib/photos.ts).
 *
 * Every function is async so both backends share one interface.
 */

const g = globalThis as unknown as { __wardhubTurso?: Client; __wardhubSchema?: Promise<void> }
const now = () => new Date().toISOString()

export function usingRemoteDb(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL)
}

function remote(): Client {
  if (!g.__wardhubTurso) {
    g.__wardhubTurso = createClient({
      url: process.env.TURSO_DATABASE_URL!,
      authToken: process.env.TURSO_AUTH_TOKEN,
    })
  }
  return g.__wardhubTurso
}

const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    landmark TEXT,
    ward INTEGER NOT NULL DEFAULT 41,
    reporter_name TEXT,
    reporter_phone TEXT,
    lat REAL,
    lng REAL,
    accuracy REAL,
    address TEXT,
    photo_file TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    status_detail TEXT,
    complaint_id TEXT,
    flow_state TEXT NOT NULL DEFAULT 'none',
    flow_updated_at TEXT,
    stage INTEGER NOT NULL DEFAULT 0,
    votes INTEGER NOT NULL DEFAULT 0,
    is_public INTEGER NOT NULL DEFAULT 1,
    clearit_requested INTEGER NOT NULL DEFAULT 0,
    clearit_request_id TEXT,
    clearit_status TEXT,
    last_error TEXT,
    received_at TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(created_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status)',
  `CREATE TABLE IF NOT EXISTS report_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    at TEXT NOT NULL,
    kind TEXT NOT NULL,
    message TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_events_report ON report_events(report_id, id)',
  `CREATE TABLE IF NOT EXISTS wa_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    direction TEXT NOT NULL,
    chat_jid TEXT NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    msg_type TEXT NOT NULL DEFAULT 'text',
    report_id TEXT,
    raw TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_wa_at ON wa_messages(id DESC)',
  `CREATE TABLE IF NOT EXISTS bot_state (
    key TEXT PRIMARY KEY,
    value TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS bot_commands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    type TEXT NOT NULL,
    payload TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    result TEXT,
    updated_at TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_cmd_status ON bot_commands(status, id)',
  `CREATE TABLE IF NOT EXISTS votes (
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    voter TEXT NOT NULL,
    at TEXT NOT NULL,
    PRIMARY KEY (report_id, voter)
  )`,
  `CREATE TABLE IF NOT EXISTS clearit_subs (
    report_id TEXT PRIMARY KEY,
    status TEXT,
    request_id TEXT,
    detail TEXT,
    updated_at TEXT
  )`,
]

async function migrate(c: Client): Promise<void> {
  await c.batch(SCHEMA.map((sql) => ({ sql, args: [] })), 'write')
}

async function ready(): Promise<Client> {
  const c = remote()
  if (!g.__wardhubSchema) {
    g.__wardhubSchema = migrate(c).catch((e) => {
      g.__wardhubSchema = undefined
      throw e
    })
  }
  await g.__wardhubSchema
  return c
}

async function local() {
  return import('./db-local')
}

/** Turn libSQL rows (array-like) into plain objects. */
function rows<T>(rs: ResultSet): T[] {
  return rs.rows.map((row) => {
    const o: Record<string, unknown> = {}
    const arr = row as unknown as unknown[]
    for (let i = 0; i < rs.columns.length; i++) o[rs.columns[i]] = arr[i]
    return o as T
  })
}

function arg(v: unknown): InValue {
  if (v === undefined || v === null) return null
  if (typeof v === 'boolean') return v ? 1 : 0
  return v as InValue
}

/* ----------------------------- reports ----------------------------- */

export async function createReport(input: {
  category: string
  description: string
  landmark?: string | null
  reporterName?: string | null
  reporterPhone?: string | null
  lat: number | null
  lng: number | null
  accuracy?: number | null
  address?: string | null
  photoBuffer: Buffer
  photoExt?: 'jpg' | 'png' | 'webp'
  isPublic?: boolean
  clearitRequested?: boolean
}): Promise<Report> {
  if (!usingRemoteDb()) return (await local()).createReport(input)

  const c = await ready()
  const ts = now()
  const ext = input.photoExt ?? 'jpg'

  for (let attempt = 0; attempt < 5; attempt++) {
    const id = await makeReportId(c)
    const photoFile = `${id}.${ext}`
    await savePhoto(photoFile, input.photoBuffer)
    try {
      await c.batch(
        [
          {
            sql: `INSERT INTO reports (id, created_at, updated_at, category, description, landmark, ward, reporter_name, reporter_phone,
                    lat, lng, accuracy, address, photo_file, status, flow_state, is_public, clearit_requested, clearit_status)
                  VALUES (?, ?, ?, ?, ?, ?, 41, ?, ?, ?, ?, ?, ?, ?, 'queued', 'none', ?, ?, ?)`,
            args: [
              id,
              ts,
              ts,
              input.category,
              input.description ?? '',
              input.landmark?.trim() || null,
              input.reporterName?.trim() || null,
              input.reporterPhone?.trim() || null,
              input.lat,
              input.lng,
              input.accuracy ?? null,
              input.address?.trim() || null,
              photoFile,
              input.isPublic === false ? 0 : 1,
              input.clearitRequested ? 1 : 0,
              input.clearitRequested ? 'pending' : null,
            ],
          },
          {
            sql: "INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, 'created', 'Report created with geotagged photo')",
            args: [id, ts],
          },
        ],
        'write',
      )
      return (await getReport(id))!
    } catch (e) {
      if (attempt === 4 || !/UNIQUE/i.test(String((e as Error).message))) throw e
    }
  }
  throw new Error('Could not allocate a report id')
}

async function makeReportId(c: Client): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const t = Date.now().toString(36).toUpperCase().slice(-3)
    const r = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3).padEnd(3, '0')
    const id = `WH-${t}${r}`
    const rs = await c.execute({ sql: 'SELECT 1 FROM reports WHERE id = ?', args: [id] })
    if (!rs.rows.length) return id
  }
  return `WH-${Date.now().toString(36).toUpperCase()}`
}

export async function getReport(id: string): Promise<Report | null> {
  if (!usingRemoteDb()) return (await local()).getReport(id)
  const c = await ready()
  const rs = await c.execute({ sql: 'SELECT * FROM reports WHERE id = ?', args: [id] })
  return rows<Report>(rs)[0] ?? null
}

export async function listReports(opts: { publicOnly?: boolean; limit?: number; status?: string } = {}): Promise<Report[]> {
  if (!usingRemoteDb()) return (await local()).listReports(opts)
  const c = await ready()
  const where: string[] = []
  const args: InValue[] = []
  if (opts.publicOnly) where.push('is_public = 1')
  if (opts.status) {
    where.push('status = ?')
    args.push(opts.status)
  }
  args.push(Math.min(opts.limit ?? 100, 500))
  const sql = `SELECT * FROM reports ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT ?`
  return rows<Report>(await c.execute({ sql, args }))
}

export async function updateReport(id: string, patch: Partial<Record<string, unknown>>): Promise<void> {
  if (!usingRemoteDb()) return (await local()).updateReport(id, patch)
  const allowed = new Set([
    'status', 'status_detail', 'complaint_id', 'flow_state', 'flow_updated_at', 'stage', 'votes',
    'clearit_request_id', 'clearit_status', 'last_error', 'received_at', 'updated_at', 'is_public',
    'description', 'category', 'landmark', 'address', 'reporter_phone', 'reporter_name',
  ])
  const keys = Object.keys(patch).filter((k) => allowed.has(k) && patch[k] !== undefined)
  if (!keys.length) return
  const sets = keys.map((k) => `${k} = ?`).join(', ')
  const args: InValue[] = keys.map((k) => arg(patch[k]))
  args.push((patch.updated_at as string | undefined) ?? now(), id)
  const c = await ready()
  await c.execute({ sql: `UPDATE reports SET ${sets}, updated_at = ? WHERE id = ?`, args })
}

export async function addEvent(reportId: string, kind: ReportEvent['kind'], message: string): Promise<void> {
  if (!usingRemoteDb()) return (await local()).addEvent(reportId, kind, message)
  const c = await ready()
  await c.execute({
    sql: 'INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, ?, ?)',
    args: [reportId, now(), kind, message],
  })
}

export async function getEvents(reportId: string): Promise<ReportEvent[]> {
  if (!usingRemoteDb()) return (await local()).getEvents(reportId)
  const c = await ready()
  const rs = await c.execute({ sql: 'SELECT * FROM report_events WHERE report_id = ? ORDER BY id ASC', args: [reportId] })
  return rows<ReportEvent>(rs)
}

export async function getStats(): Promise<Stats> {
  if (!usingRemoteDb()) return (await local()).getStats()
  const c = await ready()
  const rs = await c.execute(
    `SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status IN ('submitted','resolved') THEN 1 ELSE 0 END) AS submitted,
      SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
      SUM(CASE WHEN status IN ('queued','sending','submitted') THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'needs_attention' THEN 1 ELSE 0 END) AS needs_attention,
      COALESCE(SUM(votes), 0) AS votes
    FROM reports WHERE is_public = 1`,
  )
  const row = rows<Record<string, unknown>>(rs)[0] ?? {}
  const n = (v: unknown) => Number(v ?? 0) || 0
  return {
    total: n(row.total),
    submitted: n(row.submitted),
    resolved: n(row.resolved),
    pending: n(row.pending),
    needs_attention: n(row.needs_attention),
    votes: n(row.votes),
  }
}

/* ----------------------------- votes ----------------------------- */

export async function addVote(reportId: string, voter: string): Promise<{ votes: number; added: boolean }> {
  if (!usingRemoteDb()) return (await local()).addVote(reportId, voter)
  const c = await ready()
  const ts = now()
  const ins = await c.execute({
    sql: 'INSERT OR IGNORE INTO votes (report_id, voter, at) VALUES (?, ?, ?)',
    args: [reportId, voter, ts],
  })
  const added = Number(ins.rowsAffected) > 0
  if (added) {
    await c.batch(
      [
        { sql: 'UPDATE reports SET votes = votes + 1, updated_at = ? WHERE id = ?', args: [ts, reportId] },
        {
          sql: "INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, 'vote', 'A neighbour confirmed they see this too')",
          args: [reportId, ts],
        },
      ],
      'write',
    )
  }
  const rs = await c.execute({ sql: 'SELECT votes FROM reports WHERE id = ?', args: [reportId] })
  return { votes: Number(rows<{ votes: number }>(rs)[0]?.votes ?? 0), added }
}

/* ----------------------------- whatsapp log ----------------------------- */

export async function getWaMessages(limit = 100, reportId?: string): Promise<WaMessage[]> {
  if (!usingRemoteDb()) return (await local()).getWaMessages(limit, reportId)
  const c = await ready()
  if (reportId) {
    const rs = await c.execute({
      sql: 'SELECT * FROM wa_messages WHERE report_id = ? ORDER BY id DESC LIMIT ?',
      args: [reportId, limit],
    })
    return rows<WaMessage>(rs).reverse()
  }
  const rs = await c.execute({ sql: 'SELECT * FROM wa_messages ORDER BY id DESC LIMIT ?', args: [limit] })
  return rows<WaMessage>(rs).reverse()
}

/* ----------------------------- bot state ----------------------------- */

export async function getBotState(key: string): Promise<string | null> {
  if (!usingRemoteDb()) return (await local()).getBotState(key)
  const c = await ready()
  const rs = await c.execute({ sql: 'SELECT value FROM bot_state WHERE key = ?', args: [key] })
  return rows<{ value: string | null }>(rs)[0]?.value ?? null
}

export async function getAllBotState(): Promise<Record<string, string | null>> {
  if (!usingRemoteDb()) return (await local()).getAllBotState()
  const c = await ready()
  const rs = await c.execute('SELECT key, value FROM bot_state')
  return Object.fromEntries(rows<{ key: string; value: string | null }>(rs).map((r) => [r.key, r.value]))
}

/* ----------------------------- bot commands ----------------------------- */

export async function enqueueCommand(type: BotCommandType, payload?: string | null): Promise<BotCommand> {
  if (!usingRemoteDb()) return (await local()).enqueueCommand(type, payload)
  const c = await ready()
  const ts = now()
  const res = await c.execute({
    sql: "INSERT INTO bot_commands (created_at, type, payload, status, updated_at) VALUES (?, ?, ?, 'pending', ?)",
    args: [ts, type, payload ?? null, ts],
  })
  const rs = await c.execute({ sql: 'SELECT * FROM bot_commands WHERE id = ?', args: [Number(res.lastInsertRowid)] })
  return rows<BotCommand>(rs)[0]
}

export async function listCommands(limit = 20): Promise<BotCommand[]> {
  if (!usingRemoteDb()) return (await local()).listCommands(limit)
  const c = await ready()
  const rs = await c.execute({ sql: 'SELECT * FROM bot_commands ORDER BY id DESC LIMIT ?', args: [limit] })
  return rows<BotCommand>(rs)
}

/* ----------------------------- bot-facing updates ----------------------------- */

export async function markSubmitted(reportId: string, complaintId: string | null, detail: string): Promise<void> {
  if (!usingRemoteDb()) return (await local()).markSubmitted(reportId, complaintId, detail)
  const c = await ready()
  const ts = now()
  await c.batch(
    [
      {
        sql: `UPDATE reports SET status = 'submitted', complaint_id = COALESCE(?, complaint_id), status_detail = ?, flow_state = 'done',
                received_at = COALESCE(received_at, ?), last_error = NULL, updated_at = ? WHERE id = ?`,
        args: [complaintId, detail, ts, ts, reportId],
      },
      { sql: "INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, 'status', ?)", args: [reportId, ts, detail] },
    ],
    'write',
  )
}

export async function requeueReport(reportId: string): Promise<void> {
  if (!usingRemoteDb()) return (await local()).requeueReport(reportId)
  const c = await ready()
  const ts = now()
  await c.batch(
    [
      {
        sql: "UPDATE reports SET status = 'queued', flow_state = 'none', status_detail = 'Re-queued', last_error = NULL, updated_at = ? WHERE id = ?",
        args: [ts, reportId],
      },
      {
        sql: "INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, 'status', 'Re-queued for WhatsApp submission')",
        args: [reportId, ts],
      },
    ],
    'write',
  )
}

/* ----------------------------- worker-facing helpers ----------------------------- */

export async function logWaMessage(m: {
  direction: 'in' | 'out'
  chat_jid: string
  text: string
  msg_type?: string
  report_id?: string | null
  raw?: string | null
}): Promise<void> {
  if (!usingRemoteDb()) return (await local()).logWaMessage(m)
  const c = await ready()
  await c.execute({
    sql: 'INSERT INTO wa_messages (at, direction, chat_jid, text, msg_type, report_id, raw) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [now(), m.direction, m.chat_jid, m.text ?? '', m.msg_type ?? 'text', m.report_id ?? null, m.raw ?? null],
  })
}

export async function setBotState(key: string, value: string | null): Promise<void> {
  if (!usingRemoteDb()) return (await local()).setBotState(key, value)
  const c = await ready()
  await c.execute({
    sql: 'INSERT INTO bot_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    args: [key, value],
  })
}

export async function clearBotState(keys: string[]): Promise<void> {
  if (!usingRemoteDb()) return (await local()).clearBotState(keys)
  if (!keys.length) return
  const c = await ready()
  await c.batch(
    keys.map((k) => ({ sql: 'DELETE FROM bot_state WHERE key = ?', args: [k] })),
    'write',
  )
}

export async function pendingCommands(): Promise<BotCommand[]> {
  if (!usingRemoteDb()) return (await local()).pendingCommands()
  const c = await ready()
  const rs = await c.execute({ sql: "SELECT * FROM bot_commands WHERE status = 'pending' ORDER BY id ASC LIMIT 20", args: [] })
  return rows<BotCommand>(rs)
}

export async function finishCommand(id: number, status: 'done' | 'error', result: string): Promise<void> {
  if (!usingRemoteDb()) return (await local()).finishCommand(id, status, result)
  const c = await ready()
  await c.execute({
    sql: 'UPDATE bot_commands SET status = ?, result = ?, updated_at = ? WHERE id = ?',
    args: [status, result.slice(0, 500), now(), id],
  })
}

export async function setFlowState(reportId: string, flowState: FlowState): Promise<void> {
  if (!usingRemoteDb()) return (await local()).setFlowState(reportId, flowState)
  const c = await ready()
  const ts = now()
  await c.execute({
    sql: 'UPDATE reports SET flow_state = ?, flow_updated_at = ?, updated_at = ? WHERE id = ?',
    args: [flowState, ts, ts, reportId],
  })
}

export async function markNeedsAttention(reportId: string, reason: string): Promise<void> {
  if (!usingRemoteDb()) return (await local()).markNeedsAttention(reportId, reason)
  const c = await ready()
  const ts = now()
  await c.batch(
    [
      {
        sql: "UPDATE reports SET status = 'needs_attention', status_detail = ?, flow_state = 'stuck', last_error = ?, updated_at = ? WHERE id = ?",
        args: [reason, reason, ts, reportId],
      },
      {
        sql: "INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, 'status', ?)",
        args: [reportId, ts, `Needs attention: ${reason}`],
      },
    ],
    'write',
  )
}

export async function markFailed(reportId: string, reason: string): Promise<void> {
  if (!usingRemoteDb()) return (await local()).markFailed(reportId, reason)
  const c = await ready()
  const ts = now()
  await c.batch(
    [
      {
        sql: "UPDATE reports SET status = 'failed', status_detail = ?, last_error = ?, updated_at = ? WHERE id = ?",
        args: [reason, reason, ts, reportId],
      },
      {
        sql: "INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, 'status', ?)",
        args: [reportId, ts, `Failed: ${reason}`],
      },
    ],
    'write',
  )
}

export async function findRecentReportForComplaintId(withinMinutes = 30): Promise<Report | null> {
  if (!usingRemoteDb()) return (await local()).findRecentReportForComplaintId(withinMinutes)
  const c = await ready()
  const cutoff = new Date(Date.now() - withinMinutes * 60_000).toISOString()
  const rs = await c.execute({
    sql: "SELECT * FROM reports WHERE complaint_id IS NULL AND status IN ('needs_attention','submitted','resolved') AND updated_at >= ? ORDER BY updated_at DESC LIMIT 1",
    args: [cutoff],
  })
  return rows<Report>(rs)[0] ?? null
}

/** Atomically claim the next queued report (only if nothing is currently being sent). */
export async function claimNextQueuedReport(): Promise<Report | null> {
  if (!usingRemoteDb()) return (await local()).claimNextQueuedReport()
  const c = await ready()
  const ts = now()
  const rs = await c.execute({
    sql: `UPDATE reports SET status = 'sending', flow_state = 'starting', flow_updated_at = ?, last_error = NULL, updated_at = ?
          WHERE id = (
            SELECT id FROM reports WHERE status = 'queued'
            AND NOT EXISTS (SELECT 1 FROM reports WHERE status = 'sending')
            ORDER BY created_at ASC LIMIT 1
          )
          RETURNING *`,
    args: [ts, ts],
  })
  return rows<Report>(rs)[0] ?? null
}

export async function claimSendingReport(): Promise<Report | null> {
  if (!usingRemoteDb()) return (await local()).claimSendingReport()
  const c = await ready()
  const rs = await c.execute({ sql: "SELECT * FROM reports WHERE status = 'sending' LIMIT 1", args: [] })
  return rows<Report>(rs)[0] ?? null
}

/** Atomically claim the oldest pending CLEARIT submission. */
export async function claimNextClearitReport(): Promise<Report | null> {
  if (!usingRemoteDb()) return (await local()).claimNextClearitReport()
  const c = await ready()
  const rs = await c.execute({
    sql: `UPDATE reports SET clearit_status = 'submitting', updated_at = ?
          WHERE id = (
            SELECT id FROM reports WHERE clearit_requested = 1 AND clearit_status = 'pending'
            ORDER BY created_at ASC LIMIT 1
          )
          RETURNING *`,
    args: [now()],
  })
  return rows<Report>(rs)[0] ?? null
}

/** Called once when the worker starts to clean up submissions interrupted by a restart. */
export async function recoverInterruptedReports(): Promise<void> {
  if (!usingRemoteDb()) return (await local()).recoverInterruptedReports()
  const c = await ready()
  const ts = now()
  const stmts: Array<{ sql: string; args: InValue[] }> = []

  const sending = rows<Report>(await c.execute({ sql: "SELECT * FROM reports WHERE status = 'sending'", args: [] }))
  for (const r of sending) {
    if (r.flow_state === 'none' || r.flow_state === 'starting' || r.flow_state === 'greeted') {
      stmts.push({
        sql: "UPDATE reports SET status = 'queued', flow_state = 'none', flow_updated_at = NULL, status_detail = 'Re-queued after the bot restarted', updated_at = ? WHERE id = ?",
        args: [ts, r.id],
      })
      stmts.push({
        sql: "INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, 'status', 'Bot restarted — re-queued for WhatsApp submission')",
        args: [r.id, ts],
      })
    } else {
      stmts.push({
        sql: "UPDATE reports SET status = 'needs_attention', flow_state = 'stuck', status_detail = ?, last_error = ?, updated_at = ? WHERE id = ?",
        args: ['The bot restarted while this report was being sent. Check the chat, then retry or mark it submitted.', 'Bot restarted mid-submission', ts, r.id],
      })
      stmts.push({
        sql: "INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, 'status', 'Bot restarted while sending — needs attention')",
        args: [r.id, ts],
      })
    }
  }

  const interrupted = rows<Report>(await c.execute({ sql: "SELECT * FROM reports WHERE clearit_status = 'submitting'", args: [] }))
  for (const r of interrupted) {
    stmts.push({
      sql: "UPDATE reports SET clearit_status = 'interrupted — check CLEARIT portal before retrying', updated_at = ? WHERE id = ?",
      args: [ts, r.id],
    })
    stmts.push({
      sql: "INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, 'clearit', 'CLEARIT submission was interrupted by a bot restart')",
      args: [r.id, ts],
    })
  }

  if (stmts.length) await c.batch(stmts, 'write')
}
