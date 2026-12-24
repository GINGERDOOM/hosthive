import type {
  ActivityItem,
  AppSettings,
  AppUpdateInfo,
  BackupOptions,
  CreateServerInput,
  GameModule,
  HostHiveApi,
  HostHiveEvent,
  LanPeer,
  LogLine,
  MetricPoint,
  Player,
  PortMapping,
  ServerBackup,
  ServerInstance,
  ServerSchedule,
  UpdateServerPatch
} from '@shared/types'
import { APP_VERSION } from '@shared/types'
import minecraft from '../../../../games/minecraft/manifest.json'
import valheim from '../../../../games/valheim/manifest.json'
import cs2 from '../../../../games/cs2/manifest.json'
import factorio from '../../../../games/factorio/manifest.json'
import palworld from '../../../../games/palworld/manifest.json'
import projectZomboid from '../../../../games/project-zomboid/manifest.json'
import sevenDays from '../../../../games/7-days-to-die/manifest.json'
import rust from '../../../../games/rust/manifest.json'
import ark from '../../../../games/ark/manifest.json'
import tf2 from '../../../../games/tf2/manifest.json'
import satisfactory from '../../../../games/satisfactory/manifest.json'
import enshrouded from '../../../../games/enshrouded/manifest.json'
import garrysMod from '../../../../games/garrys-mod/manifest.json'
import vRising from '../../../../games/v-rising/manifest.json'

/**
 * Browser preview backend.
 *
 * The Electron app talks to a real process manager. In a plain browser we
 * emulate the same API so the entire interface can be explored, screenshotted
 * and developed without packaging a 300 MB desktop app. Nothing here touches
 * the host.
 */

export const demoModules = [
  minecraft,
  valheim,
  cs2,
  factorio,
  palworld,
  projectZomboid,
  sevenDays,
  rust,
  ark,
  tf2,
  satisfactory,
  enshrouded,
  garrysMod,
  vRising
] as unknown as GameModule[]

const NOW = Date.now()
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const NAMES = [
  'Nova', 'Kai', 'Ari', 'Mika', 'Juno', 'Rook', 'Sage', 'Wren', 'Ezra', 'Luna',
  'Theo', 'Iris', 'Milo', 'Zara', 'Finn', 'Nia', 'Otis', 'Rhea', 'Leo', 'Vera',
  'Ash', 'Cleo', 'Dax', 'Isla', 'Remy', 'Sora', 'Tess', 'Umi', 'Vale', 'Yara',
  'Bram', 'Cora', 'Eli', 'Faye', 'Gus', 'Hana', 'Ivo', 'Jade', 'Kit', 'Lark'
]

function players(count: number, seed = 0): Player[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `ply_${seed}_${index}`,
    name: NAMES[(index + seed) % NAMES.length] + (index >= NAMES.length ? String(Math.floor(index / NAMES.length) + 1) : ''),
    joinedAt: NOW - (index * 7 + 3) * 60_000,
    ping: 14 + ((index * 17 + seed * 5) % 68),
    online: true
  }))
}

function history(cpu: number, ramPct: number, playerCount: number, seed = 1): MetricPoint[] {
  return Array.from({ length: 26 }, (_, index) => {
    const wobble = Math.sin((index + seed) * 0.8) * 5 + Math.cos((index + seed) * 0.31) * 3
    return {
      t: NOW - (25 - index) * 10_000,
      cpu: Math.max(2, Math.round(cpu + wobble)),
      ram: Math.max(4, Math.min(98, Math.round(ramPct + wobble * 0.55))),
      netIn: Math.round(120 + Math.sin(index / 3) * 60),
      netOut: Math.round(80 + Math.cos(index / 4) * 40),
      players: Math.max(0, playerCount - Math.floor((25 - index) / 9))
    }
  })
}

function settingsFor(module: GameModule, overrides: Record<string, string | number | boolean> = {}) {
  const result: Record<string, string | number | boolean> = {}
  for (const field of module.settings) result[field.key] = field.default
  return { ...result, ...overrides }
}

function backups(prefix: string, sizes: number[]): ServerBackup[] {
  return sizes.map((size, index) => ({
    id: `bkp_${prefix}${index}`,
    name: index === 0 ? 'Automatic backup' : index === 1 ? 'Before update' : 'Manual backup',
    createdAt: NOW - [2 * 3_600_000, 30 * 3_600_000, 4 * 86_400_000][index] || (index + 1) * 86_400_000,
    sizeMB: size,
    fileName: `${prefix}_${index}.zip`,
    automatic: index === 0
  }))
}

