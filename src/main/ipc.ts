import { app, dialog, ipcMain, nativeTheme, shell, type BrowserWindow } from 'electron'
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import cron from 'node-cron'
import type { CreateServerInput, ServerSchedule, SettingsPatch, UpdateServerPatch } from '@shared/types'
import { APP_VERSION } from '@shared/types'
import { manager } from './server-manager'
import { getModule, loadModules } from './modules'
import { allSchedules, getStore, saveSoon, updateSettings } from './store'
import { firewallGuidance, interfaces, checkPort, mapPort, mappings, unmapPort } from './network'
import { lan } from './lan'
import { paths, safeJoin, ensurePaths } from './paths'
import { syncSchedules, runSchedule } from './scheduler'
import { checkForUpdates, downloadUpdate, installUpdate, updateStatus } from './updater'
import { log, logger } from './logger'

const CHANNEL = 'hosthive:invoke'

const serverIdSchema = z.string().regex(/^srv_[a-z0-9]{4,16}$/i, 'Invalid server id')
const shortId = z.string().regex(/^[a-z0-9_-]{1,64}$/i, 'Invalid id')
const portSchema = z.number().int().min(1).max(65535)

const createSchema: z.ZodType<CreateServerInput> = z.object({
  gameId: z.string().min(1).max(64),
  name: z.string().min(2).max(60),
  port: portSchema,
  maxPlayers: z.number().int().min(1).max(1000),
  memoryMB: z.number().int().min(512).max(65536),
  version: z.string().max(32).optional(),
  branch: z.string().max(64).optional(),
  settings: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
  autoStart: z.boolean().optional(),
  autoRestart: z.boolean().optional(),
  install: z.boolean().optional()
})

const updateSchema: z.ZodType<UpdateServerPatch> = z
  .object({
    name: z.string().min(2).max(60).optional(),
    port: portSchema.optional(),
    queryPort: portSchema.optional(),
    maxPlayers: z.number().int().min(1).max(1000).optional(),
    memoryMB: z.number().int().min(512).max(65536).optional(),
    autoStart: z.boolean().optional(),
    autoRestart: z.boolean().optional(),
    settings: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
    extraArgs: z.string().max(1000).optional(),
    notes: z.string().max(2000).optional(),
    motd: z.string().max(200).optional()
  })
  .strict()

const scheduleSchema: z.ZodType<ServerSchedule> = z.object({
  id: shortId,
  kind: z.enum(['restart', 'backup', 'command', 'start', 'stop']),
  cron: z.string().min(5).max(64),
  enabled: z.boolean(),
  command: z.string().max(500).optional(),
  lastRunAt: z.number().optional()
})

let trustedWindowId: number | null = null

export function registerIpc(window: BrowserWindow): void {
  trustedWindowId = window.webContents.id
  ipcMain.removeHandler(CHANNEL)

  ipcMain.handle(CHANNEL, async (event, method: unknown, payload: unknown) => {
    if (event.sender.id !== trustedWindowId) {
      throw new Error('Blocked IPC call from an unknown window.')
    }
    if (typeof method !== 'string') throw new Error('Invalid IPC method.')
    try {
      return await route(method, payload)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      logger.warn(`IPC ${method} failed: ${message}`)
      throw new Error(message)
    }
  })
}

