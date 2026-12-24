/**
 * HostHive shared types.
 *
 * These types are the contract between the Electron main process, the preload
 * bridge and the React renderer. Keep this file free of runtime dependencies so
 * it can be imported from every process (including the browser demo build).
 */

export const APP_NAME = 'HostHive'
export const APP_TAGLINE = 'HOST. PLAY. SCALE.'
export const APP_VERSION = '1.2.0'
export const LAN_DISCOVERY_PORT = 41420
export const DEFAULT_API_PORT = 5273

export type ServerStatus =
  | 'offline'
  | 'starting'
  | 'online'
  | 'stopping'
  | 'crashed'
  | 'installing'
  | 'updating'

export type InstallKind = 'steamcmd' | 'minecraft' | 'manual' | 'none'

export type ArtStyle =
  | 'blocks'
  | 'forest'
  | 'dust'
  | 'factory'
  | 'space'
  | 'city'
  | 'swamp'
  | 'snow'
  | 'island'
  | 'arena'
  | 'crimson'
  | 'ocean'

export interface SettingOption {
  value: string
  label: string
}

export interface SettingField {
  key: string
  label: string
  description?: string
  type: 'string' | 'number' | 'boolean' | 'select' | 'password' | 'textarea'
  default: string | number | boolean
  options?: SettingOption[]
  min?: number
  max?: number
  step?: number
  unit?: string
  placeholder?: string
  advanced?: boolean
  /** File (relative to the server folder) this value is written to. */
  file?: string
  /** For simple INI/PROPERTIES writers. */
  section?: string
}

export interface FileTemplate {
  path: string
  content: string
  /** Do not overwrite if the file already exists. */
  preserve?: boolean
}

export type ConsoleEvent =
  | 'join'
  | 'leave'
  | 'chat'
  | 'ready'
  | 'error'
  | 'info'
  | 'playerlist'

export interface ConsoleRule {
  /** JavaScript-flavoured regular expression source (no flags). */
  pattern: string
  event: ConsoleEvent
  nameGroup?: number
  messageGroup?: number
  /** Optional human readable summary for the activity feed. */
  label?: string
}

export interface PlayerQuery {
  command: string
  /** Pattern whose global matches are treated as player names. */
  pattern: string
  nameGroup?: number
  /** Some games print a count line before the names. */
  countGroup?: number
}

export interface GameModule {
  id: string
  name: string
  shortName?: string
  tagline: string
  description: string
  developer: string
  genres: string[]
  version: string
  moduleVersion: string
  accent: { from: string; to: string }
  art: ArtStyle
  defaultPort: number
  defaultQueryPort?: number
  protocol: 'tcp' | 'udp' | 'both'
  maxPlayers: number
  website?: string
  docsUrl?: string
  /** Suggested versions, newest first. `latest` always resolves dynamically. */
  versions?: string[]
  /** Selectable Steam branches for SteamCMD-backed modules. */
  branches?: string[]
  featured?: boolean
  official?: boolean
  /** Where the module came from. Added by the module loader. */
  source?: 'bundled' | 'community'
  install: {
    type: InstallKind
    steamAppId?: string
    steamBranch?: string
    javaVersion?: string
    url?: string
    note?: string
    estimatedSizeMB?: number
    /** Optional account token required by the download (e.g. Factorio headless). */
    token?: {
      label: string
      helpUrl: string
      settingKey: string
      placeholder?: string
    }
  }
  start: {
    command: string
    /** Platform-specific executable override. */
    commands?: Partial<Record<'win32' | 'darwin' | 'linux', string>>
    args: string[]
    /** Run through a shell (needed by some .bat/.sh wrappers). Default false. */
    useShell?: boolean
  }
  /** Runs once after install (or before first start) to prepare a world. */
  postInstall?: {
    command: string
    commands?: Partial<Record<'win32' | 'darwin' | 'linux', string>>
    args: string[]
    timeoutMs?: number
  }
  stopCommand: string
  /** How a graceful stop is delivered. Defaults to stdin. */
  stopMethod?: 'stdin' | 'signal'
  /** Format used when writing module settings into config files. */
  configFormat?: 'properties' | 'ini' | 'cfg' | 'json'
  readyPattern?: string
  crashPatterns?: string[]
  settings: SettingField[]
  files: FileTemplate[]
  consoleRules: ConsoleRule[]
  playerQuery?: PlayerQuery
  /** Paths (files or folders) that make up a world backup. Empty = whole folder. */
  backupPaths?: string[]
  /** Console commands for player moderation. `{player}` is replaced. */
  adminCommands?: {
    kick?: string
    ban?: string
    unban?: string
    whitelist?: string
  }
  supports: {
    whitelist?: boolean
    bans?: boolean
    rcon?: boolean
    workshop?: string
    worldUpload?: boolean
  }
}

