import { create } from 'zustand'
import type {
  ActivityItem,
  AppSettings,
  AppUpdateInfo,
  CreateServerInput,
  GameModule,
  HostHiveEvent,
  HostMetrics,
  InstallProgress,
  LanPeer,
  LogLine,
  ServerInstance,
  SettingsPatch,
  UpdateServerPatch
} from '@shared/types'
import { api } from '../lib/bridge'
import type { ToastData } from '../components/ui'

interface AppState {
  ready: boolean
  bootError: string | null
  settings: AppSettings
  servers: ServerInstance[]
  modules: GameModule[]
  metrics: HostMetrics | null
  activity: ActivityItem[]
  lanPeers: LanPeer[]
  logs: Record<string, LogLine[]>
  installs: Record<string, InstallProgress[]>
  updateStatus: AppUpdateInfo | null
  toasts: ToastData[]
  createOpen: boolean
  createGameId: string | null
  paletteOpen: boolean
  notificationsOpen: boolean

  init: () => Promise<void>
  applyEvent: (event: HostHiveEvent) => void
  refreshServers: () => Promise<void>
  refreshModules: () => Promise<void>
  refreshLan: () => Promise<void>
  loadLogs: (serverId: string) => Promise<void>
  createServer: (input: CreateServerInput) => Promise<ServerInstance>
  updateServer: (id: string, patch: UpdateServerPatch) => Promise<ServerInstance>
  removeServer: (id: string, deleteFiles: boolean) => Promise<void>
  startServer: (id: string) => Promise<void>
  stopServer: (id: string) => Promise<void>
  restartServer: (id: string) => Promise<void>
  installServer: (id: string) => Promise<void>
  saveSettings: (patch: SettingsPatch) => Promise<void>
  pushToast: (tone: ToastData['tone'], title: string, message?: string) => void
  dismissToast: (id: string) => void
  setCreateOpen: (open: boolean) => void
  openCreate: (gameId?: string) => void
  setPaletteOpen: (open: boolean) => void
  setNotificationsOpen: (open: boolean) => void
}

const defaultSettings: AppSettings = {
  theme: 'dark',
  onboardingComplete: true,
  closeToTray: true,
  startMinimized: false,
  autoUpdate: true,
  telemetry: false,
  crashReports: false,
  autoStartOnBoot: false,
  defaultInstallDir: '',
  defaultMemoryMB: 6144,
  lanDiscovery: true,
  upnp: false,
  showAdvanced: false,
  reduceMotion: false,
  user: { name: 'Player', role: 'Owner', avatarColor: '#F6A623' }
}

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>()
let booted = false

