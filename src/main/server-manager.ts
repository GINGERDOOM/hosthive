import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { appendFile, mkdirSync, readFileSync, rmSync, statSync, existsSync, writeFileSync } from 'node:fs'
import { join, isAbsolute } from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import pidusage from 'pidusage'
import type {
  ActivityItem,
  AppSettings,
  CreateServerInput,
  GameModule,
  HostMetrics,
  HostHiveEvent,
  InstallProgress,
  LogLine,
  Player,
  ServerInstance,
  UpdateServerPatch
} from '@shared/types'
import { getModule } from './modules'
import { applyConfig, defaultSettings, generateReadme, renderArgs, serverReadmePath, writeInitialFiles } from './config'
import { ensureJava } from './java'
import { folderSizeMB, installServer, missingExecutable, updateServer } from './installer'
import { createArchive, deleteArchive, pruneBackups, removeBackupFolder, restoreArchive } from './backups'
import { paths } from './paths'
import { addActivity, findServer, getBans, getStore, removeServerRecord, saveSoon, setBans } from './store'
import { logger } from './logger'

/**
 * ServerManager owns everything process-shaped: installs, spawning, console
 * parsing, player lists, metrics, backups and scheduled actions. The renderer
 * only ever talks to this through validated IPC.
 */

const MAX_LOG_LINES = 4000
const STATS_INTERVAL = 3000
const HISTORY_INTERVAL = 10_000
const HISTORY_POINTS = 90

type Emitter = (event: HostHiveEvent) => void

interface CompiledRule {
  regex: RegExp
  event: string
  nameGroup?: number
  messageGroup?: number
}

const ANSI = /[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g

function stripAnsi(text: string): string {
  return text.replace(ANSI, '').replace(/\u00a7[0-9a-fk-or]/gi, '')
}

function nowId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function maskSecrets(args: string[]): string[] {
  const out = [...args]
  const secretFlags = ['-password', '--password', 'password', '+sv_password', '-adminpassword']
  for (let i = 0; i < out.length - 1; i++) {
    if (secretFlags.includes(out[i].toLowerCase())) out[i + 1] = '••••••'
  }
  return out
}

function primaryAddress(): string {
  const nets = os.networkInterfaces()
  const candidates: string[] = []
  for (const list of Object.values(nets)) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) candidates.push(net.address)
    }
  }
  const preferred =
    candidates.find((ip) => ip.startsWith('192.168.')) ??
    candidates.find((ip) => ip.startsWith('10.')) ??
    candidates.find((ip) => /^172\.(1[6-9]|2\d|3[01])\./.test(ip)) ??
    candidates[0]
  return preferred ?? '127.0.0.1'
}

export class ServerManager {
  private emit: Emitter = () => {}
  private children = new Map<string, ChildProcess>()
  private stopping = new Set<string>()
  private busy = new Set<string>()
  private logBuffers = new Map<string, LogLine[]>()
  private pendingLogs = new Map<string, LogLine[]>()
  private logTimer: NodeJS.Timeout | null = null
  private installs = new Map<string, AbortController>()
  private rules = new Map<string, CompiledRule[]>()
  private readyTimers = new Map<string, NodeJS.Timeout>()
  private restartTimers = new Map<string, NodeJS.Timeout>()
  private restartAttempts = new Map<string, number>()
  private playerWindows = new Map<string, { until: number; names: Set<string>; timer?: NodeJS.Timeout }>()
  private statsTimer: NodeJS.Timeout | null = null
  private lastHistory = new Map<string, number>()
  private lastPersist = 0
  private lastCpuSample = os.cpus()

  setEmitter(emitter: Emitter): void {
    this.emit = emitter
  }

  /** ---------- Queries ---------- */

  list(): ServerInstance[] {
    const servers = getStore().servers
    for (const server of servers) {
      if (!this.children.has(server.id)) {
        server.uptimeSec = 0
        if (server.status === 'starting' || server.status === 'stopping') server.status = 'offline'
      } else if (server.status === 'online' && server.lastStartedAt) {
        server.uptimeSec = Math.floor((Date.now() - server.lastStartedAt) / 1000)
      }
    }
    return servers
  }

  get(id: string): ServerInstance | null {
    return findServer(id) ?? null
  }

  require(id: string): ServerInstance {
    const server = findServer(id)
    if (!server) throw new Error('That server no longer exists.')
    return server
  }

  settings(): AppSettings {
    return getStore().settings
  }

  /** ---------- Lifecycle ---------- */

