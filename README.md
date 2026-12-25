# WardHub — Ward 41, V.V. Puram

**Report garbage in seconds. Fixed in the open.**

WardHub is a civic reporting app for **Ward 41, V.V. Puram (Bengaluru)**. A citizen takes a photo of garbage, WardHub stamps it
with GPS coordinates, address and IST time **on the device**, then a WhatsApp bot linked to the operator's own number sends the
complaint to the **official BBMP / BSWML WhatsApp chatbot (+91 94481 97197)** and tracks the official complaint number in a
public tracker.

WardHub is an independent citizen project. It is **not affiliated with BBMP, BSWML, GBA or the Government of Karnataka**.

---

## What's in v2

| Route | What it does |
|---|---|
| `/` | Ward facts, official channels, live stats, recent reports, bot availability |
| `/report` | Camera/upload → EXIF or live GPS → address lookup → watermarked JPEG → details → submit |
| `/tracker` | Public list of Ward 41 reports with status, complaint numbers and "I see this too" backing |
| `/tracker/[id]` | Live timeline, progress steps, manual one-tap WhatsApp share fallbacks, vote, escalation links |
| `/admin` | PIN-gated operator console: link/unlink the WhatsApp bot, report queue, officer stages, chat transcript, manual reply |
| `/monitor` | Ported from the old demo: simulated smart-bin levels, trucks, weekly tonnage and interactive WardMap (**sample data**) |
| `/learn` | Ported: 6 drop points with opening hours, a 6-question sorting quiz, and an escalation guide |
| `/registry` | Ported: a private browser-only contact book for ward numbers |

Everything is installable as a PWA (manifest + icons + minimal service worker).

### How a report travels

```
Citizen fills /report
  → browser reads GPS from photo EXIF (exifr) or live geolocation
  → reverse-geocodes via /api/geocode (Nominatim proxy, throttled + cached)
  → burns address, lat/lng, IST timestamp, Ward 41 into the photo on a canvas, re-encodes as ≤1.8 MB JPEG
  → POST /api/reports (stored in SQLite + data/uploads, status "queued")
Bot worker (bot/index.ts, separate Node process)
  → claims the next queued report, one at a time, with a gap between sends
  → messages the BBMP chatbot "Hi", follows its prompts:
       photo prompt    → sends the watermarked image with a caption
       location prompt → sends a real WhatsApp location pin
       phone prompt    → sends the reporter's number with the complaint summary
  → reads the reply, extracts the complaint number (e.g. PSA-2026-00236), marks "submitted"
  → if the bot says something unexpected or stalls → "needs_attention", with transcript in /admin
Citizen / operator
  → sees live progress on /tracker/[id]
  → can always share the geotagged photo + text manually via the phone's share sheet, wa.me, or call 1533
  → operator can record the complaint number, mark submitted manually, advance ward stages, retry, reply to the chat
```

---

## Quick start

Requirements: Node 22+, npm, and a WhatsApp number on a phone (for the bot).

```powershell
npm install
Copy-Item .env.example .env.local    # then edit ADMIN_PIN and SESSION_SECRET
npm run dev                          # Next.js dev server + WhatsApp bot worker together
```

Open <http://localhost:3000>. The bot worker prints its log to the same terminal.

Other commands:

| Command | Purpose |
|---|---|
| `npm run dev:web` | Web app only |
| `npm run dev:bot` / `npm run bot` | WhatsApp bot worker only |
| `npm run build` / `npm start` | Production build / production server |
| `npm test` | Unit tests (`lib/flow.ts` state machine, 22 tests) |
| `npm run typecheck` | TypeScript check |
| `npm run icons` | Regenerate PWA icons from the built-in SVG (uses `sharp`) |

> The bot worker must be running **while reports are being auto-submitted**. Without it, reports stay queued and the tracker
> offers the manual share fallback.

---

## Linking the WhatsApp bot (pairing code)

1. Start the app and worker (`npm run dev`).
2. Open `/admin` and sign in with `ADMIN_PIN` (default in `.env.example`: `2026`).
3. Enter your WhatsApp number with country code (e.g. `919876543210`) and click **Request pairing code**.
4. An 8-character code (e.g. `ABCD-EFGH`) appears in the console. On the phone with that number open
   **WhatsApp → Settings → Linked devices → Link a device → Link with phone number** and type the code.
   A QR fallback is shown too.
