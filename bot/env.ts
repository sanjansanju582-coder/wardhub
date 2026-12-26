/**
 * Loads env files for the standalone bot worker process (Next.js only does
 * this automatically for the web server). Must be imported first.
 *
 * Local dev (`npm run dev` / `npm run bot`): .env.local, then .env, plus the
 * local SQLite database in data/.
 *
 * Hosted worker (`npm run bot:hosted`): tsx loads .env.hosted.local before this
 * module runs. That file sets WARDHUB_HOSTED=1 so the local dev env (which may
 * contain stale Vercel OIDC tokens) is NOT layered on top of it.
 */
import fs from 'node:fs'
import path from 'node:path'

const files = process.env.WARDHUB_HOSTED === '1' ? ['.env.hosted.local'] : ['.env.local', '.env']

for (const file of files) {
  const p = path.join(process.cwd(), file)
  if (fs.existsSync(p)) {
    try {
      process.loadEnvFile(p)
    } catch {
      // ignore malformed env files; defaults will be used
    }
  }
}