async function route(method: string, payload: unknown): Promise<unknown> {
  switch (method) {
    /* ---------- System & settings ---------- */
    case 'system.metrics':
      return manager.metrics()
    case 'system.interfaces':
      return interfaces()
    case 'system.paths':
      return {
        data: paths.data,
        servers: paths.servers,
        backups: paths.backups,
        modules: paths.modules,
        logs: paths.logs
      }
    case 'system.openExternal': {
      const { url } = z.object({ url: z.string().url() }).parse(payload)
      if (!/^https?:\/\//i.test(url)) throw new Error('Only http(s) links can be opened.')
      await shell.openExternal(url)
      return
    }
    case 'system.showItemInFolder': {
      const { path } = z.object({ path: z.string().min(1) }).parse(payload)
      shell.showItemInFolder(path)
      return
    }
    case 'system.chooseFolder': {
      const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })
      return result.canceled ? null : result.filePaths[0] ?? null
    }
    case 'settings.get':
      return getStore().settings
    case 'settings.update': {
      const { patch } = z
        .object({
          patch: z
            .object({
              theme: z.enum(['dark', 'light', 'system']).optional(),
              onboardingComplete: z.boolean().optional(),
              closeToTray: z.boolean().optional(),
              startMinimized: z.boolean().optional(),
              autoUpdate: z.boolean().optional(),
              telemetry: z.boolean().optional(),
              crashReports: z.boolean().optional(),
              autoStartOnBoot: z.boolean().optional(),
              defaultInstallDir: z.string().max(500).optional(),
              defaultMemoryMB: z.number().int().min(512).max(65536).optional(),
              lanDiscovery: z.boolean().optional(),
              upnp: z.boolean().optional(),
              showAdvanced: z.boolean().optional(),
              reduceMotion: z.boolean().optional(),
              user: z
                .object({
                  name: z.string().min(1).max(40).optional(),
                  role: z.string().max(40).optional(),
                  avatarColor: z.string().max(16).optional()
                })
                .optional()
            })
            .strict()
        })
        .parse(payload)
      const next = updateSettings(patch as SettingsPatch)
      nativeTheme.themeSource = next.theme
      if (patch.autoStartOnBoot !== undefined) {
        app.setLoginItemSettings({ openAtLogin: next.autoStartOnBoot, args: ['--hidden'] })
      }
      if (patch.lanDiscovery !== undefined) {
        if (next.lanDiscovery) lan.start()
        else lan.stop()
      }
      return next
    }

    /* ---------- Game modules ---------- */
    case 'modules.list':
      return loadModules()
    case 'modules.refresh':
      return loadModules(true)
    case 'modules.installFromFolder': {
      ensurePaths()
      const result = await dialog.showOpenDialog({
        title: 'Add a game module',
        buttonLabel: 'Add module',
        properties: ['openDirectory']
      })
      if (result.canceled || !result.filePaths[0]) return null
      const source = result.filePaths[0]
      const manifestFile = join(source, 'manifest.json')
      if (!existsSync(manifestFile)) throw new Error('That folder has no manifest.json — see docs/game-modules.md.')
      let manifest: { id?: string }
      try {
        manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
      } catch {
        throw new Error('manifest.json is not valid JSON.')
      }
      if (!manifest.id || !/^[a-z0-9][a-z0-9-]{1,48}$/.test(manifest.id)) {
        throw new Error('The module needs a kebab-case id (for example “my-game”).')
      }
      const target = join(paths.modules, manifest.id)
      if (existsSync(target)) throw new Error(`A community module called “${manifest.id}” already exists.`)
      cpSync(source, target, { recursive: true })
      const modules = loadModules(true)
      const installed = modules.find((mod) => mod.id === manifest.id)
      if (!installed) {
        rmSync(target, { recursive: true, force: true })
        loadModules(true)
        throw new Error('The module failed validation. Check the app log for the exact reason.')
      }
      logger.info(`Community module added: ${manifest.id}`)
      return installed
    }

    /* ---------- Servers ---------- */
    case 'servers.list':
      return manager.list()
    case 'servers.get': {
      const { id } = z.object({ id: serverIdSchema }).parse(payload)
      return manager.get(id)
    }
    case 'servers.create':
      return manager.create(createSchema.parse(payload))
    case 'servers.update': {
      const { id, patch } = z.object({ id: serverIdSchema, patch: updateSchema }).parse(payload)
      return manager.update(id, patch)
    }
    case 'servers.remove': {
      const { id, deleteFiles } = z.object({ id: serverIdSchema, deleteFiles: z.boolean() }).parse(payload)
      await manager.remove(id, deleteFiles)
      syncSchedules()
      return
    }
    case 'servers.start': {
      const { id } = z.object({ id: serverIdSchema }).parse(payload)
      return manager.start(id)
    }
    case 'servers.stop': {
      const { id } = z.object({ id: serverIdSchema }).parse(payload)
      return manager.stop(id)
    }
    case 'servers.restart': {
      const { id } = z.object({ id: serverIdSchema }).parse(payload)
      return manager.restart(id)
    }
    case 'servers.kill': {
      const { id } = z.object({ id: serverIdSchema }).parse(payload)
      return manager.kill(id)
    }
    case 'servers.install': {
      const { id } = z.object({ id: serverIdSchema }).parse(payload)
      return manager.install(id)
    }
    case 'servers.command': {
      const { id, command } = z
        .object({ id: serverIdSchema, command: z.string().min(1).max(2000) })
        .parse(payload)
      await manager.command(id, command)
      return
    }
    case 'servers.logs': {
      const { id, limit } = z
        .object({ id: serverIdSchema, limit: z.number().int().min(1).max(4000).optional() })
        .parse(payload)
      return manager.logs(id, limit)
    }
    case 'servers.clearLogs': {
      const { id } = z.object({ id: serverIdSchema }).parse(payload)
      manager.clearLogs(id)
      return
    }
    case 'servers.players': {
      const { id } = z.object({ id: serverIdSchema }).parse(payload)
      return manager.players(id)
    }
    case 'servers.kick': {
      const { id, player, reason } = z
        .object({ id: serverIdSchema, player: z.string().min(1).max(64), reason: z.string().max(200).optional() })
        .parse(payload)
      await manager.kick(id, player, reason)
      return
    }
    case 'servers.ban': {
      const { id, player, reason } = z
        .object({ id: serverIdSchema, player: z.string().min(1).max(64), reason: z.string().max(200).optional() })
        .parse(payload)
      await manager.ban(id, player, reason)
      return
    }
    case 'servers.unban': {
      const { id, player } = z
        .object({ id: serverIdSchema, player: z.string().min(1).max(64) })
        .parse(payload)
      await manager.unban(id, player)
      return
    }
    case 'servers.bans': {
      const { id } = z.object({ id: serverIdSchema }).parse(payload)
      return manager.bans(id)
    }

    /* ---------- Files ---------- */
    case 'files.list': {
      const { id, dir } = z
        .object({ id: serverIdSchema, dir: z.string().max(1000).optional() })
        .parse(payload)
      return listFiles(id, dir ?? '')
    }
    case 'files.read': {
      const { id, path } = z.object({ id: serverIdSchema, path: z.string().min(1).max(1000) }).parse(payload)
      return readTextFile(id, path)
    }
    case 'files.write': {
      const { id, path, content } = z
        .object({ id: serverIdSchema, path: z.string().min(1).max(1000), content: z.string().max(5_000_000) })
        .parse(payload)
      writeTextFile(id, path, content)
      return
    }
    case 'files.remove': {
      const { id, path } = z.object({ id: serverIdSchema, path: z.string().min(1).max(1000) }).parse(payload)
      removeFile(id, path)
      return
    }
    case 'files.rename': {
      const { id, from, to } = z
        .object({ id: serverIdSchema, from: z.string().min(1).max(1000), to: z.string().min(1).max(1000) })
        .parse(payload)
      renameFile(id, from, to)
      return
    }
    case 'files.mkdir': {
      const { id, path } = z.object({ id: serverIdSchema, path: z.string().min(1).max(1000) }).parse(payload)
      const server = manager.require(id)
      mkdirSync(guardPath(server.installPath, path), { recursive: true })
      return
    }

    /* ---------- Network ---------- */
    case 'network.checkPort': {
      const { port, protocol } = z
        .object({ port: portSchema, protocol: z.enum(['tcp', 'udp']) })
        .parse(payload)
      return checkPort(port, protocol)
    }
    case 'network.mappings':
      return mappings()
    case 'network.map': {
      const { port, protocol, description } = z
        .object({
          port: portSchema,
          protocol: z.enum(['tcp', 'udp']),
          description: z.string().max(60)
        })
        .parse(payload)
      return mapPort(port, protocol, description)
    }
    case 'network.unmap': {
      const { id } = z.object({ id: z.string().min(1).max(64) }).parse(payload)
      await unmapPort(id)
      return
    }
    case 'network.firewall':
      return firewallGuidance()
    case 'network.lanPeers':
      return lan.list()

    /* ---------- Backups ---------- */
    case 'backups.list': {
      const { serverId } = z.object({ serverId: serverIdSchema }).parse(payload)
      return manager.require(serverId).backups
    }
    case 'backups.create': {
      const { serverId, options } = z
        .object({
          serverId: serverIdSchema,
          options: z.object({ name: z.string().max(80).optional() }).optional()
        })
        .parse(payload)
      return manager.createBackup(serverId, options?.name, false)
    }
    case 'backups.restore': {
      const { serverId, backupId } = z
        .object({ serverId: serverIdSchema, backupId: shortId })
        .parse(payload)
      await manager.restoreBackup(serverId, backupId)
      return
    }
    case 'backups.remove': {
      const { serverId, backupId } = z
        .object({ serverId: serverIdSchema, backupId: shortId })
        .parse(payload)
      await manager.removeBackup(serverId, backupId)
      return
    }

    /* ---------- Schedules ---------- */
    case 'schedules.list':
      return allSchedules()
    case 'schedules.upsert': {
      const { serverId, schedule } = z
        .object({ serverId: serverIdSchema, schedule: scheduleSchema })
        .parse(payload)
      if (!cron.validate(schedule.cron)) throw new Error('That cron expression is not valid.')
      const server = manager.require(serverId)
      const index = server.schedules.findIndex((entry) => entry.id === schedule.id)
      if (index >= 0) server.schedules[index] = schedule
      else server.schedules.push(schedule)
      saveSoon()
      syncSchedules()
      return schedule
    }
    case 'schedules.remove': {
      const { serverId, scheduleId } = z
        .object({ serverId: serverIdSchema, scheduleId: shortId })
        .parse(payload)
      const server = manager.require(serverId)
      server.schedules = server.schedules.filter((entry) => entry.id !== scheduleId)
      saveSoon()
      syncSchedules()
      return
    }
    case 'schedules.runNow': {
      const { serverId, scheduleId } = z
        .object({ serverId: serverIdSchema, scheduleId: shortId })
        .parse(payload)
      const server = manager.require(serverId)
      const schedule = server.schedules.find((entry) => entry.id === scheduleId)
      if (!schedule) throw new Error('That schedule no longer exists.')
      await runSchedule(serverId, schedule)
      return
    }

    /* ---------- Updates & app ---------- */
    case 'app.activity':
      return getStore().activity
    case 'app.checkForUpdates':
      return checkForUpdates()
    case 'app.downloadUpdate':
      await downloadUpdate()
      return
    case 'app.installUpdate':
      installUpdate()
      return
    case 'app.updateStatus':
      return updateStatus()
    case 'app.openLogs': {
      const result = await shell.openPath(paths.logs)
      if (result) throw new Error(result)
      return
    }
    case 'app.relaunch':
      app.relaunch()
      app.exit(0)
      return

    default:
      throw new Error(`Unknown action: ${method}`)
  }
}