function schedules(prefix: string, offline = false): ServerSchedule[] {
  const base: ServerSchedule[] = [
    { id: `sch_${prefix}bak`, kind: 'backup', cron: '0 4 * * *', enabled: true, lastRunAt: NOW - 5 * 3_600_000 },
    { id: `sch_${prefix}rst`, kind: 'restart', cron: '0 5 * * *', enabled: !offline }
  ]
  return base
}

const mc = demoModules[0]

function makeServer(config: {
  id: string
  name: string
  version: string
  port: number
  maxPlayers: number
  memoryMB: number
  status: ServerInstance['status']
  online: number
  cpu: number
  ramPct: number
  art: ServerInstance['gameArt']
  accent: { from: string; to: string }
  uptime: number
  seed: number
  notes?: string
}): ServerInstance {
  const playerList = players(config.online, config.seed)
  return {
    id: config.id,
    name: config.name,
    gameId: config.id === 'srv_lobby' ? 'minecraft' : 'minecraft',
    gameName: 'Minecraft',
    gameArt: config.art,
    accent: config.accent,
    status: config.status,
    port: config.port,
    queryPort: config.port + 1,
    maxPlayers: config.maxPlayers,
    version: config.version,
    branch: 'public',
    autoStart: config.name === 'Lobby' || config.name === 'Survival World',
    autoRestart: true,
    memoryMB: config.memoryMB,
    installPath: `C:\\Users\\Dave\\HostHive\\servers\\${config.id}`,
    createdAt: NOW - (config.seed + 8) * 86_400_000,
    updatedAt: NOW - 600_000,
    lastStartedAt: config.status === 'offline' ? undefined : NOW - config.uptime * 1000,
    players: playerList,
    cpu: config.cpu,
    ramMB: Math.round((config.memoryMB * config.ramPct) / 100),
    diskMB: 480 + config.seed * 137,
    uptimeSec: config.uptime,
    address: `192.168.1.42:${config.port}`,
    motd: `${config.name} · hosted with HostHive`,
    installed: true,
    installProgress: 100,
    installMessage: 'Ready to start',
    backups: backups(config.id.replace('srv_', ''), [812 - config.seed * 11, 764, 702]),
    schedules: schedules(config.id.replace('srv_', ''), config.status === 'offline'),
    settings: settingsFor(mc, {
      motd: config.name,
      'max-players': config.maxPlayers,
      'view-distance': 10,
      'server-port': config.port
    }),
    notes: config.notes,
    extraArgs: '',
    history: config.status === 'offline' ? [] : history(config.cpu, config.ramPct, config.online, config.seed)
  }
}