function upsertServer(list: ServerInstance[], server: ServerInstance): ServerInstance[] {
  const index = list.findIndex((entry) => entry.id === server.id)
  if (index === -1) return [server, ...list]
  const next = [...list]
  next[index] = { ...list[index], ...server }
  return next
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  bootError: null,
  settings: defaultSettings,
  servers: [],
  modules: [],
  metrics: null,
  activity: [],
  lanPeers: [],
  logs: {},
  installs: {},
  updateStatus: null,
  toasts: [],
  createOpen: false,
  createGameId: null,
  paletteOpen: false,
  notificationsOpen: false,

  init: async () => {
    if (booted) return
    booted = true
    // Subscribe before the first fetch so nothing that happens during boot is lost.
    api.events.on((event) => get().applyEvent(event))

    try {
      const [settings, servers, modules, metrics, activity, updateStatus, lanPeers] = await Promise.all([
        api.settings.get(),
        api.servers.list(),
        api.modules.list(),
        api.system.metrics(),
        api.app.activity(),
        api.app.updateStatus().catch(() => null),
        api.network.lanPeers().catch(() => [])
      ])
      set({
        settings,
        servers,
        modules,
        metrics,
        activity,
        updateStatus,
        lanPeers,
        ready: true
      })
    } catch (err) {
      set({
        bootError: err instanceof Error ? err.message : String(err),
        ready: true
      })
    }
  },

  applyEvent: (event) => {
    switch (event.type) {
      case 'server:updated':
        set((state) => ({ servers: upsertServer(state.servers, event.server) }))
        break
      case 'server:removed':
        set((state) => ({
          servers: state.servers.filter((server) => server.id !== event.serverId)
        }))
        break
      case 'server:log':
        set((state) => {
          if (!event.lines.length) return { logs: { ...state.logs, [event.serverId]: [] } }
          const existing = state.logs[event.serverId] ?? []
          const known = new Set(existing.map((line) => line.id))
          const additions = event.lines.filter((line) => !known.has(line.id))
          return {
            logs: {
              ...state.logs,
              [event.serverId]: [...existing, ...additions].slice(-2500)
            }
          }
        })
        break
      case 'install:progress':
        set((state) => ({
          installs: {
            ...state.installs,
            [event.payload.serverId]: [...(state.installs[event.payload.serverId] ?? []), event.payload].slice(-40)
          },
          servers: state.servers.map((server) =>
            server.id === event.payload.serverId
              ? {
                  ...server,
                  installProgress: event.payload.progress,
                  installMessage: event.payload.message,
                  status: event.payload.phase === 'done' ? 'offline' : 'installing'
                }
              : server
          )
        }))
        break
      case 'app:metrics':
        set({ metrics: event.metrics })
        break
      case 'app:activity':
        set((state) => ({
          activity: [event.item, ...state.activity.filter((item) => item.id !== event.item.id)].slice(0, 80)
        }))
        break
      case 'lan:peers':
        set({ lanPeers: event.peers })
        break
      case 'update:status':
        set({ updateStatus: event.status })
        break
      case 'toast':
        get().pushToast(event.tone, event.title, event.message)
        break
      default:
        break
    }
  },

  refreshServers: async () => {
    const servers = await api.servers.list()
    set({ servers })
  },

  refreshModules: async () => {
    const modules = await api.modules.refresh()
    set({ modules })
  },

  refreshLan: async () => {
    try {
      set({ lanPeers: await api.network.lanPeers() })
    } catch {
      /* discovery may be disabled */
    }
  },

  loadLogs: async (serverId) => {
    try {
      const lines = await api.servers.logs(serverId, 1200)
      const existing = get().logs[serverId] ?? []
      if (existing.length && lines.length <= existing.length) return
      set((state) => ({ logs: { ...state.logs, [serverId]: lines } }))
    } catch {
      /* server may have been deleted */
    }
  },

  createServer: async (input) => {
    const server = await api.servers.create(input)
    set((state) => ({ servers: upsertServer(state.servers, server) }))
    return server
  },

  updateServer: async (id, patch) => {
    const server = await api.servers.update(id, patch)
    set((state) => ({ servers: upsertServer(state.servers, server) }))
    return server
  },

  removeServer: async (id, deleteFiles) => {
    await api.servers.remove(id, deleteFiles)
    set((state) => ({ servers: state.servers.filter((server) => server.id !== id) }))
  },

  startServer: async (id) => {
    try {
      const server = await api.servers.start(id)
      set((state) => ({ servers: upsertServer(state.servers, server) }))
    } catch (err) {
      get().pushToast('error', 'Could not start server', err instanceof Error ? err.message : String(err))
      throw err
    }
  },

  stopServer: async (id) => {
    try {
      const server = await api.servers.stop(id)
      set((state) => ({ servers: upsertServer(state.servers, server) }))
    } catch (err) {
      get().pushToast('error', 'Could not stop server', err instanceof Error ? err.message : String(err))
      throw err
    }
  },

  restartServer: async (id) => {
    try {
      const server = await api.servers.restart(id)
      set((state) => ({ servers: upsertServer(state.servers, server) }))
    } catch (err) {
      get().pushToast('error', 'Could not restart server', err instanceof Error ? err.message : String(err))
      throw err
    }
  },

  installServer: async (id) => {
    try {
      const server = await api.servers.install(id)
      set((state) => ({ servers: upsertServer(state.servers, server) }))
    } catch (err) {
      // The manager emits a toast with the same detail; callers render inline errors.
      throw err
    }
  },

  saveSettings: async (patch) => {
    try {
      const settings = await api.settings.update(patch)
      set({ settings })
    } catch (err) {
      get().pushToast('error', 'Could not save settings', err instanceof Error ? err.message : String(err))
    }
  },

  pushToast: (tone, title, message) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    set((state) => ({ toasts: [...state.toasts, { id, tone, title, message }].slice(-4) }))
    const timer = setTimeout(() => get().dismissToast(id), 6000)
    toastTimers.set(id, timer)
  },

  dismissToast: (id) => {
    const timer = toastTimers.get(id)
    if (timer) clearTimeout(timer)
    toastTimers.delete(id)
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }))
  },

  setCreateOpen: (open) => set({ createOpen: open, createGameId: open ? get().createGameId : null }),
  openCreate: (gameId) => set({ createOpen: true, createGameId: gameId ?? null }),
  setPaletteOpen: (open) => set({ paletteOpen: open }),
  setNotificationsOpen: (open) => set({ notificationsOpen: open })
}))
