import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import extract from 'extract-zip'
import { paths, ensurePaths } from './paths'
import { downloadFile } from './download'
import { logger } from './logger'

/**
 * SteamCMD bootstrap + app installer. Runs headless, anonymous-only; games that
 * require an owned Steam account are intentionally not supported here.
 */

let bootstrapping: Promise<string> | null = null

function steamcmdExecutable(): string {
  return process.platform === 'win32' ? join(paths.steamcmd, 'steamcmd.exe') : join(paths.steamcmd, 'steamcmd.sh')
}

async function bootstrap(): Promise<string> {
  ensurePaths()
  const exe = steamcmdExecutable()
  if (existsSync(exe)) return exe

  mkdirSync(paths.steamcmd, { recursive: true })
  const base = 'https://steamcdn-a.akamaihd.net/client/installer'
  const url =
    process.platform === 'win32'
      ? `${base}/steamcmd.zip`
      : process.platform === 'darwin'
        ? `${base}/steamcmd_osx.tar.gz`
        : `${base}/steamcmd_linux.tar.gz`

  logger.info(`Bootstrapping SteamCMD from ${url}`)
  const archive = join(paths.tools, process.platform === 'win32' ? 'steamcmd.zip' : 'steamcmd.tar.gz')
  await downloadFile(url, archive)

  if (process.platform === 'win32') {
    await extract(archive, { dir: paths.steamcmd })
  } else {
    await new Promise<void>((resolve, reject) => {
      const child = spawn('tar', ['-xzf', archive, '-C', paths.steamcmd], { stdio: 'inherit' })
      child.on('error', reject)
      child.on('close', (code) =>
        code === 0 ? resolve() : reject(new Error(`Could not extract SteamCMD (tar exited ${code})`))
      )
    })
    try {
      chmodSync(join(paths.steamcmd, 'steamcmd.sh'), 0o755)
    } catch {
      /* ignore */
    }
  }
  rmSync(archive, { force: true })

  if (!existsSync(exe)) throw new Error('SteamCMD failed to install (steamcmd executable missing).')
  return exe
}

export function ensureSteamcmd(): Promise<string> {
  if (!bootstrapping) {
    bootstrapping = bootstrap().catch((err) => {
      bootstrapping = null
      throw err
    })
  }
  return bootstrapping
}

export interface SteamInstallOptions {
  appId: string
  branch?: string
  installDir: string
  onProgress?: (percent: number, message: string) => void
  onLine?: (line: string) => void
  signal?: AbortSignal
  validate?: boolean
}

export async function installWithSteamcmd(options: SteamInstallOptions): Promise<void> {
  const exe = await ensureSteamcmd()

  const args = [
    '+force_install_dir',
    options.installDir,
    '+login',
    'anonymous',
    '+app_update',
    options.appId
  ]
  if (options.branch && options.branch !== 'public') args.push('-beta', options.branch)
  if (options.validate !== false) args.push('validate')
  args.push('+quit')

  logger.info('Running SteamCMD', { exe, args })

  await new Promise<void>((resolve, reject) => {
    const child = spawn(exe, args, {
      cwd: paths.steamcmd,
      windowsHide: true,
      env: { ...process.env, SteamAppId: options.appId }
    })

    let stderr = ''
    const tail: string[] = []
    let lastProgress = 0

    const handleLine = (raw: string): void => {
      const line = raw.replace(/\r/g, '').trim()
      if (!line) return
      tail.push(line)
      if (tail.length > 40) tail.shift()
      options.onLine?.(line)

      const progressMatch = /progress:\s*([\d.]+)/i.exec(line)
      if (progressMatch) {
        const value = Number(progressMatch[1])
        if (Number.isFinite(value)) {
          lastProgress = Math.max(lastProgress, Math.min(99, value))
          options.onProgress?.(lastProgress, line)
        }
      } else if (/Update state.*(downloading|verifying)/i.test(line)) {
        options.onProgress?.(lastProgress, line)
      } else if (/Success!\s*App .* fully installed/i.test(line)) {
        options.onProgress?.(99, 'Verifying server files')
      } else if (/ERROR!|Failed to install/i.test(line)) {
        options.onProgress?.(lastProgress, 'SteamCMD reported an error')
      }
    }

    let buffer = ''
    const attach = (stream: NodeJS.ReadableStream): void => {
      stream.setEncoding('utf8')
      stream.on('data', (chunk: string) => {
        buffer += chunk
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) handleLine(line)
      })
    }
    attach(child.stdout)
    attach(child.stderr)
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })

    const abort = (): void => {
      child.kill()
      reject(new Error('Install cancelled'))
    }
    options.signal?.addEventListener('abort', abort, { once: true })

    child.on('error', (err) => {
      options.signal?.removeEventListener('abort', abort)
      reject(new Error(`Could not start SteamCMD: ${err.message}`))
    })

    child.on('close', (code) => {
      options.signal?.removeEventListener('abort', abort)
      if (code === 0) return resolve()

      const details = tail.slice(-10).join('\n')
      const hint = /Missing game executable|No subscription/i.test(stderr + details)
        ? ' This server requires a Steam account that owns the game; HostHive only supports anonymous downloads.'
        : ''
      reject(new Error(`SteamCMD exited with code ${code}.${hint}\n${details}`))
    })
  })
}

/** Readable size hint shown before installing. */
export function steamcmdInstalled(): boolean {
  return existsSync(steamcmdExecutable())
}