5. The status turns **Connected**. Send a test report from `/report` and watch the progress on its tracker page.

Notes:

- **Use a dedicated number if you can.** The connection uses [Baileys](https://github.com/WhiskeySockets/Baileys), an
  unofficial WhatsApp Web client. WhatsApp's terms forbid unofficial clients and a linked number can be banned. WardHub limits
  risk: one report at a time, a minimum gap between outbound messages, and the bot **only ever messages the BBMP chatbot**.
- Keep the worker machine awake and online while auto-submission should work. If it restarts, reports that were mid-send are
  flagged **needs_attention** rather than silently retried.
- If the installed stock WhatsApp or the official WhatsApp Business app is using the same number on the phone, pairing still
  works — the bot is just another linked device.
- Unlink from `/admin` (**Unlink number**) or from the phone (Linked devices → Log out), which deletes the session from
  `data/bot-auth/`.

---

## Environment variables

Copy `.env.example` to `.env.local`. Both the Next.js server and the bot worker load `.env.local`.

| Variable | Default / example | Notes |
|---|---|---|
| `ADMIN_PIN` | `2026` | Operator PIN for `/admin`. **Change this.** |
| `SESSION_SECRET` | random string | Signs the admin cookie (HMAC, 12 h). **Change this.** |
| `BBMP_WA_NUMBER` | `919448197197` | Official BBMP/BSWML waste WhatsApp chatbot, digits only |
| `FLOW_TIMEOUT_MS` | `180000` | How long the bot waits for the next BBMP reply before flagging a report |
| `BOT_POLL_MS` | `2000` | How often the worker polls the database |
| `MIN_SEND_GAP_MS` | `4000` | Minimum gap between outbound bot messages |
| `NOMINATIM_USER_AGENT` | `WardHub/2.0 (…)` | Nominatim requires a meaningful User-Agent |
| `CLEARIT_ENABLED` | `1` | Set `0` to hide/disable the optional CLEARIT portal submission entirely |
| `WARDHUB_DATA_DIR` | `./data` | Optional: move SQLite, uploads and bot auth elsewhere |

---

## Official channels (verified December 2026)

| Channel | Where | Use |
|---|---|---|
| BBMP/BSWML WhatsApp chatbot | **+91 94481 97197** | Say "Hi" → photo → location → phone → complaint number. Primary automated channel. |
| BBMP helpline | **1533** (24×7 toll-free) | Fallback and escalation |
| Namma Bengaluru / Sahaaya 2.0 | <https://nammabengaluru.org.in/> | Grievance portal / app with OTP login |
| BSWML CLEARIT | <https://bswmlclearit.com/citizen> | Public citizen form: pin + photo (JPG/PNG ≤ 2 MB) → `PSA-…` request number |
| Janaspandana iPGRS | <https://ipgrs.karnataka.gov.in> | State-level grievance escalation |
| BBMP | <https://www.bbmp.gov.in> | Corporation site |

Ward 41 facts used in the UI: Gandhinagara zone, Chickpet assembly constituency, PIN 560004, Bengaluru Central City
Corporation (GBA).

### Optional: CLEARIT portal submission

When a citizen ticks **"Also file on the BSWML CLEARIT portal"** on `/report`, the worker also submits the report through
CLEARIT's public citizen form (GET form → CSRF token → multipart POST with lat/lng, address and the ≤ 2 MB JPEG) and stores
the returned request number. This is **off by default per report**, clearly labelled *experimental* in the UI, and is an
unofficial integration of a public form — it can break if the portal changes. Set `CLEARIT_ENABLED=0` to disable it.

---

## How the bot handles the conversation

The decision logic lives in [`lib/flow.ts`](lib/flow.ts) and is pure + unit-tested (`tests/flow.test.ts`, `npm test`):

- `classifyInbound(text)` detects photo / location / phone prompts, complaint-filed replies, acknowledgements and greetings,
  and extracts complaint numbers (`PSA-…`, `WM-…`, or "complaint number: …").
- The state machine steps through `none → starting → greeted → photo_sent → location_sent → phone_sent → done`, with
  bounded resends (`MAX_RESENDS = 2`), e.g. if the bot asks for the photo twice, or asks for location before anything else
  (the image is sent first).
- Anything unexpected marks the report **needs_attention** and keeps it there so the operator can read the transcript and send
  a manual reply from `/admin`.
- The bot only processes messages from the BBMP chat, ignores its own outgoing messages, and batches bursty replies.
- Every message in and out is stored in `wa_messages` and shown in `/admin → WhatsApp chat`.

If the bot is offline or a report needs attention, `/tracker/[id]` gives the citizen a **Share photo + text** button (Web Share
API with the geotagged image and complaint text; on desktop it downloads the photo, copies the text and opens the chat) plus
**Open chat + text**, **Copy text**, **Call 1533** and **CLEARIT**.

---

## Data, privacy and security

- Storage is local: SQLite at `data/wardhub.db` (WAL) and uploaded photos in `data/uploads/`. Both are gitignored.
- Public endpoints (`/api/reports`, `/api/reports/[id]`, photo route) never return the reporter's name or phone. Coordinates
  are rounded to 4 decimal places (~11 m) for the public view. The public tracker only shows reports marked public.
- Phone numbers, transcripts and bot control are only available through `/api/admin/*`, which requires the HMAC-signed
  `httpOnly` cookie set by PIN login. Login is rate-limited (8 attempts / 15 min), report creation 12 / 10 min per IP.
- Uploads are validated by magic bytes (JPEG/PNG/WebP, ≤ 6 MB) and served through a route with a strict report-ID pattern.
- The service worker caches only `/_next/static/*` and `/icons/*`; it never caches `/api/*` or `/admin`.
- Bot actions (`pair`, `logout`, `reconnect`, `reply`) are queued in `bot_commands`; the worker only talks to `BBMP_WA_NUMBER`.
- Free-text reply from `/admin` is sent only to the BBMP chat, never to arbitrary numbers.
- **Operator notes actions in WardHub's own tracker only** — marking stages or complaint numbers does not change anything in
  BBMP's systems.

---

## Project structure

```
app/
  layout.tsx, globals.css, page.tsx      shell, design tokens, home
  report/, tracker/, tracker/[id]/       citizen flow + live public tracker
  admin/                                 operator console
  monitor/, learn/, registry/            ported legacy demo features
  api/
    reports/, reports/[id]/{,photo,vote} reports API
    geocode/, stats/, bot/status/        public helpers
    admin/{login,logout,overview,command,report}/  operator API
bot/
  index.ts                               Baileys worker: pairing/QR, flow runner, commands, CLEARIT, heartbeat
  env.ts                                 loads .env.local for the worker
lib/
  db.ts                                  better-sqlite3 schema + queries
  flow.ts                                pure WhatsApp conversation state machine
  format.ts                              IST formatting, map/wa links, complaint text builders
  geocode.ts, clearit.ts, auth.ts, rate.ts, types.ts, sample.ts
components/                              client UI (ReportForm, TrackerDetail, AdminClient, MonitorClient, …)
tests/flow.test.ts                       22 unit tests for lib/flow.ts
scripts/gen-icons.mjs                    PWA icon generator
docs/superpowers/specs/…                 design spec
docs/plans/…                             implementation plan
```

Legacy demo files (`index.html`, `app.js`, `style.css`) remain in git history on `main`; their features were ported to the
pages above.

---

## Limitations & honest caveats

- **The BBMP chatbot's wording is not documented** and may change or go offline. The flow is keyword-driven, hands off to a
  human when confused, and never invents a complaint number.
- **Unofficial WhatsApp automation** carries a ban risk for the linked number (see above).
- **Nominatim** reverse geocoding is best-effort: 1 request/second, cached 24 h, and an address is optional — coordinates still
  go into the watermark.
- **Sample data**: the Waste Monitor, trucks, tonnage and drop-point list on `/monitor` and `/learn` are illustrative demo data
  carried over from the old site and are labelled as such. The "open reports" figure and all tracker data are live.
- **PWA**: installable, with icons and a minimal service worker; there is no full offline report queue (photos need network to
  upload).
- The `/monitor` sample bins and `/registry` contacts from the original demo are not verified official data.

---

## License

ISC (see `package.json`).