export const demoServers: ServerInstance[] = [
  makeServer({
    id: 'srv_lobby',
    name: 'Lobby',
    version: 'Velocity 3.3.0',
    port: 25565,
    maxPlayers: 64,
    memoryMB: 8192,
    status: 'online',
    online: 28,
    cpu: 23,
    ramPct: 41,
    art: 'blocks',
    accent: { from: '#6BBF59', to: '#2F7A43' },
    uptime: 6 * 3600 + 42 * 60,
    seed: 1,
    notes: 'Velocity proxy that routes players to the rest of the network.'
  }),
  makeServer({
    id: 'srv_survival',
    name: 'Survival World',
    version: 'Paper 1.21.8',
    port: 25566,
    maxPlayers: 50,
    memoryMB: 12288,
    status: 'online',
    online: 15,
    cpu: 37,
    ramPct: 58,
    art: 'forest',
    accent: { from: '#D98E4A', to: '#6F3D21' },
    uptime: 2 * 86_400,
    seed: 2,
    notes: 'Season 4 — vanilla+ with a few quality-of-life plugins.'
  }),
  makeServer({
    id: 'srv_creative',
    name: 'Creative Plots',
    version: 'Paper 1.21.8',
    port: 25567,
    maxPlayers: 32,
    memoryMB: 6144,
    status: 'starting',
    online: 8,
    cpu: 18,
    ramPct: 33,
    art: 'island',
    accent: { from: '#78C4A8', to: '#3A7F8C' },
    uptime: 14,
    seed: 3
  }),
  makeServer({
    id: 'srv_skyblock',
    name: 'Skyblock',
    version: 'Purpur 1.21.8',
    port: 25568,
    maxPlayers: 40,
    memoryMB: 8192,
    status: 'online',
    online: 22,
    cpu: 46,
    ramPct: 64,
    art: 'ocean',
    accent: { from: '#5FB6E8', to: '#28648F' },
    uptime: 19 * 3600 + 8 * 60,
    seed: 4
  }),
  makeServer({
    id: 'srv_pvp',
    name: 'PvP Arena',
    version: 'Minestom 1.0',
    port: 25569,
    maxPlayers: 24,
    memoryMB: 4096,
    status: 'offline',
    online: 0,
    cpu: 0,
    ramPct: 0,
    art: 'arena',
    accent: { from: '#E2835C', to: '#7A2D24' },
    uptime: 0,
    seed: 5,
    notes: 'Custom kits, 1v1 ranked and weekend tournaments.'
  }),
  makeServer({
    id: 'srv_modded',
    name: 'Modded Network',
    version: 'Forge 1.20.1',
    port: 25570,
    maxPlayers: 60,
    memoryMB: 16384,
    status: 'online',
    online: 12,
    cpu: 71,
    ramPct: 82,
    art: 'space',
    accent: { from: '#9B8AFB', to: '#5A3EA8' },
    uptime: 3 * 3600 + 5 * 60,
    seed: 6,
    notes: 'Create: Astral + 140 mods. Watch memory usage.'
  }),
  makeServer({
    id: 'srv_event',
    name: 'Event Server',
    version: 'Vanilla 1.21.8',
    port: 25571,
    maxPlayers: 20,
    memoryMB: 4096,
    status: 'offline',
    online: 0,
    cpu: 0,
    ramPct: 0,
    art: 'snow',
    accent: { from: '#9FC6DA', to: '#4A6E85' },
    uptime: 0,
    seed: 7,
    notes: 'Spin up for community nights, then shut down.'
  })
]

/* ---------- Demo console logs ---------- */

function logLine(
  text: string,
  stream: LogLine['stream'],
  offsetMs: number,
  index: number,
  serverId: string
): LogLine {
  return { id: `log_${serverId}_${index}`, t: NOW - offsetMs, stream, text }
}

function seedLogs(server: ServerInstance): LogLine[] {
  const lines: [string, LogLine['stream']][] = []
  if (server.status === 'offline') {
    lines.push(
      ['[Server thread/INFO]: Stopping the server', 'stdout'],
      ['[Server thread/INFO]: Saving worlds', 'stdout'],
      ['[Server thread/INFO]: Saving chunks for level \'world\'/minecraft:overworld', 'stdout'],
      ['[Server thread/INFO]: ThreadedAnvilChunkStorage: All dimensions are saved', 'stdout'],
      ['Server stopped', 'system']
    )
  } else {
    lines.push(
      ['Starting minecraft server version 1.21.8', 'stdout'],
      ['Loading properties', 'stdout'],
      ['Default game type: SURVIVAL', 'stdout'],
      ['Generating keypair', 'stdout'],
      ['Starting Minecraft server on 0.0.0.0:25565', 'stdout'],
      ['Using epoll channel type', 'stdout'],
      ['Preparing level "world"', 'stdout'],
      ['Preparing start region for dimension minecraft:overworld', 'stdout'],
      ['Time elapsed: 843 ms', 'stdout'],
      ['[Server thread/INFO]: Done (4.821s)! For help, type "help"', 'stdout'],
      ['Server is ready — players can connect.', 'system'],
      ['Nova joined the game', 'join'],
      ['Rook joined the game', 'join'],
      ['<Nova> anyone got spare diamonds?', 'chat'],
      ['<Rook> check the chest at spawn', 'chat'],
      ['Mika joined the game', 'join'],
      ['<Mika> the new spawn looks amazing', 'chat'],
      ['Ari joined the game', 'join'],
      ['<Ari> starting the community build in 10', 'chat'],
      ['Sage joined the game', 'join'],
      ['<Nova> omw', 'chat'],
      ['Wren left the game', 'leave'],
      ['[Server thread/WARN]: Can\'t keep up! Is the server overloaded? Running 2143ms behind', 'stderr'],
      ['Juno joined the game', 'join'],
      ['<Juno> hello hive', 'chat'],
      ['[Server thread/INFO]: Saving chunks for level \'world\'/minecraft:overworld', 'stdout']
    )
  }
  return lines.map(([text, stream], index) =>
    logLine(text, stream, (lines.length - index) * 7000, index, server.id)
  )
}