  create(input: CreateServerInput): ServerInstance {
    const module = getModule(input.gameId)
    if (!module) throw new Error('That game module is not installed.')
    const name = input.name.trim()
    if (name.length < 2 || name.length > 60) throw new Error('Server name must be 2–60 characters.')
    const port = Math.round(input.port)
    if (!Number.isFinite(port) || port < 1 || port > 65535) throw new Error('Port must be between 1 and 65535.')
    const clash = getStore().servers.find((server) => server.port === port)
    if (clash) throw new Error(`Port ${port} is already used by “${clash.name}”.`)
    const maxPlayers = Math.round(input.maxPlayers)
    if (maxPlayers < 1 || maxPlayers > 1000) throw new Error('Player slots must be between 1 and 1000.')
    const memoryMB = Math.round(input.memoryMB)
    if (memoryMB < 512 || memoryMB > 65536) throw new Error('Memory must be between 512 MB and 64 GB.')

    const id = `srv_${randomUUID().slice(0, 8)}`
    const settings = { ...defaultSettings(module), ...(input.settings ?? {}) }
    const slotsKey = Object.keys(settings).find((key) => /^(max_players|maxplayers|max-players|slotcount)$/i.test(key))
    if (slotsKey) settings[slotsKey] = maxPlayers
    const server: ServerInstance = {
      id,
      name,
      gameId: module.id,
      gameName: module.name,
      gameArt: module.art,
      accent: module.accent,
      status: 'offline',
      port,
      queryPort: module.defaultQueryPort,
      maxPlayers,
      version: input.version?.trim() || module.version,
      branch: input.branch || module.install.steamBranch || 'public',
      autoStart: input.autoStart ?? false,
      autoRestart: input.autoRestart ?? true,
      memoryMB,
      installPath: join(getStore().settings.defaultInstallDir?.trim() || paths.servers, id),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      players: [],
      cpu: 0,
      ramMB: 0,
      diskMB: 0,
      uptimeSec: 0,
      address: `${primaryAddress()}:${port}`,
      motd: typeof settings.motd === 'string' ? settings.motd : undefined,
      installed: false,
      backups: [],
      schedules: [],
      settings,
      extraArgs: '',
      history: []
    }

    mkdirSync(server.installPath, { recursive: true })
    writeInitialFiles(module, server)
    applyConfig(module, server)
    writeFileSync(serverReadmePath(server), generateReadme(module, server), 'utf8')

    getStore().servers.unshift(server)
    this.activity({
      kind: 'install',
      title: `Created ${server.name}`,
      detail: `${module.name} · port ${server.port}`,
      serverId: server.id
    })
    saveSoon()
    this.pushServer(server)
    logger.info(`Created server ${server.name} (${server.id})`)

    if (input.install) {
      setTimeout(() => {
        this.install(server.id).catch((err) => logger.error('Background install failed', err))
      }, 50)
    }
    return server
  }

  update(id: string, patch: UpdateServerPatch): ServerInstance {
    const server = this.require(id)
    const module = getModule(server.gameId)
    if (patch.name !== undefined) {
      const name = patch.name.trim()
      if (name.length < 2 || name.length > 60) throw new Error('Server name must be 2–60 characters.')
      server.name = name
    }
    if (patch.port !== undefined) {
      const port = Math.round(patch.port)
      if (port < 1 || port > 65535) throw new Error('Port must be between 1 and 65535.')
      const clash = getStore().servers.find((other) => other.id !== id && other.port === port)
      if (clash) throw new Error(`Port ${port} is already used by “${clash.name}”.`)
      server.port = port
      server.address = `${primaryAddress()}:${port}`
    }
    if (patch.queryPort !== undefined) server.queryPort = patch.queryPort
    if (patch.maxPlayers !== undefined) {
      server.maxPlayers = Math.max(1, Math.min(1000, Math.round(patch.maxPlayers)))
      const key = Object.keys(server.settings).find((k) => /^(max_players|maxplayers|max-players|slotcount)$/i.test(k))
      if (key) server.settings[key] = server.maxPlayers
    }
    if (patch.memoryMB !== undefined) server.memoryMB = Math.max(512, Math.min(65536, Math.round(patch.memoryMB)))
    if (patch.autoStart !== undefined) server.autoStart = patch.autoStart
    if (patch.autoRestart !== undefined) server.autoRestart = patch.autoRestart
    if (patch.extraArgs !== undefined) server.extraArgs = patch.extraArgs
    if (patch.notes !== undefined) server.notes = patch.notes
    if (patch.motd !== undefined) {
      server.motd = patch.motd
      if ('motd' in server.settings) server.settings.motd = patch.motd
    }
    if (patch.settings) {
      server.settings = { ...server.settings, ...patch.settings }
      const slotsKey = Object.keys(server.settings).find((k) => /^(max_players|maxplayers|max-players|slotcount)$/i.test(k))
      if (slotsKey) {
        const value = Number(server.settings[slotsKey])
        if (Number.isFinite(value) && value > 0) server.maxPlayers = Math.min(1000, Math.round(value))
      }
    }
    server.updatedAt = Date.now()
    if (module) {
      applyConfig(module, server)
      writeInitialFiles(module, server)
      writeFileSync(serverReadmePath(server), generateReadme(module, server), 'utf8')
    }
    saveSoon()
    this.pushServer(server)
    return server
  }

