import { createWriteStream, existsSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { paths, ensurePaths } from './paths'

/**
 * Tiny rotating logger. Keeps the most recent 5 MB in app.log and mirrors to
 * stdout so terminal users can follow along.
 */
let stream: ReturnType<typeof createWriteStream> | null = null
let bytes = 0
const MAX_BYTES = 5 * 1024 * 1024

function ensureStream(): ReturnType<typeof createWriteStream> {
  if (!stream) {
    ensurePaths()
    const file = join(paths.logs, 'app.log')
    try {
      bytes = existsSync(file) ? statSync(file).size : 0
    } catch {
      bytes = 0
    }
    stream = createWriteStream(file, { flags: 'a' })
  }
  return stream
}

export function log(level: 'info' | 'warn' | 'error' | 'debug', message: string, meta?: unknown): void {
  const line = `${new Date().toISOString()} [${level.toUpperCase()}] ${message}${
    meta === undefined ? '' : ' ' + safeJson(meta)
  }\n`

  if (level === 'error') console.error(line.trimEnd())
  else if (level === 'warn') console.warn(line.trimEnd())
  else if (process.env.HOSTHIVE_DEBUG) console.log(line.trimEnd())

  try {
    const s = ensureStream()
    s.write(line)
    bytes += Buffer.byteLength(line)
    if (bytes > MAX_BYTES) {
      s.end()
      stream = null
      renameSync(join(paths.logs, 'app.log'), join(paths.logs, 'app.old.log'))
    }
  } catch {
    /* Logging must never take the app down. */
  }
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export const logger = {
  info: (m: string, meta?: unknown) => log('info', m, meta),
  warn: (m: string, meta?: unknown) => log('warn', m, meta),
  error: (m: string, meta?: unknown) => log('error', m, meta),
  debug: (m: string, meta?: unknown) => log('debug', m, meta)
}