const logs: Record<string, LogLine[]> = {}
for (const server of demoServers) logs[server.id] = seedLogs(server)

/* ---------- Demo files ---------- */

function serverFiles(server: ServerInstance): Record<string, string> {
  const module = demoModules.find((entry) => entry.id === server.gameId) ?? mc
  const files: Record<string, string> = {}
  for (const template of module.files) {
    const path = template.path.replace(/\{serverName\}/g, server.name)
    files[path] = template.content
      .replace(/\{port\}/g, String(server.port))
      .replace(/\{maxPlayers\}/g, String(server.maxPlayers))
      .replace(/\{serverName\}/g, server.name)
  }
  if (server.gameId === 'minecraft') {
    files['server.properties'] = [
      '#Minecraft server properties',
      '#Generated by HostHive',
      `motd=${server.name} · hosted with HostHive`,
      'gamemode=survival',
      'difficulty=normal',
      'pvp=true',
      'online-mode=true',
      `max-players=${server.maxPlayers}`,
      `server-port=${server.port}`,
      'view-distance=10',
      'simulation-distance=10',
      'white-list=false',
      'enable-command-block=false',
      'level-seed=',
      ''
    ].join('\n')
    files['ops.json'] = JSON.stringify([{ uuid: '069a79f4-44e9-4726-a5be-fca90e38aaf5', name: 'Dave', level: 4, bypassesPlayerLimit: true }], null, 2)
    files['whitelist.json'] = JSON.stringify(players(3, 2).map((p) => ({ uuid: `demo-${p.id}`, name: p.name })), null, 2)
    files['plugins/README.md'] = '# Plugins\n\nDrop Paper plugins (.jar) in this folder and restart the server.\n'
    files['logs/latest.log'] = 'See the Console tab for live output.\n'
    files['start.sh'] = `#!/usr/bin/env bash\ncd "$(dirname "$0")"\njava -Xmx${server.memoryMB}M -jar server.jar nogui\n`
  }
  files['HOSTHIVE.md'] = `# ${server.name}\n\nManaged by HostHive.\n`
  return files
}

const filesByServer: Record<string, Record<string, string>> = {}
for (const server of demoServers) filesByServer[server.id] = serverFiles(server)

/* ---------- Demo state ---------- */

const listeners = new Set<(event: HostHiveEvent) => void>()
function emit(event: HostHiveEvent) {
  for (const listener of listeners) listener(event)
}

let settings: AppSettings = {
  theme: 'dark',
  onboardingComplete: true,
  closeToTray: true,
  startMinimized: false,
  autoUpdate: true,
  telemetry: false,
  crashReports: false,
  autoStartOnBoot: false,
  defaultInstallDir: 'C:\\Users\\Dave\\HostHive\\servers',
  defaultMemoryMB: 6144,
  lanDiscovery: true,
  upnp: false,
  showAdvanced: false,
  reduceMotion: false,
  user: { name: 'Dave', role: 'Owner', avatarColor: '#F6A623' }
}

const activity: ActivityItem[] = [
  { id: 'act_1', t: NOW - 2 * 60_000, kind: 'start', title: 'Lobby is online', detail: '28 players connected', serverId: 'srv_lobby' },
  { id: 'act_2', t: NOW - 6 * 60_000, kind: 'player', title: 'Nova joined Lobby', serverId: 'srv_lobby' },
  { id: 'act_3', t: NOW - 34 * 60_000, kind: 'backup', title: 'Automatic backup completed', detail: 'Survival World · 764 MB', serverId: 'srv_survival' },
  { id: 'act_4', t: NOW - 68 * 60_000, kind: 'error', title: 'Modded Network is low on memory', detail: '82% of 16 GB in use', serverId: 'srv_modded' },
  { id: 'act_5', t: NOW - 3 * 3_600_000, kind: 'install', title: 'Skyblock installed', detail: 'Purpur 1.21.8 · 617 MB', serverId: 'srv_skyblock' },
  { id: 'act_6', t: NOW - 26 * 3_600_000, kind: 'stop', title: 'Event Server stopped', detail: 'Scheduled shutdown', serverId: 'srv_event' }
]

