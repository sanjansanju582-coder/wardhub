# WardHub: Ward 41, V.V. Puram

WardHub is a civic reporting app for **Ward 41, V.V. Puram (Bengaluru)**. A citizen takes a photo of garbage; WardHub adds the GPS
coordinates, address and IST time to the image **on the device**, then a WhatsApp bot linked to the operator's own number sends
the complaint to the **official BBMP / BSWML WhatsApp chatbot (+91 94481 97197)** and records the complaint number in a public
tracker.

WardHub is an independent citizen project. It is **not affiliated with BBMP, BSWML, GBA or the Government of Karnataka**.

---

## Pages

| Route | What it does |
|---|---|
| `/` | Ward facts, official channels, live stats, recent reports, bot status |
| `/report` | Take or upload a photo, read GPS from EXIF or live location, look up the address, watermark the JPEG, add details, submit |
| `/tracker` | Public list of Ward 41 reports with status, complaint numbers and "I see this too" backing |
| `/tracker/[id]` | Live timeline, progress steps, manual WhatsApp share fallbacks, vote, escalation links |
| `/admin` | PIN-gated operator console: link or unlink the bot, report queue, officer stages, chat transcript, manual reply |
| `/monitor` | Waste monitor and WardMap (simulated sample data, carried over from the old demo) |
| `/learn` | Drop points (sample data), a 6-question sorting quiz, and an escalation guide |
| `/registry` | Browser-only contact book for ward numbers |

The app is also a PWA (manifest, icons, minimal service worker).

### How a report travels

```
Citizen fills /report
  -> browser reads GPS from photo EXIF (exifr) or live geolocation
  -> reverse-geocodes via /api/geocode (Nominatim proxy, throttled and cached)
  -> draws address, lat/lng, IST time and ward onto the photo on a canvas, re-encodes to a <=1.8 MB JPEG
  -> POST /api/reports (status "queued")
       local dev: SQLite row in data/wardhub.db + photo in data/uploads/
       hosted (Vercel): row in Turso + private photo in Vercel Blob

Bot worker (bot/index.ts, separate Node process sharing lib/db.ts)
  -> local dev: same SQLite file + data/uploads folder as the web app
  -> hosted: talks to the same Turso database + private Vercel Blob store as Vercel
  -> claims the next queued report, one at a time, with a gap between sends
  -> messages the BBMP chatbot "Hi" and follows its prompts:
       photo prompt    -> sends the watermarked image with a caption
       location prompt -> sends a real WhatsApp location pin
       phone prompt    -> sends the reporter's number with the complaint summary
  -> reads the reply, extracts the complaint number (e.g. PSA-2026-00236), marks the report "submitted"
  -> if the bot says something unexpected or stalls, marks it "needs_attention" with the transcript in /admin

Citizen and operator
  -> follow live progress on /tracker/[id]
  -> can always share the geotagged photo and text by hand via the share sheet, wa.me, or call 1533
  -> operator can record a complaint number, mark submitted, advance ward stages, retry, or reply in the chat
```

---

## Run it locally

Requirements: Node 22+, npm, and a phone with WhatsApp (for the bot).

```powershell
npm install
Copy-Item .env.example .env.local    # then edit ADMIN_PIN and SESSION_SECRET
npm run dev                          # Next.js dev server + WhatsApp bot worker together
```

Open <http://localhost:3000>. The bot worker logs to the same terminal.

| Command | Purpose |
|---|---|
| `npm run dev` | Web app and bot worker together |
| `npm run dev:web` | Web app only |
| `npm run dev:bot` / `npm run bot` | WhatsApp bot worker only (local SQLite data) |
| `npm run bot:hosted` | WhatsApp bot worker for the hosted site (Turso + Blob from `.env.hosted.local`, see below) |
| `npm run build` then `npm start` | Production build and server (run the bot separately with `npm run bot`) |
| `npm test` | Unit tests for the WhatsApp flow state machine (22 tests) |
| `npm run typecheck` | TypeScript check |
| `npm run icons` | Regenerate PWA icons from the built-in SVG (uses `sharp`) |

