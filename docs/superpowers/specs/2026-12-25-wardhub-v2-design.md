# WardHub v2 — Design Spec

Date: 2026-12-25
Branch: `feat/wardhub-v2`
Status: Approved by user (stack: Next.js + Baileys worker; port all legacy demo features; CLEARIT optional/off by default)

## 1. Problem & Goal

WardHub today is a static demo (`index.html`, `app.js`, `style.css`) with fabricated live data and no real connectivity.
The goal of v2 is a **real, usable civic reporting app for Ward 41, V.V. Puram (Bengaluru)**: it captures a geotagged photo plus
report details, submits the complaint to the official BBMP/BSWML channels, and tracks it — while keeping the best of the old demo.

## 2. Research findings (as of 2026-12-25)

| Channel | Detail | Implication |
|---|---|---|
| BBMP/BSWML waste WhatsApp chatbot | **+91 94481 97197**, launched 12 Jun 2025. Guided bot: say "Hi" → asks for a photo → asks for location → asks for phone number → registers complaint. Complaints land in BSWML's CLEARIT queue with source `whatsapp`. Bot wording is undocumented and can change or go offline. | Primary automated channel. Flow must be a keyword-driven state machine with human handoff when wording is unexpected. |
| BSWML CLEARIT portal | `https://bswmlclearit.com/citizen` — map pin (lat/lng) + address + photo (JPG/PNG ≤ 2 MB). Returns request no. like `PSA-2026-XXXXX`; pending AE site verification. Laravel + CSRF. | Optional, experimental secondary channel (off by default). |
| BBMP helpline | **1533** (24×7 toll-free) | Always-available fallback + escalation link. |
| Namma Bengaluru / Sahaaya 2.0 | `nammabengaluru.org.in`, app on Play Store | Linked in UI as alternative. |
| Other | `bbmp.gov.in`, `support.bbmp.gov.in/raise`, state **Janaspandana iPGRS** (`ipgrs.karnataka.gov.in`) | Listed in UI as escalation paths. |
| Ward 41 | Bengaluru Central City Corporation (GBA), **Gandhinagara zone**, **Chickpet** assembly constituency, PIN 560004. | Ward facts on home page. |

WhatsApp automation reality:
- Official **WhatsApp Cloud API** is business→customer and cannot drive "my personal number → govt number"; per-message charges apply after 1,000 free service messages/month (₹0.115/msg in India from 1 Oct 2026).
- **Baileys 7** (unofficial, WebSocket, no browser) links the user's own number as a companion device using an 8-character **pairing code** (WhatsApp → Linked devices → Link with phone number). Session credentials persist in a folder; the worker must stay online.
- Ban risk from bulk/spam behaviour; mitigate with one active report at a time, rate-limited outbound messages, scoped target number, manual handoff, and a zero-risk manual share fallback.
- Reverse geocoding: **Nominatim** (OSM) via a server proxy (custom User-Agent, ≤1 req/s, cached). Attribution shown in UI.
- Geotagging: client-side EXIF GPS extraction (`exifr`) + live geolocation, canvas watermark (address, lat/lng, timestamp IST, ward), JPEG output. Same approach CLEARIT's own page uses.

## 3. Architecture

```
Browser (Next.js PWA, Tailwind 4, TypeScript)
  /                 Home: ward facts, official channels, live stats, recent reports
  /report           Photo → geotag → details → submit
  /tracker          Public list of Ward 41 reports
  /tracker/[id]     Live status timeline + manual share/call fallbacks
  /monitor          Ported simulated Waste Monitor + WardMap (sample data)
  /learn            Ported Drop Points + sorting Quiz + escalation guide
  /registry         Ported ward registry (localStorage demo)
  /admin            PIN-gated bot console + officer status actions + manual reply
        │  fetch (JSON / multipart)
        ▼
Next.js API routes (Node runtime)
  /api/geocode                     Nominatim reverse proxy (throttled, cached)
  /api/reports (POST, GET)         create report (photo + fields), list
  /api/reports/[id] (GET)          status + events
  /api/reports/[id]/photo          serves geotagged JPEG from data/uploads
  /api/reports/[id]/vote           "I see this too"
  /api/stats                       totals
  /api/bot/status                  public minimal bot availability
  /api/admin/*                     PIN login, overview, commands, report actions
        │  reads/writes
        ▼
Shared storage: SQLite (data/wardhub.db, WAL) + uploads (data/uploads/*.jpg) + bot auth (data/bot-auth/)
        ▲  polling / writes
Baileys worker (bot/index.ts, separate Node process)
  - loads/links WhatsApp via pairing code or QR
  - polls queued reports, runs BBMP chatbot state machine via lib/flow.ts
  - logs every WhatsApp message, captures complaint id, handles timeouts/handoff
  - pushes errors/status to bot_state; executes bot_commands (pair/logout/reconnect/reply)
  - optional CLEARIT submission when report.clearit_requested = 1 (lib/clea rit.ts)
```