const lanPeers: LanPeer[] = [
  { id: 'peer_cs2', name: 'Living Room PC', gameId: 'cs2', gameName: 'Counter-Strike 2', host: '192.168.1.67', port: 27015, players: 4, maxPlayers: 10, lastSeen: NOW },
  { id: 'peer_valheim', name: 'Workshop MacBook', gameId: 'valheim', gameName: 'Valheim', host: '192.168.1.83', port: 2456, players: 2, maxPlayers: 10, lastSeen: NOW }
]

const mappings: PortMapping[] = []
const bans: Record<string, string[]> = { srv_pvp: ['Griefer42'] }
let currentBackupId = 0

function findServer(id: string): ServerInstance {
  const server = demoServers.find((entry) => entry.id === id)
  if (!server) throw new Error('That server no longer exists.')
  return server
}

function push(server: ServerInstance) {
  emit({ type: 'server:updated', server: { ...server } })
}

function addLog(server: ServerInstance, text: string, stream: LogLine['stream'] = 'stdout') {
  const line: LogLine = { id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, t: Date.now(), stream, text }
  logs[server.id] = [...(logs[server.id] ?? []), line].slice(-2000)
  emit({ type: 'server:log', serverId: server.id, lines: [line] })
}

function addActivity(item: Omit<ActivityItem, 'id' | 't'>) {
  const full: ActivityItem = { ...item, id: `act_${Date.now()}`, t: Date.now() }
  activity.unshift(full)
  emit({ type: 'app:activity', item: full })
}

function toast(tone: 'success' | 'error' | 'info', title: string, message?: string) {
  emit({ type: 'toast', tone, title, message })
}

function hostMetrics() {
  const online = demoServers.filter((server) => server.status === 'online' || server.status === 'starting')
  const avgCpu = online.length ? Math.round(online.reduce((sum, server) => sum + server.cpu, 0) / online.length) : 0
  return {
    cpu: avgCpu,
    ramUsedGB: 18.6,
    ramTotalGB: 32,
    diskFreeGB: 421,
    diskTotalGB: 1024,
    uptimeSec: 3 * 86_400 + 4 * 3600,
    hostname: 'DAVE-DESKTOP',
    platform: 'win32',
    arch: 'x64',
    appVersion: APP_VERSION,
    onlineServers: demoServers.filter((server) => server.status === 'online').length,
    totalServers: demoServers.length
  }
}

/** Gentle metric drift keeps charts and status lights alive in the preview. */
setInterval(() => {
  for (const server of demoServers) {
    if (server.status !== 'online') continue
    server.cpu = Math.max(6, Math.min(94, Math.round(server.cpu + (Math.random() - 0.5) * 6)))
    const memoryPressure = (server.ramMB / server.memoryMB) * 100
    server.ramMB = Math.round(server.memoryMB * Math.max(0.15, Math.min(0.95, (memoryPressure + (Math.random() - 0.5) * 2) / 100)))
    server.uptimeSec += 6
    server.history = [
      ...(server.history ?? []).slice(-60),
      { t: Date.now(), cpu: server.cpu, ram: Math.round((server.ramMB / server.memoryMB) * 100), netIn: 0, netOut: 0, players: server.players.length }
    ]
    push(server)
  }
  emit({ type: 'app:metrics', metrics: hostMetrics() })
}, 6000)

/* ---------- Demo API ---------- */

