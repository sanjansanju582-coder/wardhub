/**
 * Loads .env.local / .env for the standalone bot worker process (Next.js only
 * does this automatically for the web server). Must be imported first.
 */
import fs from 'node:fs'
import path from 'node:path'

for (const file of ['.env.local', '.env']) {
  const p = path.join(process.cwd(), file)
  if (fs.existsSync(p)) {
    try {
      process.loadEnvFile(p)
    } catch {
      // ignore malformed env files; defaults will be used
    }
  }
}
