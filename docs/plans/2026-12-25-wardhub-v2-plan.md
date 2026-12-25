# WardHub v2 — Implementation Plan

Date: 2026-12-25
Spec: `docs/superpowers/specs/2026-12-25-wardhub-v2-design.md`
Branch: `feat/wardhub-v2`

## Steps

1. **Scaffold Next.js 16 + TypeScript + Tailwind 4** in the repo (replace static files; git history keeps legacy). Add `.gitignore` (node_modules, .next, data/, .env.local), `.env.example`, `next.config.ts` (`serverExternalPackages: ['better-sqlite3']`), tsconfig paths `@/*`.
2. **Dependencies**: next, react, react-dom; better-sqlite3; baileys; pino; qrcode; exifr; lucide-react; dev: typescript, types, tailwindcss, @tailwindcss/postcss, tsx, concurrently, sharp (icon generation only).
3. **Docs**: spec + plan committed on branch.
4. **Core lib**:
   - `lib/types.ts` — shared types, categories, statuses, labels.
   - `lib/db.ts` — SQLite connection, schema init, query helpers (reports, events, wa_messages, bot_state, bot_commands, stats).
   - `lib/flow.ts` — pure BBMP WhatsApp flow classifier/decision + complaint id extraction + phone formatting.
   - `lib/format.ts` — fallback message builder, status labels, time-ago, wards/constants.
   - `lib/clea rit.ts` — CLEARIT client (GET CSRF/cookie, POST multipart, parse request_number).
   - `lib/auth.ts` — admin cookie sign/verify.
   - `lib/geocode.ts` — Nominatim reverse proxy with throttle + cache.
5. **API routes**: geocode; reports POST/GET; reports/[id] GET; reports/[id]/photo; reports/[id]/vote; stats; bot/status; admin login/logout; admin overview; admin command; admin report action.
6. **Bot worker** (`bot/index.ts`): pairing-code/QR linking, persistence, heartbeat, command execution, outbound queue + state machine, transcript logging, timeouts, CLEARIT hook. Manual reply command.
7. **Frontend shell**: globals.css design system (light/dark via CSS vars + `data-theme`), layout, header with mobile nav + theme toggle, footer, PWA manifest/icons/service worker registration.
8. **Pages**:
   - `/` home (ward facts, official channels, live stats, recent reports, feature links).
   - `/report` (PhotoStep: camera/upload → EXIF/live GPS → reverse geocode → canvas watermark; details form; submit).
   - `/tracker` + `/tracker/[id]` (live polling timeline, complaint id, fallback share/call/CLEARIT, vote, progress steps).
   - `/admin` (PIN login; bot link/unlink via pairing code; queue; transcript; manual reply; needs-attention; officer stage actions).
   - `/monitor` (ported Waste Monitor + WardMap as client components with simulated state).
   - `/learn` (ported Drop Points + Quiz + escalation guide).
   - `/registry` (ported localStorage registry).
9. **Tests**: `tests/flow.test.ts` (classifier, transitions, complaint-id extraction, phone formatting) and `tests/format.test.ts`; run via `tsx --test`.
10. **Verify**: `npm run test`, `npm run build`, start prod server, smoke-test API endpoints (create a report with a generated image, fetch it, geocode, stats, admin login/overview/bot status fallback, manual share text). Typecheck. Commit.
11. **README** update: what it is, setup, env, running bot, pairing steps, safety notes, test instructions.

## Risks / notes

- Baileys API details vary by version → verify against installed `baileys@7.3.0` type declarations before finalising the worker.
- Real BBMP bot wording is unknown → state machine handles common prompts; `needs_attention` + manual reply covers the rest.
- CLEARIT endpoint is unofficial → never auto-submit unless the per-report toggle is on; failures are non-fatal and logged.
- Windows dev: better-sqlite3 prebuilt binaries should install; `data/` directory auto-created.
