import { execFile } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import extract from 'extract-zip'
import type { InstallProgress } from '@shared/types'
import { paths, ensurePaths } from './paths'
import { downloadFile, fetchJson } from './download'
import { logger } from './logger'

const execFileAsync = promisify(execFile)

let cachedJava: { path: string; major: number } | null = null

function javaDir(major: number): string {
  return join(paths.java, `jre-${major}`)
}

/** Find the java command if one is already installed. */
export async function detectJava(): Promise<{ command: string; major: number } | null> {
  const candidates: string[] = []
  if (process.env.JAVA_HOME) {
    candidates.push(join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'))
  }
  candidates.push('java')

  for (const command of candidates) {
    try {
      const { stdout, stderr } = await execFileAsync(command, ['-version'], { timeout: 8000 })
      const output = `${stdout}\n${stderr}`
      const match = /version "(\d+)(?:\.(\d+))?/.exec(output)
      if (!match) continue
      const major = Number(match[1]) === 1 ? Number(match[2]) : Number(match[1])
      logger.info(`Found Java ${major} at ${command}`)
      return { command, major }
    } catch {
      /* try the next candidate */
    }
  }
  return null
}

function findJavaBinary(root: string): string | null {
  if (!existsSync(root)) return null
  const bin = join(root, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
  if (existsSync(bin)) return bin

  const stack = [{ dir: root, depth: 0 }]
  while (stack.length) {
    const current = stack.pop()!
    if (current.depth > 4) continue
    let entries
    try {
      entries = readdirSync(current.dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (entry.isDirectory()) stack.push({ dir: join(current.dir, entry.name), depth: current.depth + 1 })
      else if (entry.name === (process.platform === 'win32' ? 'java.exe' : 'java')) {
        const candidate = join(current.dir, entry.name)
        if (current.dir.endsWith('bin')) return candidate
      }
    }
  }
  return null
}

function adoptiumOs(): string {
  if (process.platform === 'win32') return 'windows'
  if (process.platform === 'darwin') return 'mac'
  return 'linux'
}

function adoptiumArch(): string {
  return process.arch === 'arm64' ? 'aarch64' : 'x64'
}

interface AdoptiumAsset {
  binary?: {
    package?: {
      link?: string
      name?: string
    }
  }
  release_name?: string
}

/**
 * Return a usable java command, downloading a private Temurin JRE if the host
 * has no Java (or an old one). Keeping the runtime inside HostHive means users
 * never have to fight with PATH or installers.
 */
export async function ensureJava(
  requiredMajor: number,
  report?: (progress: InstallProgress) => void,
  serverId = ''
): Promise<string> {
  ensurePaths()

  if (cachedJava && cachedJava.major === requiredMajor && (cachedJava.path === 'java' || existsSync(cachedJava.path))) {
    return cachedJava.path
  }

  const bundled = findJavaBinary(javaDir(requiredMajor))
  if (bundled) {
    cachedJava = { path: bundled, major: requiredMajor }
    return bundled
  }

  const system = await detectJava()
  // Require the exact major version. Old Minecraft builds do not run reliably
  // on a much newer JVM, so we install a private runtime when the host doesn't match.
  if (system && system.major === requiredMajor) {
    cachedJava = { path: system.command, major: system.major }
    return system.command
  }

  report?.({
    serverId,
    phase: 'preparing',
    progress: 2,
    message: `Installing Java ${requiredMajor} runtime`,
    detail: 'One-time download · about 45 MB'
  })

  const url =
    `https://api.adoptium.net/v3/assets/latest/${requiredMajor}/hotspot` +
    `?architecture=${adoptiumArch()}&image_type=jre&os=${adoptiumOs()}&vendor=eclipse&project=jdk`

  logger.info(`Fetching Java ${requiredMajor} from Adoptium`, { url })
  const assets = await fetchJson<AdoptiumAsset[]>(url)
  const pkg = assets?.[0]?.binary?.package
  if (!pkg?.link) throw new Error('Could not find a Java runtime for this platform on Adoptium.')

  const isZip = pkg.link.endsWith('.zip')
  const archive = join(paths.tools, isZip ? 'java.zip' : 'java.tar.gz')
  await downloadFile(pkg.link, archive, {
    onProgress: (received, total) => {
      const pct = total ? Math.min(90, Math.round((received / total) * 85)) : 12
      report?.({
        serverId,
        phase: 'downloading',
        progress: pct,
        message: `Downloading Java ${requiredMajor}`,
        detail: `${(received / 1024 / 1024).toFixed(1)} MB`
      })
    }
  })

  const target = javaDir(requiredMajor)
  if (existsSync(target)) rmSync(target, { recursive: true, force: true })
  mkdirSync(target, { recursive: true })

  if (isZip) {
    await extract(archive, { dir: target })
  } else {
    await execFileAsync('tar', ['-xzf', archive, '-C', target], { timeout: 120000 })
    try {
      chmodSync(target, 0o755)
    } catch {
      /* ignore */
    }
  }
  rmSync(archive, { force: true })

  const binary = findJavaBinary(target)
  if (!binary) throw new Error('Java downloaded but the java executable could not be found.')
  if (process.platform !== 'win32') {
    try {
      chmodSync(binary, 0o755)
    } catch {
      /* ignore */
    }
  }

  cachedJava = { path: binary, major: requiredMajor }
  report?.({ serverId, phase: 'configuring', progress: 95, message: 'Java runtime ready' })
  logger.info(`Bundled Java installed at ${binary}`)
  return binary
}

export function javaInstallSizeMB(): number {
  if (!existsSync(paths.java)) return 0
  let total = 0
  const stack = [paths.java]
  while (stack.length) {
    const dir = stack.pop()!
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) stack.push(full)
      else {
        try {
          total += statSync(full).size
        } catch {
          /* ignore */
        }
      }
    }
  }
  return total / 1024 / 1024
}
