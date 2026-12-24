import { app, BrowserWindow, Menu, nativeTheme, shell, Tray, session } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { AppUpdateInfo, HostHiveEvent } from '@shared/types'
import { ensurePaths, paths } from './paths'
import { loadStore, saveNow } from './store'
import { loadModules } from './modules'
import { manager } from './server-manager'
import { registerIpc } from './ipc'
import { lan } from './lan'
import { syncSchedules, stopScheduler } from './scheduler'
import { initUpdater } from './updater'
import { logger } from './logger'

/**
 * HostHive entry point: window lifecycle, security policy, tray behaviour and
 * wiring between the runtime and the renderer.
 */

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false
let shutdownStarted = false

app.setAppUserModelId('com.hosthive.app')

const singleInstance = app.requestSingleInstanceLock()
if (!singleInstance) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })
}

function windowIcon(): string {
  const dev = join(app.getAppPath(), 'build', 'icon.png')
  if (existsSync(dev)) return dev
  return join(process.resourcesPath, 'icon.png')
}

function send(event: HostHiveEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('hosthive:event', event)
  }
}

function createWindow(): BrowserWindow {
  const settings = loadStore().settings

  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    backgroundColor: '#08090d',
    title: 'HostHive',
    icon: windowIcon(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: true
    }
  })
  mainWindow = win
  win.setMenuBarVisibility(false)

  if (!app.isPackaged) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws://localhost:* http://localhost:*"
          ]
        }
      })
    })
  } else {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'"
          ]
        }
      })
    })
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    const current = win.webContents.getURL()
    if (current && url !== current) {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    }
  })

  win.once('ready-to-show', () => {
    if (!process.argv.includes('--hidden') && !settings.startMinimized) win.show()
  })

  win.on('close', (event) => {
    if (isQuitting) return
    const closeToTray = loadStore().settings.closeToTray
    if (closeToTray && manager.hasRunning()) {
      event.preventDefault()
      win.hide()
      return
    }
    isQuitting = true
  })

  win.on('closed', () => {
    mainWindow = null
  })

  win.webContents.on('render-process-gone', (_event, details) => {
    logger.error('Renderer process gone', details)
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}

function createTray(): void {
  const icon = windowIcon()
  if (!existsSync(icon)) return
  try {
    tray = new Tray(icon)
    tray.setToolTip('HostHive')
    const rebuild = (): void => {
      if (!tray) return
      const running = manager.list().filter((server) => server.status === 'online').length
      tray.setToolTip(running ? `HostHive — ${running} server${running === 1 ? '' : 's'} online` : 'HostHive')
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: 'Open HostHive', click: () => showWindow() },
          { type: 'separator' },
          { label: running ? `${running} online` : 'No servers online', enabled: false },
          { type: 'separator' },
          {
            label: 'Quit HostHive',
            click: () => {
              isQuitting = true
              app.quit()
            }
          }
        ])
      )
    }
    rebuild()
    tray.on('click', () => showWindow())
    setInterval(rebuild, 10_000).unref?.()
  } catch (err) {
    logger.warn('Could not create tray icon', err)
  }
}

function showWindow(): void {
  if (!mainWindow) {
    registerIpc(createWindow())
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function buildMenu(): void {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null)
    return
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'HostHive',
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { role: 'services' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' }
        ]
      },
      { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
      { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
      { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'front' }] }
    ])
  )
}

app.whenReady().then(() => {
  ensurePaths()
  mkdirSync(paths.servers, { recursive: true })
  const store = loadStore()
  if (!store.settings.defaultInstallDir) store.settings.defaultInstallDir = paths.servers

  nativeTheme.themeSource = store.settings.theme
  buildMenu()
  loadModules()

  manager.setEmitter(send)
  const win = createWindow()
  registerIpc(win)

  manager.startMetricsLoop()
  syncSchedules()
  initUpdater((info: AppUpdateInfo) => send({ type: 'update:status', status: info }))

  lan.setListener((peers) => send({ type: 'lan:peers', peers }))
  if (store.settings.lanDiscovery) lan.start()

  createTray()

  setTimeout(() => {
    void manager.autoStartAll()
  }, 2500)

  if (!app.isPackaged && process.env.HOSTHIVE_DEVTOOLS === '1') {
    win.webContents.openDevTools({ mode: 'detach' })
  }

  logger.info('HostHive ready', { version: app.getVersion(), platform: process.platform })

  app.on('activate', () => {
    if (!mainWindow) registerIpc(createWindow())
    else showWindow()
  })
})

app.on('before-quit', (event) => {
  if (shutdownStarted) return
  event.preventDefault()
  shutdownStarted = true
  isQuitting = true
  logger.info('Shutting down HostHive…')
  stopScheduler()
  lan.stop()
  const timeout = new Promise((resolve) => setTimeout(resolve, 15_000))
  Promise.race([manager.shutdownAll(), timeout])
    .catch((err) => logger.warn('Shutdown error', err))
    .finally(() => {
      saveNow()
      app.quit()
    })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    isQuitting = true
    app.quit()
  }
})

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception in main process', err)
})

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection in main process', reason)
})
