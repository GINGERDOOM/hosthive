import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { dirname } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { logger } from './logger'

export interface DownloadOptions {
  onProgress?: (received: number, total: number) => void
  signal?: AbortSignal
  headers?: Record<string, string>
  timeoutMs?: number
}

/** Download a file with redirect support, progress reporting and atomic rename. */
export async function downloadFile(url: string, dest: string, options: DownloadOptions = {}): Promise<void> {
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  options.signal?.addEventListener('abort', onAbort, { once: true })
  const timeout = options.timeoutMs
    ? setTimeout(() => controller.abort(new Error('Download timed out')), options.timeoutMs)
    : null

  mkdirSync(dirname(dest), { recursive: true })
  const part = `${dest}.part`

  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': 'HostHive/1.2 (+https://github.com/GINGERDOOM/hosthive)',
        ...options.headers
      }
    })

    if (!response.ok || !response.body) {
      throw new Error(`Download failed (${response.status} ${response.statusText}) for ${url}`)
    }

    const total = Number(response.headers.get('content-length') ?? 0)
    let received = 0
    let lastReport = 0

    const body = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0])
    body.on('data', (chunk: Buffer) => {
      received += chunk.length
      const now = Date.now()
      if (options.onProgress && (now - lastReport > 150 || received === total)) {
        lastReport = now
        options.onProgress(received, total)
      }
    })

    await pipeline(body, createWriteStream(part))
    if (existsSync(dest)) rmSync(dest, { force: true })
    renameSync(part, dest)
    options.onProgress?.(received, total || received)
    logger.info(`Downloaded ${dest} (${(statSync(dest).size / 1024 / 1024).toFixed(1)} MB)`)
  } catch (err) {
    rmSync(part, { force: true })
    if (controller.signal.aborted && !(options.signal?.aborted)) {
      throw new Error(`Download timed out: ${url}`)
    }
    throw err
  } finally {
    if (timeout) clearTimeout(timeout)
    options.signal?.removeEventListener('abort', onAbort)
  }
}

export async function fetchJson<T>(url: string, timeoutMs = 20000): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'user-agent': 'HostHive/1.2', accept: 'application/json' }
    })
    if (!response.ok) throw new Error(`${response.status} ${response.statusText} from ${url}`)
    return (await response.json()) as T
  } finally {
    clearTimeout(timeout)
  }
}

export function humanBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}
