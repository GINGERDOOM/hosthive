import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { AppUpdateInfo } from '@shared/types'
import { logger } from './logger'
import { getStore } from './store'

/** Thin wrapper around electron-updater with a serialisable status object. */

let status: AppUpdateInfo = { status: 'idle' }
let send: (info: AppUpdateInfo) => void = () => {}

function publish(next: AppUpdateInfo): void {
  status = next
  send(status)
}

function normalizeNotes(notes: unknown): string {
  if (!notes) return ''
  if (typeof notes === 'string') return notes
  if (Array.isArray(notes)) {
    return notes
      .map((note) => (typeof note === 'string' ? note : (note as { note?: string }).note ?? ''))
      .filter(Boolean)
      .join('\n\n')
      .replace(/<[^>]+>/g, '')
  }
  return ''
}

export function initUpdater(sender: (info: AppUpdateInfo) => void): void {
  send = sender
  if (!app.isPackaged) {
    publish({ status: 'disabled', error: 'Updates are only checked in packaged builds.' })
    return
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => publish({ status: 'checking' }))
  autoUpdater.on('update-available', (info) =>
    publish({
      status: 'available',
      version: info.version,
      releaseNotes: normalizeNotes(info.releaseNotes)
    })
  )
  autoUpdater.on('update-not-available', () => publish({ status: 'up-to-date' }))
  autoUpdater.on('download-progress', (progress) =>
    publish({
      status: 'downloading',
      version: status.version,
      progress: Math.round(progress.percent)
    })
  )
  autoUpdater.on('update-downloaded', (info) =>
    publish({ status: 'ready', version: info.version, releaseNotes: normalizeNotes(info.releaseNotes) })
  )
  autoUpdater.on('error', (err) => {
    logger.warn(`Updater error: ${err.message}`)
    publish({ status: 'error', error: err.message })
  })

  if (getStore().settings.autoUpdate) {
    setTimeout(() => {
      checkForUpdates().catch(() => {})
    }, 15_000)
  }
}

export async function checkForUpdates(): Promise<AppUpdateInfo> {
  if (!app.isPackaged) {
    publish({ status: 'disabled', error: 'Updates are only checked in packaged builds.' })
    return status
  }
  try {
    publish({ status: 'checking' })
    await autoUpdater.checkForUpdates()
  } catch (err) {
    publish({ status: 'error', error: err instanceof Error ? err.message : String(err) })
  }
  return status
}

export async function downloadUpdate(): Promise<void> {
  if (!app.isPackaged) throw new Error('Updates are only available in packaged builds.')
  await autoUpdater.downloadUpdate()
}

export function installUpdate(): void {
  if (!app.isPackaged) throw new Error('Updates are only available in packaged builds.')
  autoUpdater.quitAndInstall(false, true)
}

export function updateStatus(): AppUpdateInfo {
  return status
}