export interface Player {
  id: string
  name: string
  joinedAt: number
  ping?: number
  online: boolean
}

export interface MetricPoint {
  t: number
  cpu: number
  ram: number
  netIn: number
  netOut: number
  players: number
}

export type ScheduleKind = 'restart' | 'backup' | 'command' | 'start' | 'stop'

export interface ServerSchedule {
  id: string
  kind: ScheduleKind
  cron: string
  enabled: boolean
  command?: string
  lastRunAt?: number
}

export interface ServerBackup {
  id: string
  name: string
  createdAt: number
  sizeMB: number
  fileName: string
  automatic?: boolean
}

export interface ServerInstance {
  id: string
  name: string
  gameId: string
  gameName: string
  gameArt: ArtStyle
  accent: { from: string; to: string }
  status: ServerStatus
  port: number
  queryPort?: number
  maxPlayers: number
  version: string
  branch: string
  autoStart: boolean
  autoRestart: boolean
  memoryMB: number
  installPath: string
  /** Java major version required by this install (Minecraft only). */
  javaVersion?: number
  createdAt: number
  updatedAt: number
  lastStartedAt?: number
  lastExitCode?: number | null
  pid?: number
  players: Player[]
  cpu: number
  ramMB: number
  diskMB: number
  uptimeSec: number
  address: string
  motd?: string
  installed: boolean
  installing?: boolean
  installProgress?: number
  installMessage?: string
  backups: ServerBackup[]
  schedules: ServerSchedule[]
  settings: Record<string, string | number | boolean>
  extraArgs?: string
  notes?: string
  history?: MetricPoint[]
}

export interface HostMetrics {
  cpu: number
  ramUsedGB: number
  ramTotalGB: number
  diskFreeGB: number
  diskTotalGB: number
  uptimeSec: number
  hostname: string
  platform: NodeJS.Platform | string
  arch: string
  appVersion: string
  onlineServers: number
  totalServers: number
}

export interface NetworkInterfaceInfo {
  name: string
  address: string
  family: string
  internal: boolean
  mac?: string
}

export interface LanPeer {
  id: string
  name: string
  gameId: string
  gameName: string
  host: string
  port: number
  players: number
  maxPlayers: number
  lastSeen: number
}

export interface PortMapping {
  id: string
  port: number
  protocol: 'TCP' | 'UDP'
  description: string
  createdAt: number
}

export interface AppSettings {
  theme: 'dark' | 'light' | 'system'
  onboardingComplete: boolean
  closeToTray: boolean
  startMinimized: boolean
  autoUpdate: boolean
  telemetry: boolean
  crashReports: boolean
  autoStartOnBoot: boolean
  defaultInstallDir: string
  defaultMemoryMB: number
  lanDiscovery: boolean
  upnp: boolean
  showAdvanced: boolean
  reduceMotion: boolean
  user: {
    name: string
    role: string
    avatarColor: string
  }
}

export type SettingsPatch = Partial<Omit<AppSettings, 'user'>> & { user?: Partial<AppSettings['user']> }

export interface CreateServerInput {
  gameId: string
  name: string
  port: number
  maxPlayers: number
  memoryMB: number
  version?: string
  branch?: string
  settings?: Record<string, string | number | boolean>
  autoStart?: boolean
  autoRestart?: boolean
  install?: boolean
}

export interface LogLine {
  id: string
  t: number
  stream: 'stdout' | 'stderr' | 'system' | 'command' | 'chat' | 'join' | 'leave'
  text: string
}

export interface InstallProgress {
  serverId: string
  phase: 'preparing' | 'downloading' | 'extracting' | 'configuring' | 'done' | 'error'
  progress: number
  message: string
  detail?: string
}

export interface AppUpdateInfo {
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'up-to-date' | 'error' | 'disabled'
  version?: string
  releaseNotes?: string
  progress?: number
  error?: string
}

export interface ActivityItem {
  id: string
  t: number
  kind: 'start' | 'stop' | 'backup' | 'player' | 'error' | 'install' | 'schedule'
  title: string
  detail?: string
  serverId?: string
}

export interface DashboardSnapshot {
  servers: ServerInstance[]
  metrics: HostMetrics
  modules: GameModule[]
  activity: ActivityItem[]
  lanPeers: LanPeer[]
}

export type UpdateServerPatch = Partial<
  Pick<
    ServerInstance,
    | 'name'
    | 'port'
    | 'queryPort'
    | 'maxPlayers'
    | 'memoryMB'
    | 'autoStart'
    | 'autoRestart'
    | 'settings'
    | 'extraArgs'
    | 'notes'
    | 'motd'
  >
