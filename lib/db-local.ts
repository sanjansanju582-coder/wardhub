import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import type { BotCommand, BotCommandType, Report, ReportEvent, Stats, WaMessage, FlowState, ReportStatus } from './types'

const DATA_DIR = process.env.WARDHUB_DATA_DIR || path.join(process.cwd(), 'data')
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')
// Configurable so a worker running against the hosted database can keep its
// WhatsApp session separate from a local dev worker on the same computer.
export const BOT_AUTH_DIR = process.env.BOT_AUTH_DIR || path.join(DATA_DIR, 'bot-auth')
const DB_PATH = path.join(DATA_DIR, 'wardhub.db')

function ensureDirs() {
  for (const d of [DATA_DIR, UPLOAD_DIR, BOT_AUTH_DIR]) {
    fs.mkdirSync(d, { recursive: true })
  }
}

// Cache the connection on globalThis so Next.js dev hot-reload does not open
// a new handle on every route compilation.
const g = globalThis as unknown as { __wardhubDb?: Database.Database }

export function getDb(): Database.Database {
  if (g.__wardhubDb) return g.__wardhubDb
  ensureDirs()
  const db = new Database(DB_PATH)
  db.pragma('journal_mode = WAL')
  db.pragma('busy_timeout = 5000')
  db.pragma('foreign_keys = ON')
  migrate(db)
  g.__wardhubDb = db
  return db
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reports (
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
    );
    CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);

    CREATE TABLE IF NOT EXISTS report_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      at TEXT NOT NULL,
      kind TEXT NOT NULL,
      message TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_events_report ON report_events(report_id, id);

    CREATE TABLE IF NOT EXISTS wa_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL,
      direction TEXT NOT NULL,
      chat_jid TEXT NOT NULL,
      text TEXT NOT NULL DEFAULT '',
      msg_type TEXT NOT NULL DEFAULT 'text',
      report_id TEXT,
      raw TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_wa_at ON wa_messages(id DESC);

    CREATE TABLE IF NOT EXISTS bot_state (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS bot_commands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      type TEXT NOT NULL,
      payload TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      result TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cmd_status ON bot_commands(status, id);

    CREATE TABLE IF NOT EXISTS votes (
      report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      voter TEXT NOT NULL,
      at TEXT NOT NULL,
      PRIMARY KEY (report_id, voter)
    );

    CREATE TABLE IF NOT EXISTS clearit_subs (
      report_id TEXT PRIMARY KEY,
      status TEXT,
      request_id TEXT,
      detail TEXT,
      updated_at TEXT
    );
  `)
}

const now = () => new Date().toISOString()

/* ----------------------------- reports ----------------------------- */

export function createReport(input: {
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
}): Report {
  const db = getDb()
  const id = makeReportId(db)
  const ts = now()
  const photoFile = `${id}.${input.photoExt ?? 'jpg'}`
  fs.writeFileSync(path.join(UPLOAD_DIR, photoFile), input.photoBuffer)
  db.transaction(() => {
    db.prepare(
      `INSERT INTO reports (id, created_at, updated_at, category, description, landmark, ward, reporter_name, reporter_phone,
        lat, lng, accuracy, address, photo_file, status, flow_state, is_public, clearit_requested, clearit_status)
       VALUES (@id, @ts, @ts, @category, @description, @landmark, 41, @reporterName, @reporterPhone,
        @lat, @lng, @accuracy, @address, @photoFile, 'queued', 'none', @isPublic, @clearitRequested, @clearitStatus)`,
    ).run({
      id,
      ts,
      category: input.category,
      description: input.description ?? '',
      landmark: input.landmark?.trim() || null,
      reporterName: input.reporterName?.trim() || null,
      reporterPhone: input.reporterPhone?.trim() || null,
      lat: input.lat,
      lng: input.lng,
      accuracy: input.accuracy ?? null,
      address: input.address?.trim() || null,
      photoFile,
      isPublic: input.isPublic === false ? 0 : 1,
      clearitRequested: input.clearitRequested ? 1 : 0,
      clearitStatus: input.clearitRequested ? 'pending' : null,
    })
    addEvent(id, 'created', 'Report created with geotagged photo')
  })()
  return getReport(id)!
}

function makeReportId(db: Database.Database): string {
  // WH- + 6 base36-ish uppercase chars from time + random; retry on collision.
  for (let i = 0; i < 20; i++) {
    const t = Date.now().toString(36).toUpperCase().slice(-3)
    const r = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3).padEnd(3, '0')
    const id = `WH-${t}${r}`
    const exists = db.prepare('SELECT 1 FROM reports WHERE id = ?').get(id)
    if (!exists) return id
  }
  return `WH-${Date.now().toString(36).toUpperCase()}`
}

export function getReport(id: string): Report | null {
  const row = getDb().prepare('SELECT * FROM reports WHERE id = ?').get(id) as Report | undefined
  return row ?? null
}

export function listReports(opts: { publicOnly?: boolean; limit?: number; status?: string } = {}): Report[] {
  const db = getDb()
  const where: string[] = []
  const params: Record<string, unknown> = {}
  if (opts.publicOnly) where.push('is_public = 1')
  if (opts.status) {
    where.push('status = @status')
    params.status = opts.status
  }
  const sql = `SELECT * FROM reports ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT @limit`
  params.limit = Math.min(opts.limit ?? 100, 500)
  return db.prepare(sql).all(params) as Report[]
}

export function updateReport(id: string, patch: Partial<Record<string, unknown>>): void {
  const allowed = new Set([
    'status', 'status_detail', 'complaint_id', 'flow_state', 'flow_updated_at', 'stage', 'votes',
    'clearit_request_id', 'clearit_status', 'last_error', 'received_at', 'updated_at', 'is_public',
    'description', 'category', 'landmark', 'address', 'reporter_phone', 'reporter_name', 'reporter_phone_hidden',
  ])
  const keys = Object.keys(patch).filter((k) => allowed.has(k))
  if (!keys.length) return
  const sets = keys.map((k) => `${k} = @${k}`).join(', ')
  const db = getDb()
  db.prepare(`UPDATE reports SET ${sets}, updated_at = @updated_at WHERE id = @id`).run({
    ...patch,
    updated_at: patch.updated_at ?? now(),
    id,
  })
}

export function addEvent(reportId: string, kind: ReportEvent['kind'], message: string): void {
  getDb().prepare('INSERT INTO report_events (report_id, at, kind, message) VALUES (?, ?, ?, ?)').run(reportId, now(), kind, message)
}

export function getEvents(reportId: string): ReportEvent[] {
  return getDb().prepare('SELECT * FROM report_events WHERE report_id = ? ORDER BY id ASC').all(reportId) as ReportEvent[]
}

export function getStats(): Stats {
  const db = getDb()
  const row = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status IN ('submitted','resolved') THEN 1 ELSE 0 END) AS submitted,
        SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
        SUM(CASE WHEN status IN ('queued','sending','submitted') THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'needs_attention' THEN 1 ELSE 0 END) AS needs_attention,
        COALESCE(SUM(votes), 0) AS votes
      FROM reports WHERE is_public = 1`,
    )
    .get() as Record<string, number | null>
  return {
    total: row.total ?? 0,
    submitted: row.submitted ?? 0,
    resolved: row.resolved ?? 0,
    pending: row.pending ?? 0,
    needs_attention: row.needs_attention ?? 0,
    votes: row.votes ?? 0,
  }
}