Processes: `npm run dev` starts Next dev server + bot worker (`concurrently`). `npm run build && npm start` starts the production server; bot runs with `npm run bot` (PM2/systemd or the same command on a small VPS).

Environment (`.env.local`):
- `ADMIN_PIN` (default `2026` for dev), `SESSION_SECRET`
- `BBMP_WA_NUMBER` (default `919448197197`)
- `FLOW_TIMEOUT_MS` (default `180000`), `BOT_POLL_MS` (default `2000`), `MIN_SEND_GAP_MS` (default `4000`)
- `NEXT_PUBLIC_APP_URL` (optional), `NOMINATIM_USER_AGENT` (default token)
- `CLEARIT_ENABLED` (default `1`; per-report toggle still decides)

## 4. Data model (SQLite)

- `reports`: id (`WH-XXXXXX`), created_at, updated_at, category, description, landmark, ward, reporter_name, reporter_phone, lat, lng, accuracy, address, photo_file, status, status_detail, complaint_id, flow_state, flow_updated_at, stage (0–3), votes, public (0/1), clearit_requested, clearit_request_id, clearit_status, last_error.
- `report_events`: id, report_id, at, kind (`created|status|whatsapp|clearit|officer|vote`), message.
- `wa_messages`: id, at, direction (`in|out`), chat_jid, text, msg_type, report_id.
- `bot_state`: key/value (`status`, `phone`, `pairing_code`, `qr_png`, `last_error`, `heartbeat`, `active_report`, `connected_at`).
- `bot_commands`: id, created_at, type (`pair|logout|reconnect|reply`), payload, status (`pending|done|error`), result, updated_at.

Report statuses: `queued → sending → submitted → resolved`; side states `needs_attention`, `failed`, `cancelled`.
Flow steps (within `sending`): `greeted → photo_sent → location_sent → phone_sent`.

## 5. BBMP WhatsApp flow state machine (`lib/flow.ts`, pure + tested)

`classifyInbound(text)` → `wants_photo | wants_location | wants_phone | complaint_filed | ack | greeting | unknown` + extracted `complaintId`
(regexes for `PSA-…`, `WM-…`, "complaint/request/reference number: X").

Actions per step:
- Start: send `Hi` → `greeted`.
- `greeted`: photo prompt → send geotagged image (captioned) → `photo_sent`; location prompt → send image anyway then text? (no: unknown → handoff) — only photo prompt continues; complaint id → done; unknown → `needs_attention`.
- `photo_sent`: location prompt → send location pin → `location_sent`; phone prompt → send phone → `phone_sent`; photo prompt repeated → resend image; complaint id → done; unknown → `needs_attention`.
- `location_sent`: phone prompt → send phone → `phone_sent`; location prompt repeated → send address text (max 2 retries); complaint id → done; unknown → `needs_attention`.
- `phone_sent`: complaint_filed → done (submitted, complaint_id if extracted); ack/greeting → wait; unknown → `needs_attention`.
- `needs_attention` keeps the session active: every inbound is re-classified; if it maps to an actionable intent for the current step the flow resumes automatically; admin can send a manual reply from the console.
- Timeouts while `sending`: `FLOW_TIMEOUT_MS` without a reply → `needs_attention` with a clear reason. One active report at a time; `MIN_SEND_GAP_MS` between outbound messages.

## 6. Security / privacy

- Phone numbers never exposed by public APIs. Admin routes require HMAC-signed httpOnly cookie set by PIN login.
- Bot actions (`pair`, `logout`, `reply`) are admin-only; worker processes only `bot_commands` rows.
- Outbound automation targets only `BBMP_WA_NUMBER`; rate limited; no bulk.
- Public tracker hides phone; optional "hide from public tracker" checkbox per report.
- Uploads limited to JPEG/PNG/WebP ≤ 6 MB, stored as UUID-ish report id files, served via API route.
- Clear disclaimer: independent citizen tool, not affiliated with BBMP/BSWML/GBA.

## 7. Ported legacy features

- **Waste Monitor + WardMap** (`/monitor`): simulated sample bins/trucks/weekly chart, filters, pause, CSV, KPIs, SVG map with live-coloured bin markers + drop-point markers (all sample data, clearly labelled).
- **Drop Points** (`/learn`): 6 drop points, open/closed by local hour, category filters, Maps directions.
- **Quiz** (`/learn`): 6 sorting questions, instant feedback, score, reset.
- **Ward Registry** (`/registry`): localStorage demo list of ward/officer contacts.
- **Officer console**: folded into `/admin` as status stages (Acknowledged / Crew dispatched / Resolved) with event log.

## 8. Out of scope (v1)

- Automatic submission to Sahaaya 2.0 (OTP/captcha-based).
- Multi-tenant onboarding / user accounts for citizens.
- Server-side image generation (canvas is client-side).