  async install(id: string): Promise<ServerInstance> {
    const server = this.require(id)
    this.cancelTimers(id)
    if (this.installs.has(id)) return server
    if (this.children.has(id)) await this.stop(id)
    const module = getModule(server.gameId)
    if (!module) throw new Error('The game module for this server is missing.')

    server.status = 'installing'
    server.installProgress = 0
    server.installMessage = 'Starting installation'
    server.installing = true
    this.pushServer(server)

    const controller = new AbortController()
    this.installs.set(id, controller)
    const report = (progress: InstallProgress): void => {
      server.installProgress = Math.max(0, Math.min(100, progress.progress))
      server.installMessage = progress.message
      server.status = progress.phase === 'done' ? 'offline' : 'installing'
      this.emit({ type: 'install:progress', payload: { ...progress, serverId: id } })
      this.pushServer(server)
    }

    try {
      const update = server.installed
      await (update ? updateServer : installServer)(server, module, report, controller.signal)
      server.installed = true
      server.installing = false
      server.status = 'offline'
      server.installProgress = 100
      server.installMessage = update
        ? 'Server files updated'
        : module.install.type === 'manual'
          ? 'Add the server files to continue'
          : 'Ready to start'
      server.diskMB = folderSizeMB(server.installPath)
      this.activity({
        kind: 'install',
        title: update ? `Updated ${server.name}` : `Installed ${server.name}`,
        detail: `${module.name} · ${server.diskMB} MB`,
        serverId: server.id
      })
      this.toast('success', update ? 'Server updated' : 'Server installed', `${server.name} is ready to start.`)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      server.status = 'offline'
      server.installing = false
      server.installMessage = `Install failed: ${message.split('\n')[0]}`
      server.installProgress = 0
      this.activity({
        kind: 'error',
        title: `Install failed for ${server.name}`,
        detail: message.split('\n')[0],
        serverId: server.id
      })
      this.toast('error', 'Installation failed', message.split('\n')[0])
      logger.error(`Install failed for ${server.name}`, err)
      throw err
    } finally {
      this.installs.delete(id)
      saveSoon()
      this.pushServer(server)
    }
    return server
  }

  async start(id: string): Promise<ServerInstance> {
    const server = this.require(id)
    if (this.children.has(id)) return server
    if (this.busy.has(id)) throw new Error('This server is already changing state.')
    if (!server.installed) throw new Error('Install the server files first — press Install in the server header.')
    const module = getModule(server.gameId)
    if (!module) throw new Error('The game module for this server is missing.')

    const missing = missingExecutable(module, server)
    if (missing) throw new Error(missing)

    this.busy.add(id)
    try {
      server.status = 'starting'
      server.installMessage = undefined
      this.pushServer(server)

      if (module.postInstall) await this.runPostInstall(server, module)

      applyConfig(module, server)
      const java = module.install.type === 'minecraft'
        ? await ensureJava(
            server.javaVersion ?? Number(module.install.javaVersion ?? 25),
            (progress) => {
              if (progress.message) this.log(server, 'system', progress.message)
            },
            id
          )
        : undefined

      const command = this.resolveCommand(module, server, java)
      const args = [...renderArgs(module.start.args, server)]
      if (server.extraArgs?.trim()) args.push(...server.extraArgs.trim().split(/\s+/))
      const display = [command, ...maskSecrets(args)].join(' ')

      const child = spawn(command, args, {
        cwd: server.installPath,
        env: {
          ...process.env,
          HOSTHIVE_SERVER_ID: server.id,
          HOSTHIVE_SERVER_NAME: server.name,
          TERM: 'xterm-256color'
        },
        windowsHide: true,
        detached: process.platform !== 'win32',
        shell: Boolean(module.start.useShell),
        stdio: ['pipe', 'pipe', 'pipe']
      })

      this.children.set(id, child)
      this.busy.delete(id)
      server.pid = child.pid
      server.lastStartedAt = Date.now()
      server.uptimeSec = 0
      server.players = []
      server.cpu = 0
      server.ramMB = 0
      this.log(server, 'system', `Starting ${module.name} on port ${server.port}`)
      this.log(server, 'system', `$ ${display}`)
      this.pushServer(server)

      this.attachOutput(server, module, child)

      child.once('error', (err) => {
        this.busy.delete(id)
        this.log(server, 'stderr', `Failed to launch: ${err.message}`)
        logger.error(`Spawn error for ${server.name}`, err)
        if (!this.children.has(id)) {
          server.status = 'offline'
          server.installMessage = `Could not launch: ${err.message}`
          this.pushServer(server)
        }
      })

      child.once('exit', (code, signal) => this.handleExit(server, module, child, code, signal))

      const readyPattern = module.readyPattern ? new RegExp(module.readyPattern) : null
      this.readyTimers.set(
        id,
        setTimeout(() => {
          if (this.children.get(id) === child && server.status === 'starting') {
            this.markReady(server)
            if (!readyPattern) this.log(server, 'system', 'Process is running (no ready signal defined).')
          }
        }, 75_000)
      )

      this.activity({
        kind: 'start',
        title: `Started ${server.name}`,
        detail: `${module.name} · port ${server.port}`,
        serverId: server.id
      })
      saveSoon()
      return server
    } catch (err) {
      server.status = 'offline'
      this.busy.delete(id)
      this.pushServer(server)
      throw err
    }
  }