/** ---------- File helpers (all paths are confined to the server folder) ---------- */

function guardPath(root: string, relative: string): string {
  const target = safeJoin(root, relative)
  if (existsSync(target)) {
    const stat = lstatSync(target)
    if (stat.isSymbolicLink()) throw new Error('Symbolic links are not supported in the file editor.')
  }
  const realRoot = existsSync(root) ? realpathSync(root) : root
  let parent = target
  while (!existsSync(parent)) parent = dirname(parent)
  const realParent = realpathSync(parent)
  if (realParent !== realRoot && !realParent.startsWith(realRoot + require('node:path').sep)) {
    throw new Error('That path is outside the server folder.')
  }
  return target
}

function listFiles(id: string, dir: string): { name: string; path: string; dir: boolean; size: number; modified: number }[] {
  const server = manager.require(id)
  const target = guardPath(server.installPath, dir)
  if (!existsSync(target)) return []
  return readdirSync(target, { withFileTypes: true })
    .filter((entry) => !entry.isSymbolicLink() && entry.name !== '.hosthive')
    .map((entry) => {
      const full = join(target, entry.name)
      let size = 0
      let modified = 0
      try {
        const stat = statSync(full)
        size = stat.size
        modified = stat.mtimeMs
      } catch {
        /* ignore */
      }
      return {
        name: entry.name,
        path: join(dir, entry.name).replace(/\\/g, '/'),
        dir: entry.isDirectory(),
        size,
        modified
      }
    })
    .sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
}

