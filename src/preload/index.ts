import { contextBridge, ipcRenderer } from 'electron'
import type { HostHiveApi, HostHiveEvent } from '@shared/types'
import { APP_VERSION } from '@shared/types'

/**
 * The only bridge between the sandboxed renderer and the main process.
 * No Node APIs are exposed; every call is a named, validated operation.
 */

async function invoke<T>(method: string, payload?: unknown): Promise<T> {
  try {
    return (await ipcRenderer.invoke('hosthive:invoke', method, payload)) as T
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err)
    const message = raw
      .replace(/^Error invoking remote method '[^']+':\s*/i, '')
      .replace(/^Error:\s*/i, '')
    throw new Error(message)
  }
}

const api: HostHiveApi = {
  isElectron: true,
  platform: process.platform,
  appVersion: APP_VERSION,
  system: {
    metrics: () => invoke('system.metrics'),
    interfaces: () => invoke('system.interfaces'),
    openExternal: (url) => invoke('system.openExternal', { url }),
    showItemInFolder: (path) => invoke('system.showItemInFolder', { path }),
    chooseFolder: () => invoke('system.chooseFolder'),
    getPaths: () => invoke('system.paths')
  },
  settings: {
    get: () => invoke('settings.get'),
    update: (patch) => invoke('settings.update', { patch })
  },
  modules: {
    list: () => invoke('modules.list'),
    refresh: () => invoke('modules.refresh'),
    installFromFolder: () => invoke('modules.installFromFolder')
  },
  servers: {
    list: () => invoke('servers.list'),
    get: (id) => invoke('servers.get', { id }),
    create: (input) => invoke('servers.create', input),
    update: (id, patch) => invoke('servers.update', { id, patch }),
    remove: (id, deleteFiles) => invoke('servers.remove', { id, deleteFiles }),
    start: (id) => invoke('servers.start', { id }),
    stop: (id) => invoke('servers.stop', { id }),
    restart: (id) => invoke('servers.restart', { id }),
    kill: (id) => invoke('servers.kill', { id }),
    command: (id, command) => invoke('servers.command', { id, command }),
    install: (id) => invoke('servers.install', { id }),
    logs: (id, limit) => invoke('servers.logs', { id, limit }),
    clearLogs: (id) => invoke('servers.clearLogs', { id }),
    players: (id) => invoke('servers.players', { id }),
    kick: (id, player, reason) => invoke('servers.kick', { id, player, reason }),
    ban: (id, player, reason) => invoke('servers.ban', { id, player, reason }),
    unban: (id, player) => invoke('servers.unban', { id, player }),
    bans: (id) => invoke('servers.bans', { id })
  },
  files: {
    list: (id, dir) => invoke('files.list', { id, dir }),
    read: (id, path) => invoke('files.read', { id, path }),
    write: (id, path, content) => invoke('files.write', { id, path, content }),
    remove: (id, path) => invoke('files.remove', { id, path }),
    rename: (id, from, to) => invoke('files.rename', { id, from, to }),
    mkdir: (id, path) => invoke('files.mkdir', { id, path })
  },
  network: {
    checkPort: (port, protocol) => invoke('network.checkPort', { port, protocol }),
    mappings: () => invoke('network.mappings'),
    map: (port, protocol, description) => invoke('network.map', { port, protocol, description }),
    unmap: (id) => invoke('network.unmap', { id }),
    firewall: () => invoke('network.firewall'),
    lanPeers: () => invoke('network.lanPeers')
  },
  backups: {
    list: (serverId) => invoke('backups.list', { serverId }),
    create: (serverId, options) => invoke('backups.create', { serverId, options }),
    restore: (serverId, backupId) => invoke('backups.restore', { serverId, backupId }),
    remove: (serverId, backupId) => invoke('backups.remove', { serverId, backupId })
  },
  schedules: {
    list: () => invoke('schedules.list'),
    upsert: (serverId, schedule) => invoke('schedules.upsert', { serverId, schedule }),
    remove: (serverId, scheduleId) => invoke('schedules.remove', { serverId, scheduleId }),
    runNow: (serverId, scheduleId) => invoke('schedules.runNow', { serverId, scheduleId })
  },
  app: {
    activity: () => invoke('app.activity'),
    checkForUpdates: () => invoke('app.checkForUpdates'),
    downloadUpdate: () => invoke('app.downloadUpdate'),
    installUpdate: () => invoke('app.installUpdate'),
    updateStatus: () => invoke('app.updateStatus'),
    openLogs: () => invoke('app.openLogs'),
    relaunch: () => invoke('app.relaunch')
  },
  events: {
    on: (handler: (event: HostHiveEvent) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, payload: HostHiveEvent): void => handler(payload)
      ipcRenderer.on('hosthive:event', listener)
      return () => ipcRenderer.removeListener('hosthive:event', listener)
    }
  }
}

contextBridge.exposeInMainWorld('hosthive', api)