The bot worker has to be running while reports are being auto-submitted. Without it, reports stay queued and the tracker shows
the manual share fallback.

---

## Hosted deployment (Vercel)

Live site: <https://wardhub-lake.vercel.app> (Vercel project `krithikmcodes-projects/wardhub`).

The Next.js app runs on Vercel, with data moving off local disk:

- **Database**: Turso (libSQL). `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are added by the Vercel Turso integration.
  When `TURSO_DATABASE_URL` is set, `lib/db.ts` uses Turso instead of SQLite. Locally (no Turso env) it falls back to
  `lib/db-local.ts` and the same `data/wardhub.db` file the bot worker uses.
- **Photos**: private Vercel Blob store `wardhub-uploads`. When `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` is set,
  `lib/photos.ts` writes photos to Blob and reads them back through the authenticated photo route. Otherwise photos stay in
  `data/uploads/`.
- **Required env vars** on Vercel (Production and Preview): `ADMIN_PIN`, `SESSION_SECRET`, `BBMP_WA_NUMBER`,
  `NOMINATIM_USER_AGENT`. HTTPS-only admin cookies are automatic on Vercel. Production uses the Turso and Blob env vars
  already connected to the project.

Redeploy with:

```powershell
vercel deploy --prod --yes
```

**What does not run on Vercel:** the WhatsApp bot worker is a long-running Baileys process with a persistent
WhatsApp session (`bot-auth`). Serverless functions cannot host it. The worker itself now speaks the same async
data layer as the web app, so it can run against the hosted Turso database + Blob store from any computer (or a
persistent Node host) that stays online. While no worker is sending heartbeats, the hosted hero and `/admin` show the
bot as offline, **Request pairing code** stays disabled, and reports stay queued for manual share (`Share photo + text`,
`Open chat + text`, call 1533) until a worker is started.

#### Run the worker for the hosted site

On the computer that will run the bot (it must stay awake and online while auto-submission should work):

1. `vercel login` and `vercel link` to the WardHub project, then `vercel env pull .env.vercel.local --environment production`.
2. Create `.env.hosted.local` (gitignored) with:

   ```ini
   WARDHUB_HOSTED=1
   TURSO_DATABASE_URL=...        # from .env.vercel.local
   TURSO_AUTH_TOKEN=...          # from .env.vercel.local
   BLOB_READ_WRITE_TOKEN=...     # from .env.vercel.local (static read-write token for wardhub-uploads)
   BBMP_WA_NUMBER=919448197197
   CLEARIT_ENABLED=0
   BOT_AUTH_DIR=data/bot-auth-hosted
   ```

   The static `BLOB_READ_WRITE_TOKEN` is written to the Vercel project with
   `vercel storage update wardhub-uploads --add-rw-token --environment production --environment preview --environment development --yes`.
   If your `.env.local` has Turso/Blob variables, do not copy those into `.env.hosted.local`; the hosted profile
   deliberately skips `.env.local`.
3. `npm run bot:hosted`. The log shows `data store: remote (Turso + Blob)` and the deployed `/admin` should switch to
   **Worker running** within a few seconds. Pair the number from the deployed `/admin` as described below.

The WhatsApp session for the hosted worker is kept locally in `data/bot-auth-hosted/` (separate from the local dev
worker's `data/bot-auth/`). To run the worker on a cloud host instead, deploy `bot/index.ts` as a long-running Node
service with the same environment variables and persistent storage mounted for `BOT_AUTH_DIR`.

The hosted app was checked with HTTP smoke tests and a real Chrome (Playwright) run covering home, photo upload with
live GPS, watermark, submission, tracker voting, `/admin` PIN login, operator hide/cancel and anonymous hidden-report 404s.

### Pair the WhatsApp bot

1. Start a worker: `npm run dev` for local development (web + bot on <http://localhost:3000>), or
   `npm run bot:hosted` to serve the deployed site (<https://wardhub-lake.vercel.app>).
2. Open `/admin` and sign in with `ADMIN_PIN` (the example file uses `2026`). The **Request pairing code** button is
   enabled only while the worker is sending heartbeats (**Worker running**).
3. Enter your WhatsApp number with country code (e.g. `919876543210`) and click **Request pairing code**.
4. An 8-character code (e.g. `ABCD-EFGH`) appears in the console. On the phone with that number open
   **WhatsApp > Settings > Linked devices > Link a device > Link with phone number** and enter the code.
   A QR code is shown as a fallback.
5. The status turns **Connected**. Send a test report from `/report` and watch its tracker page.

Notes:

- **Use a dedicated number if you can.** The connection uses [Baileys](https://github.com/WhiskeySockets/Baileys), an
  unofficial WhatsApp Web client. WhatsApp's terms forbid unofficial clients and a linked number can be banned. WardHub limits
  the risk: one report at a time, a minimum gap between outgoing messages, and the bot only ever messages the BBMP chatbot.
- Keep the worker machine awake and online while auto-submission should work. If the worker restarts mid-send, that report is
  flagged **needs_attention** rather than retried silently.
- To unlink, use **Unlink number** on `/admin` or log out the linked device from the phone. The session files in
  `data/bot-auth/` (local worker) or `data/bot-auth-hosted/` (hosted worker) are deleted.
- Only one worker should be linked to the WhatsApp number, and only one worker should run against the hosted database at
  a time. It keeps the deployed site's pairing and auto-send working only while that worker process (and its computer) is
  online.

---

## Environment variables

Copy `.env.example` to `.env.local`. Both the Next.js server and the bot worker load it.

| Variable | Default / example | Notes |
|---|---|---|
| `ADMIN_PIN` | `2026` | Operator PIN for `/admin`. Change this. |
| `SESSION_SECRET` | random string | Signs the admin cookie (HMAC, 12 h). Change this. |
| `BBMP_WA_NUMBER` | `919448197197` | Official BBMP/BSWML waste WhatsApp chatbot, digits only |
| `FLOW_TIMEOUT_MS` | `180000` | How long the bot waits for the next BBMP reply before flagging a report |
| `BOT_POLL_MS` | `2000` | How often the worker polls the database |
| `MIN_SEND_GAP_MS` | `4000` | Minimum gap between outgoing bot messages |
| `NOMINATIM_USER_AGENT` | `WardHub/2.0 (...)` | Nominatim requires a meaningful User-Agent |
| `CLEARIT_ENABLED` | `1` | Set `0` to disable the optional CLEARIT portal submission entirely |
| `WARDHUB_DATA_DIR` | `./data` | Optional: move SQLite, uploads and bot auth elsewhere (local mode) |
| `TURSO_DATABASE_URL` | unset | Hosted mode: Turso database URL. When set, the web app uses Turso instead of local SQLite |
| `TURSO_AUTH_TOKEN` | unset | Turso auth token (paired with the URL) |
| `BLOB_STORE_ID` / `BLOB_READ_WRITE_TOKEN` | unset | Hosted mode: store photos in Vercel Blob instead of `data/uploads` |

---

## Test it

Automated checks:

```powershell
npm test             # 22 unit tests: prompt classification, flow transitions, complaint number extraction, phone formatting
npm run typecheck    # TypeScript
npm run build        # production build (the fs/zlib warnings from the Baileys package are harmless)
```

Manual walkthrough (no WhatsApp pairing needed):

1. Run `npm run dev` and open <http://localhost:3000>. The header shows whether the bot is online.
2. Go to `/report`. Pick the category "Overflowing bin", enter a short description, a landmark and a 10-digit mobile number.
   When the photo step asks for location, allow it or upload a photo with no GPS (live location is used). The geotagged preview
   shows coordinates, address and IST time.
3. Submit. You land on `/tracker/[id]`, which shows the queued status and a "Send it yourself" panel. With the bot offline the
   report stays queued there; with a linked bot it moves to "submitted" and shows the BBMP complaint number.
4. Open `/tracker` and confirm the report is listed. Tap "I see this too" to add one vote.
5. Open `/admin`, enter your PIN, and confirm the report appears in the queue. You can record a complaint number, mark it
   submitted, set officer stages, or reply in the chat.
6. Check `/monitor` and `/learn` load with their sample data, and `/registry` keeps entries after a reload.
7. Optional: file a test report against a real, unresolved garbage spot near you with the bot linked, to confirm the live
   BBMP chatbot conversation end to end.

---

## Official channels (checked December 2026)

| Channel | Where | Use |
|---|---|---|
| BBMP/BSWML WhatsApp chatbot | **+91 94481 97197** | Say "Hi", send photo, location, phone number, get a complaint number. Primary automated channel. |
| BBMP helpline | **1533** (24x7 toll-free) | Fallback and escalation |
| Namma Bengaluru / Sahaaya 2.0 | <https://nammabengaluru.org.in/> | Grievance portal and app with OTP login |
| BSWML CLEARIT | <https://bswmlclearit.com/citizen> | Public citizen form: pin, address, photo (JPG/PNG up to 2 MB), returns a `PSA-...` request number |
| Janaspandana iPGRS | <https://ipgrs.karnataka.gov.in> | State-level grievance escalation |
| BBMP | <https://www.bbmp.gov.in> | Corporation site |

Ward 41 facts used in the UI: Gandhinagara zone, Chickpet assembly constituency, PIN 560004, Bengaluru Central City Corporation
(GBA).

### Optional CLEARIT portal submission

When a citizen ticks **"Also file on the BSWML CLEARIT portal"** on `/report`, the worker also submits the report through
CLEARIT's public citizen form (form fetch, CSRF token, multipart POST with lat/lng, address and the JPEG) and stores the
returned request number. This is off by default per report, labelled experimental in the UI, and is an unofficial integration
of a public form, so it can break if the portal changes. Set `CLEARIT_ENABLED=0` to disable it.

---

## How the bot handles the conversation

The decision logic is in [`lib/flow.ts`](lib/flow.ts) and is pure and unit-tested (`tests/flow.test.ts`):

- `classifyInbound(text)` detects photo, location and phone prompts, complaint-filed replies, acknowledgements and greetings,
  and extracts complaint numbers (`PSA-...`, `WM-...`, or "complaint number: ...").
- The state machine steps through `none -> starting -> greeted -> photo_sent -> location_sent -> phone_sent -> done`, with
  bounded resends (`MAX_RESENDS = 2`). If the bot asks for location before anything else, the image is sent first.
- Anything unexpected marks the report **needs_attention** and keeps it there so the operator can read the transcript and send
  a manual reply from `/admin`.
- The bot only processes messages from the BBMP chat, ignores its own outgoing messages, and batches bursty replies.
- Every message in and out is stored in `wa_messages` and shown in `/admin` under "Messages with the BBMP chatbot".

If the bot is offline or a report needs attention, `/tracker/[id]` offers **Share photo** (Web Share API with the geotagged
image and complaint text; on desktop it downloads the photo, copies the text and opens the chat), **Open chat + text**,
**Copy text**, **Call 1533** and **CLEARIT**.

---

## Data, privacy and security

- Locally, storage is SQLite at `data/wardhub.db` (WAL) and uploaded photos in `data/uploads/`. Both are gitignored.
  On Vercel, the same tables live in Turso and photos live in a private Vercel Blob store; the app talks to both only from
  server-side route handlers.
- Report photos are served with `Cache-Control: private, max-age=300` and `Vercel-CDN-Cache-Control: no-store`, so hiding a
  report in `/admin` stops anonymous photo access immediately (verified on the hosted deployment).
- Public endpoints (`/api/reports`, `/api/reports/[id]`, photo route) never return the reporter's name or phone. Coordinates
  are rounded to 4 decimal places (about 11 m) for the public view. The public tracker only shows reports marked public.
- Phone numbers, transcripts and bot control are only available through `/api/admin/*`, which requires the HMAC-signed
  `httpOnly` cookie set by PIN login. Login is rate-limited (8 attempts per 15 min), report creation 12 per 10 min per IP.
- Uploads are validated by magic bytes (JPEG/PNG/WebP, up to 6 MB) and served through a route with a strict report-ID pattern.
- The service worker caches only `/_next/static/*` and `/icons/*`; it never caches `/api/*` or `/admin`.
- Bot actions (`pair`, `logout`, `reconnect`, `reply`) are queued in `bot_commands`; the worker only talks to `BBMP_WA_NUMBER`.
- Free-text replies from `/admin` go only to the BBMP chat, never to arbitrary numbers.
- Operator actions update WardHub's own tracker only. Marking stages or complaint numbers does not change anything in BBMP's
  systems.

---

## Project structure

```
app/
  layout.tsx, globals.css, page.tsx        shell, design tokens, home
  report/, tracker/, tracker/[id]/         citizen flow and public tracker
  admin/                                   operator console
  monitor/, learn/, registry/              features carried over from the old demo
  api/
    reports/, reports/[id]/{,photo,vote}   reports API
    geocode/, stats/, bot/status/          public helpers
    admin/{login,logout,overview,command,report}/  operator API
bot/
  index.ts                                 Baileys worker: pairing/QR, flow runner, commands, CLEARIT, heartbeat
  env.ts                                   loads .env.local (or .env.hosted.local with WARDHUB_HOSTED=1) for the worker
lib/
  db.ts                                    async data layer: Turso on Vercel, local SQLite in dev
  db-local.ts                              better-sqlite3 schema and queries used when TURSO_DATABASE_URL is unset
  photos.ts                                local uploads or private Vercel Blob
  flow.ts                                  WhatsApp conversation state machine
  format.ts                                IST formatting, map/wa links, complaint text builders
  geocode.ts, clearit.ts, auth.ts, rate.ts, types.ts, sample.ts
components/                                client UI (ReportForm, TrackerDetail, AdminClient, MonitorClient, ...)
tests/flow.test.ts                         22 unit tests for lib/flow.ts
scripts/gen-icons.mjs                      PWA icon generator
docs/superpowers/specs/...                 design spec
docs/plans/...                             implementation plan
```

The old static demo (`index.html`, `app.js`, `style.css`) is preserved on `main`; its features were ported to the pages above.

---

## Limitations and caveats

- **The BBMP chatbot's wording is not documented** and may change or go offline. The flow is keyword-driven, hands off to a
  human when it does not recognise a reply, and never invents a complaint number.
- **Unofficial WhatsApp automation** carries a ban risk for the linked number (see above).
- **Nominatim** reverse geocoding is best-effort: 1 request per second, cached for 24 h, and an address is optional because
  coordinates still go into the watermark.
- **Sample data**: the smart bins, trucks, tonnage and drop points on `/monitor` and `/learn` are illustrative demo data from
  the old site and are labelled as such. Tracker data and report counts are live.
- **PWA**: installable, with icons and a minimal service worker; there is no offline report queue, because photos need a
  network connection to upload.
- The `/registry` contacts from the original demo are not verified official data.
- **Vercel bot**: Vercel serverless functions cannot host the long-running Baileys worker, so auto-send on the hosted
  site works only while `npm run bot:hosted` (or a persistent Node host) is running against Turso + Blob.

---

## License

ISC (see `package.json`).