export const demoApi: HostHiveApi = {
  isElectron: true,
  platform: 'win32',
  appVersion: APP_VERSION,

  system: {
    metrics: async () => hostMetrics(),
    interfaces: async () => [
      { name: 'Ethernet', address: '192.168.1.42', family: 'IPv4', internal: false, mac: 'A4:2B:8C:11:9F:03' },
      { name: 'Loopback', address: '127.0.0.1', family: 'IPv4', internal: true }
    ],
    openExternal: async (url) => {
      window.open(url, '_blank', 'noopener,noreferrer')
    },
    showItemInFolder: async () => {},
    chooseFolder: async () => null,
    getPaths: async () => ({
      data: 'C:\\Users\\Dave\\HostHive',
      servers: 'C:\\Users\\Dave\\HostHive\\servers',
      backups: 'C:\\Users\\Dave\\HostHive\\backups',
      modules: 'C:\\Users\\Dave\\HostHive\\modules',
      logs: 'C:\\Users\\Dave\\HostHive\\logs'
    })
  },

  settings: {
    get: async () => ({ ...settings }),
    update: async (patch) => {
      settings = { ...settings, ...patch, user: { ...settings.user, ...(patch.user ?? {}) } }
      return { ...settings }
    }
  },

  modules: {
    list: async () => demoModules,
    refresh: async () => demoModules,
    installFromFolder: async () => {
      throw new Error('Adding community modules is only available in the desktop app.')
    }
  },

  servers: {
    list: async () => demoServers.map((server) => ({ ...server })),
    get: async (id) => ({ ...findServer(id) }),
    create: async (input: CreateServerInput) => {
      const module = demoModules.find((entry) => entry.id === input.gameId)
      if (!module) throw new Error('That game module is not installed.')
      const id = `srv_${Math.random().toString(16).slice(2, 10)}`
      const server: ServerInstance = {
        id,
        name: input.name,
        gameId: module.id,
        gameName: module.name,
        gameArt: module.art,
        accent: module.accent,
        status: 'offline',
        port: input.port,
        queryPort: module.defaultQueryPort,
        maxPlayers: input.maxPlayers,
        version: input.version || module.version,
        branch: input.branch || module.install.steamBranch || 'public',
        autoStart: input.autoStart ?? false,
        autoRestart: input.autoRestart ?? true,
        memoryMB: input.memoryMB,
        installPath: `C:\\Users\\Dave\\HostHive\\servers\\${id}`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        players: [],
        cpu: 0,
        ramMB: 0,
        diskMB: 0,
        uptimeSec: 0,
        address: `192.168.1.42:${input.port}`,
        motd: input.name,
        installed: false,
        installProgress: 0,
        installMessage: 'Waiting to install',
        backups: [],
        schedules: [],
        settings: { ...settingsFor(module), ...(input.settings ?? {}) },
        history: []
      }
      demoServers.unshift(server)
      filesByServer[id] = serverFiles(server)
      logs[id] = []
      addActivity({ kind: 'install', title: `Created ${server.name}`, detail: module.name, serverId: id })
      push(server)
      return { ...server }
    },
    update: async (id, patch: UpdateServerPatch) => {
      const server = findServer(id)
      Object.assign(server, patch)
      if (patch.settings) server.settings = { ...server.settings, ...patch.settings }
      server.updatedAt = Date.now()
      push(server)
      return { ...server }
    },
    remove: async (id) => {
      const index = demoServers.findIndex((server) => server.id === id)
      if (index >= 0) demoServers.splice(index, 1)
      delete filesByServer[id]
      delete logs[id]
      emit({ type: 'server:removed', serverId: id })
      toast('info', 'Server removed', 'Removed from this demo workspace.')
    },
    start: async (id) => {
      const server = findServer(id)
      server.status = 'starting'
      push(server)
      addLog(server, 'Starting minecraft server version 1.21.8', 'stdout')
      addLog(server, 'Preparing level "world"', 'stdout')
      await delay(1500)
      server.status = 'online'
      server.lastStartedAt = Date.now()
      server.uptimeSec = 0
      addLog(server, 'Done (4.821s)! For help, type "help"', 'stdout')
      addLog(server, 'Server is ready — players can connect.', 'system')
      push(server)
      addActivity({ kind: 'start', title: `Started ${server.name}`, detail: `Port ${server.port}`, serverId: id })
      return { ...server }
    },
    stop: async (id) => {
      const server = findServer(id)
      server.status = 'stopping'
      push(server)
      addLog(server, 'Stopping the server', 'system')
      await delay(1000)
      server.status = 'offline'
      server.players = []
      server.cpu = 0
      server.ramMB = 0
      server.uptimeSec = 0
      addLog(server, 'Server stopped', 'system')
      push(server)
      addActivity({ kind: 'stop', title: `Stopped ${server.name}`, serverId: id })
      return { ...server }
    },
    restart: async (id) => {
      await demoApi.servers.stop(id)
      return demoApi.servers.start(id)
    },
    kill: async (id) => demoApi.servers.stop(id),
    install: async (id) => {
      const server = findServer(id)
      const module = demoModules.find((entry) => entry.id === server.gameId)
      server.status = 'installing'
      server.installed = false
      server.installProgress = 0
      push(server)
      const phases: [number, string][] = [
        [8, 'Preparing server folder'],
        [26, `Downloading ${module?.name ?? 'server'} files`],
        [49, 'Extracting server files'],
        [72, 'Applying configuration'],
        [91, 'Verifying installation'],
        [100, 'Installation complete']
      ]
      for (const [progress, message] of phases) {
        await delay(560)
        server.installProgress = progress
        server.installMessage = message
        emit({
          type: 'install:progress',
          payload: { serverId: id, phase: progress === 100 ? 'done' : 'downloading', progress, message }
        })
        push(server)
      }
      server.installed = true
      server.status = 'offline'
      server.installMessage = 'Ready to start'
      server.diskMB = 640 + Math.round(Math.random() * 300)
      push(server)
      addLog(server, 'Installation complete. Ready to start.', 'system')
      toast('success', 'Server installed', `${server.name} is ready to start.`)
      return { ...server }
    },
    command: async (id, command) => {
      const server = findServer(id)
      if (server.status !== 'online') throw new Error('This server is not running.')
      addLog(server, `> ${command}`, 'command')
      if (command === 'list') {
        addLog(server, `There are ${server.players.length} of a max of ${server.maxPlayers} players online: ${server.players.map((p) => p.name).join(', ')}`, 'stdout')
      } else if (command === 'stop') {
        await demoApi.servers.stop(id)
      } else {
        await delay(120)
        addLog(server, `Executed: ${command}`, 'system')
      }
    },
    logs: async (id, limit = 500) => (logs[id] ?? []).slice(-limit),
    clearLogs: async (id) => {
      logs[id] = []
      emit({ type: 'server:log', serverId: id, lines: [] })
    },
    players: async (id) => findServer(id).players,
    kick: async (id, player) => {
      const server = findServer(id)
      server.players = server.players.filter((entry) => entry.name !== player)
      addLog(server, `Kicked ${player}`, 'system')
      push(server)
      toast('success', 'Player kicked', `${player} was removed from ${server.name}.`)
    },
    ban: async (id, player) => {
      const server = findServer(id)
      server.players = server.players.filter((entry) => entry.name !== player)
      bans[id] = [...(bans[id] ?? []), player]
      addLog(server, `Banned ${player}`, 'system')
      push(server)
      toast('success', 'Player banned', `${player} can no longer join ${server.name}.`)
    },
    unban: async (id, player) => {
      bans[id] = (bans[id] ?? []).filter((entry) => entry !== player)
    },
    bans: async (id) => bans[id] ?? []
  },

  files: {
    list: async (id, dir = '') => {
      const files = filesByServer[id] ?? {}
      const prefix = dir ? (dir.endsWith('/') ? dir : `${dir}/`) : ''
      const entries = new Map<string, { dir: boolean; size: number; modified: number }>()
      for (const [path, content] of Object.entries(files)) {
        if (!path.startsWith(prefix)) continue
        const rest = path.slice(prefix.length)
        if (!rest) continue
        const [name, ...remainder] = rest.split('/')
        if (name === '.keep') continue
        const isDir = remainder.length > 0
        const existing = entries.get(name)
        entries.set(name, {
          dir: isDir || Boolean(existing?.dir),
          size: isDir ? 0 : content.length,
          modified: NOW - 3_600_000
        })
      }
      return [...entries.entries()]
        .map(([name, meta]) => ({ name, path: prefix + name, dir: meta.dir, size: meta.size, modified: meta.modified }))
        .sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
    },
    read: async (id, path) => {
      const content = filesByServer[id]?.[path]
      if (content === undefined) throw new Error('That file does not exist in the demo workspace.')
      return content
    },
    write: async (id, path, content) => {
      filesByServer[id] = filesByServer[id] ?? {}
      filesByServer[id][path] = content
    },
    remove: async (id, path) => {
      const files = filesByServer[id] ?? {}
      for (const key of Object.keys(files)) {
        if (key === path || key.startsWith(`${path}/`)) delete files[key]
      }
    },
    rename: async (id, from, to) => {
      const files = filesByServer[id] ?? {}
      const entries = Object.entries(files).filter(([key]) => key === from || key.startsWith(`${from}/`))
      for (const [key, value] of entries) {
        delete files[key]
        files[to + key.slice(from.length)] = value
      }
    },
    mkdir: async (id, path) => {
      filesByServer[id] = filesByServer[id] ?? {}
      filesByServer[id][`${path}/.keep`] = ''
    }
  },

  network: {
    checkPort: async (port, protocol) => {
      const used = demoServers.some((server) => server.port === port)
      return {
        port,
        protocol,
        available: !used,
        message: used ? `Port ${port} is already used by a server in this workspace.` : `Port ${port} is free.`
      }
    },
    mappings: async () => mappings,
    map: async (port, protocol, description) => {
      const mapping: PortMapping = {
        id: `map_${Date.now()}`,
        port,
        protocol: protocol === 'tcp' ? 'TCP' : 'UDP',
        description,
        createdAt: Date.now()
      }
      mappings.push(mapping)
      return mapping
    },
    unmap: async (id) => {
      const index = mappings.findIndex((entry) => entry.id === id)
      if (index >= 0) mappings.splice(index, 1)
    },
    firewall: async () => ({
      platform: 'Windows',
      steps: [
        'Open Windows Security → Firewall & network protection → Allow an app through firewall.',
        'Click “Change settings”, then “Allow another app…” and pick the server executable.',
        'Tick both Private and Public networks so friends on other networks can connect.'
      ],
      command:
        'New-NetFirewallRule -DisplayName "HostHive Game Servers" -Direction Inbound -Protocol UDP -LocalPort 25565,25566,25567 -Action Allow'
    }),
    lanPeers: async () => lanPeers
  },

  backups: {
    list: async (serverId) => findServer(serverId).backups,
    create: async (serverId, options?: BackupOptions) => {
      const server = findServer(serverId)
      await delay(900)
      const backup: ServerBackup = {
        id: `bkp_${Date.now().toString(36)}${currentBackupId++}`,
        name: options?.name || 'Manual backup',
        createdAt: Date.now(),
        sizeMB: Math.round(600 + Math.random() * 240),
        fileName: `${server.name.replace(/\s+/g, '-').toLowerCase()}_${Date.now()}.zip`
      }
      server.backups.unshift(backup)
      push(server)
      addActivity({ kind: 'backup', title: `Backed up ${server.name}`, detail: `${backup.sizeMB} MB`, serverId })
      return backup
    },
    restore: async (serverId, backupId) => {
      const server = findServer(serverId)
      const backup = server.backups.find((entry) => entry.id === backupId)
      toast('success', 'Backup restored', `${server.name} will use the ${backup?.name ?? 'selected'} snapshot next start.`)
    },
    remove: async (serverId, backupId) => {
      const server = findServer(serverId)
      server.backups = server.backups.filter((entry) => entry.id !== backupId)
      push(server)
    }
  },

  schedules: {
    list: async () =>
      demoServers.flatMap((server) => server.schedules.map((schedule) => ({ serverId: server.id, serverName: server.name, schedule }))),
    upsert: async (serverId, schedule) => {
      const server = findServer(serverId)
      const index = server.schedules.findIndex((entry) => entry.id === schedule.id)
      if (index >= 0) server.schedules[index] = schedule
      else server.schedules.push(schedule)
      push(server)
      return schedule
    },
    remove: async (serverId, scheduleId) => {
      const server = findServer(serverId)
      server.schedules = server.schedules.filter((entry) => entry.id !== scheduleId)
      push(server)
    },
    runNow: async (serverId, scheduleId) => {
      const server = findServer(serverId)
      const schedule = server.schedules.find((entry) => entry.id === scheduleId)
      if (!schedule) return
      if (schedule.kind === 'backup') {
        await demoApi.backups.create(serverId, { name: 'Scheduled backup' })
      } else if (schedule.kind === 'restart') {
        toast('info', 'Scheduled restart', `${server.name} would restart now.`)
      } else if (schedule.kind === 'start') {
        await demoApi.servers.start(serverId)
      } else if (schedule.kind === 'stop') {
        await demoApi.servers.stop(serverId)
      } else if (schedule.kind === 'command' && schedule.command) {
        await demoApi.servers.command(serverId, schedule.command)
      }
    }
  },

  app: {
    activity: async () => activity,
    checkForUpdates: async () => ({ status: 'up-to-date', version: APP_VERSION }),
    downloadUpdate: async () => {},
    installUpdate: async () => {},
    updateStatus: async () => ({ status: 'up-to-date', version: APP_VERSION }),
    openLogs: async () => {},
    relaunch: async () => {}
  },

  events: {
    on: (handler) => {
      listeners.add(handler)
      return () => listeners.delete(handler)
    }
  }
}