  async stop(id: string): Promise<ServerInstance> {
    const server = this.require(id)
    this.cancelTimers(id)
    const child = this.children.get(id)
    if (!child) {
      server.status = 'offline'
      server.players = []
      this.pushServer(server)
      return server
    }
    if (this.stopping.has(id)) return server
    this.stopping.add(id)
    const module = getModule(server.gameId)

    server.status = 'stopping'
    this.pushServer(server)
    this.log(server, 'system', 'Stopping server…')

    const exited = new Promise<void>((resolve) => {
      if (child.exitCode !== null) return resolve()
      child.once('exit', () => resolve())
    })

    if (module?.stopMethod === 'signal') {
      await this.signal(child, 'SIGINT')
    } else if (module?.stopCommand && child.stdin?.writable) {
      try {
        child.stdin.write(`${module.stopCommand}\n`)
      } catch (err) {
        logger.warn('Could not write stop command to stdin', err)
      }
    } else {
      await this.signal(child, 'SIGTERM')
    }

    const timeout = new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 25_000))
    const result = await Promise.race([exited.then(() => 'exit' as const), timeout])

    if (result === 'timeout') {
      this.log(server, 'system', 'Server did not stop in time — forcing shutdown.')
      await this.forceKill(server, child)
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))])
    }

    if (this.children.get(id) === child) {
      this.children.delete(id)
      server.pid = undefined
      server.status = 'offline'
      server.players = []
      server.cpu = 0
      server.ramMB = 0
      server.uptimeSec = 0
      this.pushServer(server)
    }
    this.stopping.delete(id)
    this.log(server, 'system', 'Server stopped')
    this.activity({
      kind: 'stop',
      title: `Stopped ${server.name}`,
      detail: module?.name,
      serverId: server.id
    })
    saveSoon()
    return server
  }

  async kill(id: string): Promise<ServerInstance> {
    const server = this.require(id)
    const child = this.children.get(id)
    if (!child) return server
    this.stopping.add(id)
    server.status = 'stopping'
    this.pushServer(server)
    await this.forceKill(server, child)
    return server
  }

  async restart(id: string): Promise<ServerInstance> {
    const server = this.require(id)
    const wasRunning = this.children.has(id)
    if (wasRunning) await this.stop(id)
    return this.start(id)
  }

  async remove(id: string, deleteFiles: boolean): Promise<void> {
    const server = this.require(id)
    this.installs.get(id)?.abort()
    if (this.children.has(id)) await this.stop(id)
    if (deleteFiles) {
      try {
        rmSync(server.installPath, { recursive: true, force: true })
        removeBackupFolder(id)
      } catch (err) {
        logger.warn(`Could not delete files for ${server.name}`, err)
        throw new Error('The server was removed from HostHive, but some files could not be deleted.')
      }
    }
    this.cancelTimers(id)
    this.logBuffers.delete(id)
    this.playerWindows.delete(id)
    removeServerRecord(id)
    this.emit({ type: 'server:removed', serverId: id })
    this.toast('info', 'Server removed', deleteFiles ? `${server.name} and its files were deleted.` : `${server.name} was removed from HostHive.`)
    saveSoon()
  }

  /** ---------- Console ---------- */

  async command(id: string, command: string): Promise<void> {
    const server = this.require(id)
    const child = this.children.get(id)
    if (!child?.stdin?.writable) throw new Error('This server is not running.')
    const clean = command.replace(/[\r\n]+/g, ' ').trim()
    if (!clean) return
    child.stdin.write(`${clean}\n`)
    this.log(server, 'command', `> ${clean}`)
  }

  logs(id: string, limit = 500): LogLine[] {
    const memory = this.logBuffers.get(id) ?? []
    if (memory.length) return memory.slice(-limit)
    try {
      const file = join(paths.logs, `${id}.jsonl`)
      if (!existsSync(file)) return []
      const data = readFileSync(file, 'utf8')
      const lines = data.trim().split('\n').slice(-limit)
      const parsed: LogLine[] = []
      for (const line of lines) {
        try {
          parsed.push(JSON.parse(line) as LogLine)
        } catch {
          /* skip damaged line */
        }
      }
      this.logBuffers.set(id, parsed.slice(-MAX_LOG_LINES))
      return parsed
    } catch {
      return []
    }
  }

  clearLogs(id: string): void {
    this.require(id)
    this.logBuffers.set(id, [])
    try {
      writeFileSync(join(paths.logs, `${id}.jsonl`), '', 'utf8')
    } catch (err) {
      logger.warn('Could not clear log file', err)
    }
    this.emit({ type: 'server:log', serverId: id, lines: [] })
  }

  async players(id: string): Promise<Player[]> {
    const server = this.require(id)
    const module = getModule(server.gameId)
    if (this.children.has(id) && module?.playerQuery) {
      this.armPlayerWindow(server, module)
      await this.command(id, module.playerQuery.command)
    }
    return server.players
  }

  async kick(id: string, player: string, reason?: string): Promise<void> {
    const server = this.require(id)
    const module = getModule(server.gameId)
    const template = module?.adminCommands?.kick ?? 'kick {player}'
    const command = template.replace('{player}', player) + (reason ? ` ${reason}` : '')
    await this.command(id, command)
    server.players = server.players.filter((entry) => entry.name !== player)
    this.pushServer(server)
  }

  async ban(id: string, player: string, reason?: string): Promise<void> {
    const server = this.require(id)
    const module = getModule(server.gameId)
    const template = module?.adminCommands?.ban ?? 'ban {player}'
    const command = template.replace('{player}', player) + (reason ? ` ${reason}` : '')
    await this.command(id, command)
    server.players = server.players.filter((entry) => entry.name !== player)
    const bans = getBans(id)
    if (!bans.includes(player)) setBans(id, [...bans, player])
    this.pushServer(server)
  }

  async unban(id: string, player: string): Promise<void> {
    this.require(id)
    const module = getModule(this.require(id).gameId)
    const template = module?.adminCommands?.unban ?? 'pardon {player}'
    if (this.children.has(id)) await this.command(id, template.replace('{player}', player))
    setBans(id, getBans(id).filter((entry) => entry !== player))
  }

  bans(id: string): string[] {
    return getBans(id)
  }

  /** ---------- Files ---------- */

  /** ---------- Backups ---------- */

  async createBackup(id: string, name?: string, automatic = false): Promise<ServerInstance['backups'][number]> {
    const server = this.require(id)
    const module = getModule(server.gameId)
    const label = name?.trim() || (automatic ? 'Automatic backup' : 'Manual backup')
    const backup = await createArchive(server, module, label)
    backup.automatic = automatic
    server.backups = [backup, ...server.backups].sort((a, b) => b.createdAt - a.createdAt)
    server.backups = pruneBackups(server)
    saveSoon()
    this.pushServer(server)
    this.activity({ kind: 'backup', title: `Backed up ${server.name}`, detail: `${backup.sizeMB} MB`, serverId: id })
    return backup
  }

  async restoreBackup(id: string, backupId: string): Promise<void> {
    const server = this.require(id)
    const backup = server.backups.find((entry) => entry.id === backupId)
    if (!backup) throw new Error('That backup was not found.')
    const wasRunning = this.children.has(id)
    if (wasRunning) await this.stop(id)
    await restoreArchive(server, backup)
    this.log(server, 'system', `Restored backup from ${new Date(backup.createdAt).toLocaleString()}`)
    this.toast('success', 'Backup restored', `${server.name} will use it next time it starts.`)
    this.pushServer(server)
  }

  async removeBackup(id: string, backupId: string): Promise<void> {
    const server = this.require(id)
    const backup = server.backups.find((entry) => entry.id === backupId)
    if (!backup) return
    deleteArchive(id, backup)
    server.backups = server.backups.filter((entry) => entry.id !== backupId)
    saveSoon()
    this.pushServer(server)
  }

  /** ---------- Host metrics ---------- */

  private cpuPercent(): number {
    const current = os.cpus()
    let idle = 0
    let total = 0
    for (let i = 0; i < current.length; i++) {
      const prev = this.lastCpuSample[i]?.times ?? { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 }
      const next = current[i].times
      idle += next.idle - prev.idle
      total +=
        next.user - prev.user +
        next.nice - prev.nice +
        next.sys - prev.sys +
        next.idle - prev.idle +
        next.irq - prev.irq
    }
    this.lastCpuSample = current
    if (!total) return 0
    return Math.round((1 - idle / total) * 100)
  }

  async metrics(): Promise<HostMetrics> {
    let diskFreeGB = 0
    let diskTotalGB = 0
    try {
      const { statfs } = await import('node:fs/promises')
      const stats = await statfs(paths.data)
      diskFreeGB = Math.round((stats.bavail * stats.bsize) / 1024 ** 3)
      diskTotalGB = Math.round((stats.blocks * stats.bsize) / 1024 ** 3)
    } catch {
      /* statfs is unavailable on some filesystems */
    }
    const store = getStore()
    return {
      cpu: this.cpuPercent(),
      ramUsedGB: Math.round(((os.totalmem() - os.freemem()) / 1024 ** 3) * 10) / 10,
      ramTotalGB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
      diskFreeGB,
      diskTotalGB,
      uptimeSec: Math.round(os.uptime()),
      hostname: os.hostname(),
      platform: process.platform,
      arch: process.arch,
      appVersion: process.env.npm_package_version ?? '1.2.0',
      onlineServers: store.servers.filter((server) => server.status === 'online').length,
      totalServers: store.servers.length
    }
  }

  startMetricsLoop(): void {
    if (this.statsTimer) return
    this.statsTimer = setInterval(() => {
      this.collectStats().catch((err) => logger.warn('Stats collection failed', err))
      this.metrics()
        .then((metrics) => this.emit({ type: 'app:metrics', metrics }))
        .catch(() => {})
    }, STATS_INTERVAL)
    this.statsTimer.unref?.()
  }

  stopMetricsLoop(): void {
    if (this.statsTimer) clearInterval(this.statsTimer)
    this.statsTimer = null
  }

  private async collectStats(): Promise<void> {
    let changed = false
    for (const [id, child] of this.children) {
      const server = findServer(id)
      if (!server || !child.pid) continue
      try {
        const usage = await pidusage(child.pid)
        server.cpu = Math.round(usage.cpu)
        server.ramMB = Math.round(usage.memory / 1024 / 1024)
        server.uptimeSec = server.lastStartedAt ? Math.floor((Date.now() - server.lastStartedAt) / 1000) : 0
        const last = this.lastHistory.get(id) ?? 0
        if (Date.now() - last >= HISTORY_INTERVAL) {
          this.lastHistory.set(id, Date.now())
          server.history = [
            ...(server.history ?? []),
            {
              t: Date.now(),
              cpu: server.cpu,
              ram: server.ramMB,
              netIn: 0,
              netOut: 0,
              players: server.players.filter((p) => p.online).length
            }
          ].slice(-HISTORY_POINTS)
        }
        // Refresh the LAN address periodically — DHCP moves people around.
        server.address = `${primaryAddress()}:${server.port}`
        this.pushServer(server)
        changed = true
      } catch {
        /* process may have just exited */
      }
    }
    if (changed && Date.now() - this.lastPersist > 20_000) {
      this.lastPersist = Date.now()
      saveSoon()
    }
  }

  /** ---------- Auto start / shutdown ---------- */

  async autoStartAll(): Promise<void> {
    const servers = getStore().servers.filter((server) => server.autoStart && server.installed)
    for (let i = 0; i < servers.length; i++) {
      await new Promise((resolve) => setTimeout(resolve, i * 1200))
      this.start(servers[i].id).catch((err) => {
        logger.warn(`Auto-start failed for ${servers[i].name}`, err)
        this.toast('error', 'Auto-start failed', `${servers[i].name}: ${err instanceof Error ? err.message : String(err)}`)
      })
    }
  }

  async shutdownAll(): Promise<void> {
    const running = [...this.children.keys()]
    await Promise.all(
      running.map((id) =>
        Promise.race([
          this.stop(id).catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, 12_000))
        ])
      )
    )
    for (const [id, child] of this.children) {
      const server = findServer(id)
      if (server) await this.forceKill(server, child)
    }
    saveSoon()
  }

  /** ---------- Internals ---------- */

  private resolveCommand(module: GameModule, server: ServerInstance, java?: string): string {
    const platform = process.platform as 'win32' | 'darwin' | 'linux'
    const command = module.start.commands?.[platform] ?? module.start.command
    if (command === 'java' && java) return java
    // Shell scripts/batch files are resolved by the shell from the server cwd.
    if (module.start.useShell) return command
    if (isAbsolute(command)) return command
    const cleaned = command.replace(/^\.\//, '')
    if (cleaned.includes('/') || cleaned.includes('\\') || /\.(exe|bat|sh|cmd)$/i.test(cleaned)) {
      return join(server.installPath, cleaned)
    }
    return command
  }

  private async runPostInstall(server: ServerInstance, module: GameModule): Promise<void> {
    const marker = join(server.installPath, '.hosthive', 'initialized')
    if (existsSync(marker)) return
    const spec = module.postInstall
    if (!spec) return

    await new Promise<void>((resolve, reject) => {
      const command = this.resolveCommand(
        { ...module, start: { ...module.start, command: spec.command, commands: spec.commands, args: spec.args } },
        server
      )
      const args = renderArgs(spec.args, server)
      this.log(server, 'system', `Preparing world: ${[command, ...args].join(' ')}`)
      const child = spawn(command, args, { cwd: server.installPath, windowsHide: true })
      let tail = ''
      child.stdout?.on('data', (chunk: Buffer) => {
        tail = (tail + chunk.toString()).slice(-4000)
      })
      child.stderr?.on('data', (chunk: Buffer) => {
        tail = (tail + chunk.toString()).slice(-4000)
      })
      const timeout = setTimeout(() => {
        child.kill()
        reject(new Error('World creation timed out. Check the console for details.'))
      }, spec.timeoutMs ?? 120_000)

      child.once('error', (err) => {
        clearTimeout(timeout)
        reject(new Error(`Could not prepare the world: ${err.message}`))
      })
      child.once('exit', (code) => {
        clearTimeout(timeout)
        if (code === 0) {
          mkdirSync(join(server.installPath, '.hosthive'), { recursive: true })
          writeFileSync(marker, new Date().toISOString(), 'utf8')
          this.log(server, 'system', 'World prepared')
          resolve()
        } else {
          const detail = tail.split('\n').filter(Boolean).slice(-5).join(' · ')
          reject(new Error(`World setup failed (exit ${code}). ${detail}`))
        }
      })
    })
  }

  private attachOutput(server: ServerInstance, module: GameModule, child: ChildProcess): void {
    let outBuffer = ''
    let errBuffer = ''
    let completed = false

    const handle = (raw: string): void => {
      if (completed) return
      const text = stripAnsi(raw).trimEnd()
      if (!text) return
      const rule = this.matchRule(module, text)
      let stream: LogLine['stream'] = 'stdout'
      if (rule?.event === 'error') stream = 'stderr'
      else if (rule?.event === 'chat') stream = 'chat'
      else if (rule?.event === 'join') stream = 'join'
      else if (rule?.event === 'leave') stream = 'leave'
      this.log(server, stream, text)
      this.handleRule(server, module, rule, text)
      this.handlePlayerLine(server, module, text)
      if (/Address already in use|EADDRINUSE|Failed to bind/i.test(text)) {
        this.log(server, 'stderr', 'The selected port is already in use. Pick another port in Settings.')
      }
    }

    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      outBuffer += chunk
      const lines = outBuffer.split(/\r?\n/)
      outBuffer = lines.pop() ?? ''
      for (const line of lines) handle(line)
    })
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      errBuffer += chunk
      const lines = errBuffer.split(/\r?\n/)
      errBuffer = lines.pop() ?? ''
      for (const line of lines) handle(line)
    })
    child.once('exit', () => {
      if (outBuffer.trim()) handle(outBuffer)
      if (errBuffer.trim()) handle(errBuffer)
      completed = true
    })
  }

  private compiledRules(module: GameModule): CompiledRule[] {
    const cached = this.rules.get(module.id)
    if (cached) return cached
    const compiled: CompiledRule[] = []
    for (const rule of module.consoleRules) {
      try {
        compiled.push({ regex: new RegExp(rule.pattern), event: rule.event, nameGroup: rule.nameGroup, messageGroup: rule.messageGroup })
      } catch (err) {
        logger.warn(`Invalid console pattern in ${module.id}`, err)
      }
    }
    this.rules.set(module.id, compiled)
    return compiled
  }

  private matchRule(module: GameModule, text: string): CompiledRule | null {
    for (const rule of this.compiledRules(module)) {
      if (rule.regex.test(text)) return rule
    }
    return null
  }

  private handleRule(server: ServerInstance, module: GameModule, rule: CompiledRule | null, text: string): void {
    if (!rule) return
    const match = rule.regex.exec(text)
    if (!match) return

    if (rule.event === 'ready') {
      this.markReady(server)
      return
    }
    if (rule.event === 'join') {
      const name = (match[rule.nameGroup ?? 1] ?? '').trim()
      if (name) this.addPlayer(server, name)
      return
    }
    if (rule.event === 'leave') {
      const name = (match[rule.nameGroup ?? 1] ?? '').trim()
      if (name) {
        server.players = server.players.filter((player) => player.name !== name)
        this.pushServer(server)
      }
      return
    }
    if (rule.event === 'chat') {
      const name = (match[rule.nameGroup ?? 1] ?? '').trim()
      if (name && !server.players.some((player) => player.name === name)) this.addPlayer(server, name)
      return
    }
    if (rule.event === 'error') {
      const detail = text.slice(0, 300)
      if (!server.installMessage || !server.installMessage.startsWith('Server error')) {
        server.installMessage = undefined
        this.activity({ kind: 'error', title: `Error on ${server.name}`, detail, serverId: server.id })
      }
    }
  }

  private addPlayer(server: ServerInstance, name: string): void {
    const existing = server.players.find((player) => player.name === name)
    if (existing) {
      existing.online = true
      return
    }
    server.players = [...server.players, { id: randomUUID(), name, joinedAt: Date.now(), online: true }]
    this.pushServer(server)
    this.activity({ kind: 'player', title: `${name} joined ${server.name}`, serverId: server.id })
  }

  private armPlayerWindow(server: ServerInstance, module: GameModule): void {
    const existing = this.playerWindows.get(server.id)
    if (existing?.timer) clearTimeout(existing.timer)
    const window = existing ?? { until: 0, names: new Set<string>() }
    window.until = Date.now() + 6000
    window.names.clear()
    window.timer = setTimeout(() => {
      const current = this.playerWindows.get(server.id)
      if (!current) return
      if (current.names.size) {
        server.players = [...current.names].map((name) => {
          const previous = server.players.find((player) => player.name === name)
          return { id: previous?.id ?? randomUUID(), name, joinedAt: previous?.joinedAt ?? Date.now(), online: true }
        })
        this.pushServer(server)
      }
      current.names.clear()
      current.timer = undefined
    }, 1400)
    this.playerWindows.set(server.id, window)
  }

  private handlePlayerLine(server: ServerInstance, module: GameModule, text: string): void {
    const query = module.playerQuery
    if (!query) return
    const window = this.playerWindows.get(server.id)
    if (!window || Date.now() > window.until) return
    let regex: RegExp
    try {
      regex = new RegExp(query.pattern)
    } catch {
      return
    }
    const match = regex.exec(text)
    if (!match) return
    const raw = match[query.nameGroup ?? 1]
    if (!raw) return
    const names = raw
      .split(',')
      .map((name) => name.replace(/^["'\s]+|["'\s]+$/g, '').trim())
      .filter((name) => name.length >= 2 && name.length <= 32)
    for (const name of names) window.names.add(name)
  }

  private markReady(server: ServerInstance): void {
    if (server.status === 'online') return
    server.status = 'online'
    server.installMessage = undefined
    const timer = this.readyTimers.get(server.id)
    if (timer) clearTimeout(timer)
    this.readyTimers.delete(server.id)
    this.restartAttempts.delete(server.id)
    this.log(server, 'system', 'Server is ready — players can connect.')
    this.pushServer(server)
    const module = getModule(server.gameId)

    const banned = getBans(server.id)
    if (module?.id === 'minecraft' && module.adminCommands?.ban && banned.length) {
      setTimeout(() => {
        for (const player of banned) {
          this.command(server.id, module.adminCommands!.ban!.replace('{player}', player)).catch(() => {})
        }
      }, 4000)
    }

    if (module?.playerQuery) {
      setTimeout(() => {
        if (server.status === 'online') {
          this.armPlayerWindow(server, module)
          this.command(server.id, module.playerQuery!.command).catch(() => {})
        }
      }, 2500)
    }
  }

  private handleExit(
    server: ServerInstance,
    module: GameModule,
    child: ChildProcess,
    code: number | null,
    signal: NodeJS.Signals | null
  ): void {
    if (this.children.get(server.id) !== child) return
    this.children.delete(server.id)
    const timer = this.readyTimers.get(server.id)
    if (timer) clearTimeout(timer)
    this.readyTimers.delete(server.id)

    server.pid = undefined
    server.lastExitCode = code
    server.cpu = 0
    server.ramMB = 0
    server.players = []
    server.uptimeSec = 0

    const intentional = this.stopping.has(server.id)
    if (intentional) {
      server.status = 'offline'
      this.stopping.delete(server.id)
      this.pushServer(server)
      saveSoon()
      return
    }

    server.status = 'crashed'
    this.log(server, 'stderr', `Server exited unexpectedly (${signal ?? `code ${code}`}).`)
    this.activity({
      kind: 'error',
      title: `${server.name} crashed`,
      detail: signal ? `Signal ${signal}` : `Exit code ${code ?? 'unknown'}`,
      serverId: server.id
    })
    this.toast('error', 'Server stopped unexpectedly', `${server.name} exited. Check the console for details.`)
    this.pushServer(server)
    saveSoon()

    if (server.autoRestart) {
      const attempt = (this.restartAttempts.get(server.id) ?? 0) + 1
      if (attempt <= 5) {
        this.restartAttempts.set(server.id, attempt)
        const delay = Math.min(30_000, attempt * 5000)
        this.log(server, 'system', `Auto-restart in ${Math.round(delay / 1000)}s (attempt ${attempt}/5)`)
        const timer = setTimeout(() => {
          this.restartTimers.delete(server.id)
          this.start(server.id).catch((err) => {
            logger.error(`Auto-restart failed for ${server.name}`, err)
          })
        }, delay)
        this.restartTimers.set(server.id, timer)
      } else {
        this.log(server, 'stderr', 'Auto-restart gave up after 5 attempts. Fix the cause, then start manually.')
        this.activity({
          kind: 'error',
          title: `${server.name} needs attention`,
          detail: 'Auto-restart stopped after 5 failed attempts.',
          serverId: server.id
        })
      }
    }
  }

  private async signal(child: ChildProcess, signal: NodeJS.Signals): Promise<void> {
    if (!child.pid) return
    try {
      if (process.platform === 'win32') {
        // taskkill without /F asks console apps to close; fall back to /F later.
        await new Promise<void>((resolve) => {
          execFile('taskkill', ['/pid', String(child.pid), '/T'], { windowsHide: true }, () => resolve())
        })
      } else {
        process.kill(-child.pid, signal)
      }
    } catch {
      try {
        child.kill(signal)
      } catch {
        /* already gone */
      }
    }
  }

  private async forceKill(server: ServerInstance, child: ChildProcess): Promise<void> {
    const pid = child.pid
    if (!pid) return
    this.log(server, 'system', 'Force-killing server process')
    await new Promise<void>((resolve) => {
      if (process.platform === 'win32') {
        execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, () => resolve())
      } else {
        try {
          process.kill(-pid, 'SIGKILL')
        } catch {
          try {
            child.kill('SIGKILL')
          } catch {
            /* ignore */
          }
        }
        resolve()
      }
    })
  }

  private log(server: ServerInstance, stream: LogLine['stream'], text: string): void {
    const line: LogLine = { id: nowId(), t: Date.now(), stream, text: text.slice(0, 8000) }
    const lines = this.logBuffers.get(server.id) ?? []
    lines.push(line)
    if (lines.length > MAX_LOG_LINES) lines.splice(0, lines.length - MAX_LOG_LINES)
    this.logBuffers.set(server.id, lines)

    const pending = this.pendingLogs.get(server.id) ?? []
    pending.push(line)
    this.pendingLogs.set(server.id, pending)
    if (!this.logTimer) {
      this.logTimer = setTimeout(() => this.flushLogs(), 60)
    }

    appendFile(join(paths.logs, `${server.id}.jsonl`), `${JSON.stringify(line)}\n`, () => {})
  }

  private flushLogs(): void {
    this.logTimer = null
    for (const [serverId, lines] of this.pendingLogs) {
      if (lines.length) this.emit({ type: 'server:log', serverId, lines })
    }
    this.pendingLogs.clear()
  }

  private pushServer(server: ServerInstance): void {
    this.emit({ type: 'server:updated', server: { ...server, history: server.history?.slice(-HISTORY_POINTS) } })
  }

  private toast(tone: 'success' | 'error' | 'info', title: string, message?: string): void {
    this.emit({ type: 'toast', tone, title, message })
  }

  /** Used by the scheduler and other services to surface a notification. */
  notify(tone: 'success' | 'error' | 'info', title: string, message?: string): void {
    this.toast(tone, title, message)
  }

  private activity(item: Omit<ActivityItem, 'id' | 't'>): void {
    const full: ActivityItem = { ...item, id: `act_${nowId()}`, t: Date.now() }
    addActivity(full)
    this.emit({ type: 'app:activity', item: full })
  }

  /** Remove any stale restart timers (used when deleting a server). */
  cancelTimers(id: string): void {
    const ready = this.readyTimers.get(id)
    if (ready) clearTimeout(ready)
    this.readyTimers.delete(id)
    const restart = this.restartTimers.get(id)
    if (restart) clearTimeout(restart)
    this.restartTimers.delete(id)
  }

  hasRunning(): boolean {
    return this.children.size > 0
  }

  diskSize(server: ServerInstance): number {
    try {
      if (!existsSync(server.installPath)) return server.diskMB
      return folderSizeMB(server.installPath)
    } catch {
      return server.diskMB
    }
  }
}

export const manager = new ServerManager()