>

export interface BackupOptions {
  name?: string
  automatic?: boolean
}

export interface PortCheckResult {
  port: number
  protocol: 'tcp' | 'udp'
  available: boolean
  message: string
}

export interface FirewallGuidance {
  platform: string
  steps: string[]
  command?: string
}

/** Events pushed from main → renderer. */
export type HostHiveEvent =
  | { type: 'server:updated'; server: ServerInstance }
  | { type: 'server:removed'; serverId: string }
  | { type: 'server:log'; serverId: string; lines: LogLine[] }
  | { type: 'install:progress'; payload: InstallProgress }
  | { type: 'app:metrics'; metrics: HostMetrics }
  | { type: 'lan:peers'; peers: LanPeer[] }
  | { type: 'app:activity'; item: ActivityItem }
  | { type: 'update:status'; status: AppUpdateInfo }
  | { type: 'toast'; tone: 'success' | 'error' | 'info'; title: string; message?: string }

export interface HostHiveApi {
  platform: string
  isElectron: true
  appVersion: string
  system: {
    metrics(): Promise<HostMetrics>
    interfaces(): Promise<NetworkInterfaceInfo[]>
    openExternal(url: string): Promise<void>
    showItemInFolder(path: string): Promise<void>
    chooseFolder(): Promise<string | null>
    getPaths(): Promise<{ data: string; servers: string; backups: string; modules: string; logs: string }>
  }
  settings: {
    get(): Promise<AppSettings>
    update(patch: SettingsPatch): Promise<AppSettings>
  }
  modules: {
    list(): Promise<GameModule[]>
    refresh(): Promise<GameModule[]>
    installFromFolder(): Promise<GameModule | null>
  }
  servers: {
    list(): Promise<ServerInstance[]>
    get(id: string): Promise<ServerInstance | null>
    create(input: CreateServerInput): Promise<ServerInstance>
    update(id: string, patch: UpdateServerPatch): Promise<ServerInstance>
    remove(id: string, deleteFiles: boolean): Promise<void>
    start(id: string): Promise<ServerInstance>
    stop(id: string): Promise<ServerInstance>
    restart(id: string): Promise<ServerInstance>
    kill(id: string): Promise<ServerInstance>
    command(id: string, command: string): Promise<void>
    install(id: string): Promise<ServerInstance>
    logs(id: string, limit?: number): Promise<LogLine[]>
    clearLogs(id: string): Promise<void>
    players(id: string): Promise<Player[]>
    kick(id: string, player: string, reason?: string): Promise<void>
    ban(id: string, player: string, reason?: string): Promise<void>
    unban(id: string, player: string): Promise<void>
    bans(id: string): Promise<string[]>
  }
  files: {
    list(id: string, dir?: string): Promise<{ name: string; path: string; dir: boolean; size: number; modified: number }[]>
    read(id: string, path: string): Promise<string>
    write(id: string, path: string, content: string): Promise<void>
    remove(id: string, path: string): Promise<void>
    rename(id: string, from: string, to: string): Promise<void>
    mkdir(id: string, path: string): Promise<void>
  }
  network: {
    checkPort(port: number, protocol: 'tcp' | 'udp'): Promise<PortCheckResult>
    mappings(): Promise<PortMapping[]>
    map(port: number, protocol: 'tcp' | 'udp', description: string): Promise<PortMapping>
    unmap(id: string): Promise<void>
    firewall(): Promise<FirewallGuidance>
    lanPeers(): Promise<LanPeer[]>
  }
  backups: {
    list(serverId: string): Promise<ServerBackup[]>
    create(serverId: string, options?: BackupOptions): Promise<ServerBackup>
    restore(serverId: string, backupId: string): Promise<void>
    remove(serverId: string, backupId: string): Promise<void>
  }
  schedules: {
    list(): Promise<{ serverId: string; serverName: string; schedule: ServerSchedule }[]>
    upsert(serverId: string, schedule: ServerSchedule): Promise<ServerSchedule>
    remove(serverId: string, scheduleId: string): Promise<void>
    runNow(serverId: string, scheduleId: string): Promise<void>
  }
  app: {
    activity(): Promise<ActivityItem[]>
    checkForUpdates(): Promise<AppUpdateInfo>
    downloadUpdate(): Promise<void>
    installUpdate(): Promise<void>
    updateStatus(): Promise<AppUpdateInfo>
    openLogs(): Promise<void>
    relaunch(): Promise<void>
  }
  events: {
    on(handler: (event: HostHiveEvent) => void): () => void
  }
}
