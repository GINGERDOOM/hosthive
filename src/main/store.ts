import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { z } from 'zod'
import type {
  ActivityItem,
  AppSettings,
  PortMapping,
  ServerInstance,
  ServerSchedule,
  SettingsPatch
} from '@shared/types'
import { paths, ensurePaths } from './paths'
import { logger } from './logger'

/**
 * Single JSON document, written atomically with a short debounce. HostHive is a
 * local, single-user app — a database would be overkill and makes backups of
 * the app state harder than it needs to be.
 */

const scheduleSchema = z.object({
  id: z.string(),
  kind: z.enum(['restart', 'backup', 'command', 'start', 'stop']),
  cron: z.string(),
  enabled: z.boolean(),
  command: z.string().optional(),
  lastRunAt: z.number().optional()
})

const serverSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    gameId: z.string(),
    gameName: z.string(),
    gameArt: z.string(),
    accent: z.object({ from: z.string(), to: z.string() }),
    status: z.string(),
    port: z.number(),
    queryPort: z.number().optional(),
    maxPlayers: z.number(),
    version: z.string(),
    branch: z.string(),
    autoStart: z.boolean(),
    autoRestart: z.boolean(),
    memoryMB: z.number(),
    installPath: z.string(),
    createdAt: z.number(),
    updatedAt: z.number(),
    settings: z.record(z.union([z.string(), z.number(), z.boolean()])),
    backups: z.array(z.any()).default([]),
    schedules: z.array(scheduleSchema).default([]),
    players: z.array(z.any()).default([]),
    history: z.array(z.any()).default([])
  })
  .passthrough()

const settingsSchema = z
  .object({
    theme: z.enum(['dark', 'light', 'system']).default('dark'),
    onboardingComplete: z.boolean().default(false),
    closeToTray: z.boolean().default(true),
    startMinimized: z.boolean().default(false),
    autoUpdate: z.boolean().default(true),
    telemetry: z.boolean().default(false),
    crashReports: z.boolean().default(false),
    autoStartOnBoot: z.boolean().default(false),
    defaultInstallDir: z.string().default(''),
    defaultMemoryMB: z.number().default(4096),
    lanDiscovery: z.boolean().default(true),
    upnp: z.boolean().default(false),
    showAdvanced: z.boolean().default(false),
    reduceMotion: z.boolean().default(false),
    user: z
      .object({
        name: z.string().default('Player'),
        role: z.string().default('Owner'),
        avatarColor: z.string().default('#F6A623')
      })
      .default({ name: 'Player', role: 'Owner', avatarColor: '#F6A623' })
  })
  .partial()

const storeSchema = z.object({
  version: z.number().default(1),
  servers: z.array(serverSchema).default([]),
  bans: z.record(z.array(z.string())).default({}),
  mappings: z.array(z.any()).default([]),
  activity: z.array(z.any()).default([]),
  settings: settingsSchema.default({})
})

export interface StoreData {
  version: number
  servers: ServerInstance[]
  bans: Record<string, string[]>
  mappings: PortMapping[]
  activity: ActivityItem[]
  settings: AppSettings
}

let data: StoreData | null = null
let saveTimer: NodeJS.Timeout | null = null

export function defaultSettings(): AppSettings {
  return {
    theme: 'dark',
    onboardingComplete: false,
    closeToTray: true,
    startMinimized: false,
    autoUpdate: true,
    telemetry: false,
    crashReports: false,
    autoStartOnBoot: false,
    defaultInstallDir: paths.servers,
    defaultMemoryMB: 4096,
    lanDiscovery: true,
    upnp: false,
    showAdvanced: false,
    reduceMotion: false,
    user: {
      name: process.env.USERNAME || process.env.USER || 'Player',
      role: 'Owner',
      avatarColor: '#F6A623'
    }
  }
}

export function loadStore(): StoreData {
  ensurePaths()
  if (data) return data

  let raw: unknown = {}
  if (existsSync(paths.storeFile)) {
    try {
      raw = JSON.parse(readFileSync(paths.storeFile, 'utf8'))
    } catch (err) {
      logger.error('Could not parse hosthive.json — starting with a clean state', err)
      // Keep the damaged file for the user instead of silently deleting it.
      try {
        renameSync(paths.storeFile, `${paths.storeFile}.corrupt-${Date.now()}`)
      } catch {
        /* ignore */
      }
    }
  }

  const parsed = storeSchema.safeParse(raw)
  const fallback: StoreData = {
    version: 1,
    servers: [],
    bans: {},
    mappings: [],
    activity: [],
    settings: defaultSettings()
  }

  if (!parsed.success) {
    logger.warn('Store validation failed, attempting a lenient load', parsed.error.flatten())
    const lenient = raw as Partial<StoreData>
    data = {
      ...fallback,
      servers: Array.isArray(lenient.servers) ? (lenient.servers as ServerInstance[]) : [],
      bans: lenient.bans ?? {},
      mappings: Array.isArray(lenient.mappings) ? lenient.mappings : [],
      activity: Array.isArray(lenient.activity) ? lenient.activity : [],
      settings: { ...fallback.settings, ...(lenient.settings ?? {}) }
    }
  } else {
    data = {
      version: 1,
      servers: parsed.data.servers as unknown as ServerInstance[],
      bans: parsed.data.bans,
      mappings: parsed.data.mappings as PortMapping[],
      activity: parsed.data.activity as ActivityItem[],
      settings: {
        ...fallback.settings,
        ...(parsed.data.settings as Partial<AppSettings>),
        user: { ...fallback.settings.user, ...(parsed.data.settings.user ?? {}) }
      }
    }
  }

  // A previous run may have ended while servers were live. Children never
  // survive a process restart, so reflect reality.
  for (const server of data.servers) {
    server.status = 'offline'
    server.cpu = 0
    server.ramMB = 0
    server.uptimeSec = 0
    server.pid = undefined
    server.players = []
  }

  return data
}

export function getStore(): StoreData {
  return data ?? loadStore()
}

export function saveNow(): void {
  if (!data) return
  ensurePaths()
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  const tmp = `${paths.storeFile}.tmp`
  try {
    writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8')
    renameSync(tmp, paths.storeFile)
  } catch (err) {
    logger.error('Failed to save store', err)
  }
}

export function saveSoon(): void {
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    saveNow()
  }, 400)
}

export function updateSettings(patch: SettingsPatch): AppSettings {
  const store = getStore()
  store.settings = {
    ...store.settings,
    ...patch,
    user: { ...store.settings.user, ...(patch.user ?? {}) }
  }
  saveSoon()
  return store.settings
}

export function addActivity(item: ActivityItem): void {
  const store = getStore()
  store.activity = [item, ...store.activity].slice(0, 80)
  saveSoon()
}

export function findServer(id: string): ServerInstance | undefined {
  return getStore().servers.find((server) => server.id === id)
}

export function addServer(server: ServerInstance): void {
  const store = getStore()
  store.servers.unshift(server)
  saveSoon()
}

export function removeServerRecord(id: string): void {
  const store = getStore()
  store.servers = store.servers.filter((server) => server.id !== id)
  delete store.bans[id]
  saveSoon()
}

export function setBans(serverId: string, bans: string[]): void {
  getStore().bans[serverId] = bans
  saveSoon()
}

export function getBans(serverId: string): string[] {
  return getStore().bans[serverId] ?? []
}

export function allSchedules(): { serverId: string; serverName: string; schedule: ServerSchedule }[] {
  return getStore().servers.flatMap((server) =>
    server.schedules.map((schedule) => ({
      serverId: server.id,
      serverName: server.name,
      schedule
    }))
  )
}