function readTextFile(id: string, relative: string): string {
  const server = manager.require(id)
  const target = guardPath(server.installPath, relative)
  if (!existsSync(target)) throw new Error('That file does not exist.')
  const stat = statSync(target)
  if (stat.isDirectory()) throw new Error('That is a folder, not a file.')
  if (stat.size > 2_000_000) throw new Error('This file is larger than 2 MB — edit it with an external editor.')
  const content = readFileSync(target, 'utf8')
  if (content.includes('\u0000')) throw new Error('That looks like a binary file, not text.')
  return content
}

function writeTextFile(id: string, relative: string, content: string): void {
  const server = manager.require(id)
  const target = guardPath(server.installPath, relative)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content, 'utf8')
}

function removeFile(id: string, relative: string): void {
  const server = manager.require(id)
  if (!relative || relative === '.' || relative === '/') throw new Error('Refusing to delete the server root.')
  const target = guardPath(server.installPath, relative)
  if (!existsSync(target)) return
  rmSync(target, { recursive: true, force: true })
}

function renameFile(id: string, from: string, to: string): void {
  const server = manager.require(id)
  const source = guardPath(server.installPath, from)
  const target = guardPath(server.installPath, to)
  if (!existsSync(source)) throw new Error('The source file no longer exists.')
  if (existsSync(target)) throw new Error('A file with that name already exists.')
  mkdirSync(dirname(target), { recursive: true })
  renameSync(source, target)
}

export function unregisterIpc(): void {
  ipcMain.removeHandler(CHANNEL)
  trustedWindowId = null
}