/* ----------------------------- votes ----------------------------- */

export function addVote(reportId: string, voter: string): { votes: number; added: boolean } {
  const db = getDb()
  const run = db.transaction(() => {
    const res = db
      .prepare('INSERT OR IGNORE INTO votes (report_id, voter, at) VALUES (?, ?, ?)')
      .run(reportId, voter, now())
    if (res.changes > 0) {
      db.prepare('UPDATE reports SET votes = votes + 1, updated_at = ? WHERE id = ?').run(now(), reportId)
      addEvent(reportId, 'vote', 'A neighbour confirmed they see this too')
    }
    const r = db.prepare('SELECT votes FROM reports WHERE id = ?').get(reportId) as { votes: number } | undefined
    return { votes: r?.votes ?? 0, added: res.changes > 0 }
  })
  return run()
}

/* ----------------------------- whatsapp log ----------------------------- */

export function logWaMessage(m: {
  direction: 'in' | 'out'
  chat_jid: string
  text: string
  msg_type?: string
  report_id?: string | null
  raw?: string | null
}): void {
  getDb()
    .prepare('INSERT INTO wa_messages (at, direction, chat_jid, text, msg_type, report_id, raw) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(now(), m.direction, m.chat_jid, m.text ?? '', m.msg_type ?? 'text', m.report_id ?? null, m.raw ?? null)
}

export function getWaMessages(limit = 100, reportId?: string): WaMessage[] {
  const db = getDb()
  if (reportId) {
    return db.prepare('SELECT * FROM wa_messages WHERE report_id = ? ORDER BY id DESC LIMIT ?').all(reportId, limit).reverse() as WaMessage[]
  }
  return (db.prepare('SELECT * FROM wa_messages ORDER BY id DESC LIMIT ?').all(limit) as WaMessage[]).reverse()
}

/* ----------------------------- bot state ----------------------------- */

export function getBotState(key: string): string | null {
  const row = getDb().prepare('SELECT value FROM bot_state WHERE key = ?').get(key) as { value: string | null } | undefined
  return row?.value ?? null
}

export function setBotState(key: string, value: string | null): void {
  getDb().prepare('INSERT INTO bot_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value)
}

export function getAllBotState(): Record<string, string | null> {
  const rows = getDb().prepare('SELECT key, value FROM bot_state').all() as { key: string; value: string | null }[]
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

export function clearBotState(keys: string[]): void {
  const stmt = getDb().prepare('DELETE FROM bot_state WHERE key = ?')
  getDb().transaction(() => keys.forEach((k) => stmt.run(k)))()
}

/* ----------------------------- bot commands ----------------------------- */

export function enqueueCommand(type: BotCommandType, payload?: string | null): BotCommand {
  const db = getDb()
  const ts = now()
  const res = db
    .prepare("INSERT INTO bot_commands (created_at, type, payload, status, updated_at) VALUES (?, ?, ?, 'pending', ?)")
    .run(ts, type, payload ?? null, ts)
  return db.prepare('SELECT * FROM bot_commands WHERE id = ?').get(res.lastInsertRowid) as BotCommand
}

export function pendingCommands(): BotCommand[] {
  return getDb().prepare("SELECT * FROM bot_commands WHERE status = 'pending' ORDER BY id ASC LIMIT 20").all() as BotCommand[]
}

export function finishCommand(id: number, status: 'done' | 'error', result: string): void {
  getDb().prepare('UPDATE bot_commands SET status = ?, result = ?, updated_at = ? WHERE id = ?').run(status, result.slice(0, 500), now(), id)
}

export function listCommands(limit = 20): BotCommand[] {
  return getDb().prepare('SELECT * FROM bot_commands ORDER BY id DESC LIMIT ?').all(limit) as BotCommand[]
}

/* ----------------------------- bot-facing queue helpers ----------------------------- */

/** Atomically claim the next queued report for sending (only if none is currently sending). */
export function claimNextQueuedReport(): Report | null {
  const db = getDb()
  const run = db.transaction(() => {
    const sending = db.prepare("SELECT id FROM reports WHERE status = 'sending' LIMIT 1").get()
    if (sending) return null
    const next = db.prepare("SELECT * FROM reports WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1").get() as Report | undefined
    if (!next) return null
    db.prepare("UPDATE reports SET status = 'sending', flow_state = 'starting', flow_updated_at = ?, last_error = NULL, updated_at = ? WHERE id = ?")
      .run(now(), now(), next.id)
    return getReport(next.id)
  })
  return run()
}

export function claimSendingReport(): Report | null {
  const row = getDb().prepare("SELECT * FROM reports WHERE status = 'sending' LIMIT 1").get() as Report | undefined
  return row ?? null
}

export function setFlowState(reportId: string, flowState: FlowState): void {
  const ts = now()
  getDb().prepare('UPDATE reports SET flow_state = ?, flow_updated_at = ?, updated_at = ? WHERE id = ?').run(flowState, ts, ts, reportId)
}

/** Mark a report as submitted and record event + status change. */
export function markSubmitted(reportId: string, complaintId: string | null, detail: string): void {
  const ts = now()
  const db = getDb()
  db.transaction(() => {
    db.prepare("UPDATE reports SET status = 'submitted', complaint_id = COALESCE(?, complaint_id), status_detail = ?, flow_state = 'done', received_at = COALESCE(received_at, ?), last_error = NULL, updated_at = ? WHERE id = ?")
      .run(complaintId, detail, ts, ts, reportId)
    addEvent(reportId, 'status', detail)
  })()
}

export function markNeedsAttention(reportId: string, reason: string): void {
  const ts = now()
  const db = getDb()
  db.transaction(() => {
    db.prepare("UPDATE reports SET status = 'needs_attention', status_detail = ?, flow_state = 'stuck', last_error = ?, updated_at = ? WHERE id = ?")
      .run(reason, reason, ts, reportId)
    addEvent(reportId, 'status', `Needs attention: ${reason}`)
  })()
}

export function markFailed(reportId: string, reason: string): void {
  const ts = now()
  const db = getDb()
  db.transaction(() => {
    db.prepare("UPDATE reports SET status = 'failed', status_detail = ?, last_error = ?, updated_at = ? WHERE id = ?")
      .run(reason, reason, ts, reportId)
    addEvent(reportId, 'status', `Failed: ${reason}`)
  })()
}

/**
 * Find a recently-touched report that has no complaint id yet, so a late
 * confirmation message (e.g. the bot sending the number in a second message)
 * can be attached to the right complaint.
 */
export function findRecentReportForComplaintId(withinMinutes = 30): Report | null {
  const cutoff = new Date(Date.now() - withinMinutes * 60_000).toISOString()
  const row = getDb()
    .prepare(
      "SELECT * FROM reports WHERE complaint_id IS NULL AND status IN ('needs_attention','submitted','resolved') AND updated_at >= ? ORDER BY updated_at DESC LIMIT 1",
    )
    .get(cutoff) as Report | undefined
  return row ?? null
}

/** Re-queue a report (retry after failure / manual retry). */
export function requeueReport(reportId: string): void {
  const ts = now()
  const db = getDb()
  db.transaction(() => {
    db.prepare("UPDATE reports SET status = 'queued', flow_state = 'none', status_detail = 'Re-queued', last_error = NULL, updated_at = ? WHERE id = ?").run(ts, reportId)
    addEvent(reportId, 'status', 'Re-queued for WhatsApp submission')
  })()
}

/* ----------------------------- worker queue helpers ----------------------------- */

/** Atomically claim the oldest pending CLEARIT submission. */
export function claimNextClearitReport(): Report | null {
  const db = getDb()
  const run = db.transaction(() => {
    const next = db
      .prepare("SELECT * FROM reports WHERE clearit_requested = 1 AND clearit_status = 'pending' ORDER BY created_at ASC LIMIT 1")
      .get() as Report | undefined
    if (!next) return null
    const res = db
      .prepare("UPDATE reports SET clearit_status = 'submitting', updated_at = ? WHERE id = ? AND clearit_status = 'pending'")
      .run(now(), next.id)
    if (res.changes === 0) return null
    return (db.prepare('SELECT * FROM reports WHERE id = ?').get(next.id) as Report | undefined) ?? null
  })
  return run()
}

/**
 * Called once when the worker starts. A report that was only greeted/started
 * can safely be queued again; anything further along needs a human to look at
 * the chat transcript. Interrupted CLEARIT submissions are flagged too.
 */
export function recoverInterruptedReports(): void {
  const db = getDb()
  const ts = now()
  db.transaction(() => {
    const sending = db.prepare("SELECT * FROM reports WHERE status = 'sending'").all() as Report[]
    for (const r of sending) {
      if (r.flow_state === 'none' || r.flow_state === 'starting' || r.flow_state === 'greeted') {
        db.prepare(
          "UPDATE reports SET status = 'queued', flow_state = 'none', flow_updated_at = NULL, status_detail = 'Re-queued after the bot restarted', updated_at = ? WHERE id = ?",
        ).run(ts, r.id)
        addEvent(r.id, 'status', 'Bot restarted — re-queued for WhatsApp submission')
      } else {
        db.prepare(
          "UPDATE reports SET status = 'needs_attention', flow_state = 'stuck', status_detail = ?, last_error = ?, updated_at = ? WHERE id = ?",
        ).run('The bot restarted while this report was being sent. Check the chat, then retry or mark it submitted.', 'Bot restarted mid-submission', ts, r.id)
        addEvent(r.id, 'status', 'Bot restarted while sending — needs attention')
      }
    }
    const interrupted = db.prepare("SELECT * FROM reports WHERE clearit_status = 'submitting'").all() as Report[]
    for (const r of interrupted) {
      db.prepare("UPDATE reports SET clearit_status = 'interrupted — check CLEARIT portal before retrying', updated_at = ? WHERE id = ?").run(ts, r.id)
      addEvent(r.id, 'clearit', 'CLEARIT submission was interrupted by a bot restart')
    }
  })()
}
