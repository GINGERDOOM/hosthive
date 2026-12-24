import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArrowLeft,
  CalendarClock,
  Copy,
  Cpu,
  ExternalLink,
  FolderOpen,
  Gauge,
  Globe,
  HardDrive,
  ListRestart,
  MemoryStick,
  MoreVertical,
  Network,
  Play,
  RefreshCw,
  RotateCw,
  Server as ServerIcon,
  Settings,
  Settings2,
  Square,
  Terminal,
  Trash2,
  Users
} from 'lucide-react'
import clsx from 'clsx'
import type { ServerInstance } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'
import { displayVersion, formatDuration, formatMB, pct, shortRelative, statusLabel } from '../lib/format'
import { GameArt } from '../components/GameArt'
import { AreaChart } from '../components/Charts'
import { ConsoleView } from '../components/ConsoleView'
import { Button, StatusLabel } from '../components/ui'
import { OverviewTab } from '../components/server/OverviewTab'
import { PlayersTab } from '../components/server/PlayersTab'
import { ConfigTab } from '../components/server/ConfigTab'
import { ModsTab } from '../components/server/ModsTab'
import { BackupsTab } from '../components/server/BackupsTab'
import { ScheduleTab } from '../components/server/ScheduleTab'
import { NetworkTab } from '../components/server/NetworkTab'
import { ServerSettingsTab } from '../components/server/ServerSettingsTab'
import { DeleteServerModal } from '../components/DeleteServerModal'

const TABS = [
  { id: 'overview', label: 'Overview', icon: Gauge },
  { id: 'console', label: 'Console', icon: Terminal },
  { id: 'players', label: 'Players', icon: Users },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'config', label: 'Config', icon: Settings2 },
  { id: 'mods', label: 'Mods', icon: HardDrive },
  { id: 'backups', label: 'Backups', icon: Archive },
  { id: 'schedule', label: 'Schedule', icon: CalendarClock },
  { id: 'network', label: 'Network', icon: Network },
  { id: 'settings', label: 'Settings', icon: Settings }
] as const

type TabId = (typeof TABS)[number]['id']

export function ServerDetail() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const servers = useAppStore((state) => state.servers)
  const modules = useAppStore((state) => state.modules)
  const logs = useAppStore((state) => state.logs)
  const loadLogs = useAppStore((state) => state.loadLogs)
  const startServer = useAppStore((state) => state.startServer)
  const stopServer = useAppStore((state) => state.stopServer)
  const restartServer = useAppStore((state) => state.restartServer)
  const installServer = useAppStore((state) => state.installServer)
  const pushToast = useAppStore((state) => state.pushToast)
  const [menuOpen, setMenuOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const server = servers.find((entry) => entry.id === id)
  const tab = (params.get('tab') as TabId) || 'overview'
  const filePath = params.get('path') ?? ''

  useEffect(() => {
    if (id) void loadLogs(id)
  }, [id, loadLogs])

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpen])

  if (!server) {
    return (
      <div className="page">
        <div className="card pad-lg" style={{ textAlign: 'center', padding: 60 }}>
          <ServerIcon size={28} style={{ margin: '0 auto 12px', color: 'var(--muted)' }} />
          <h2 style={{ fontSize: 18 }}>Server not found</h2>
          <p className="muted text-sm" style={{ marginTop: 6 }}>It may have been deleted from another window.</p>
          <Link to="/servers" className="btn btn-primary" style={{ marginTop: 18 }}>
            Back to servers
          </Link>
        </div>
      </div>
    )
  }

  const setTab = (next: TabId, extra?: Record<string, string>): void => {
    const query: Record<string, string> = { tab: next, ...(extra ?? {}) }
    setParams(query, { replace: true })
  }

  const openFiles = (path = ''): void => setTab('files', path ? { path } : undefined)

  const toggleServer = async (): Promise<void> => {
    setBusy(true)
    try {
      if (!server.installed) await installServer(server.id)
      else if (server.status === 'online' || server.status === 'starting') await stopServer(server.id)
      else await startServer(server.id)
    } catch {
      /* store toasts errors */
    } finally {
      setBusy(false)
    }
  }

  const restart = async (): Promise<void> => {
    setBusy(true)
    try {
      await restartServer(server.id)
      pushToast('info', 'Restarting', `${server.name} is restarting.`)
    } catch {
      /* handled */
    } finally {
      setBusy(false)
    }
  }

  const copyAddress = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(server.address)
      pushToast('success', 'Address copied', server.address)
    } catch {
      pushToast('info', 'Server address', server.address)
    }
  }

  const online = server.status === 'online' || server.status === 'starting'
  const module = modules.find((entry) => entry.id === server.gameId)

  return (
    <div className="page">
      <button className="btn btn-ghost btn-sm" onClick={() => navigate('/servers')} style={{ marginBottom: 12, paddingLeft: 2 }}>
        <ArrowLeft /> All servers
      </button>

      <div
        className="server-hero"
        style={{ ['--accent-glow' as string]: `color-mix(in srgb, ${server.accent.from} 18%, transparent)` }}
      >
        <div className="server-hero-art">
          <GameArt style={server.gameArt} />
        </div>
        <div className="server-hero-main">
          <div className="server-hero-title">
            <h1>{server.name}</h1>
            <StatusLabel status={server.status} />
            {server.status === 'online' && (
              <span className="badge badge-green">{server.players.filter((player) => player.online).length}/{server.maxPlayers} players</span>
            )}
          </div>
          <div className="server-hero-meta">
            <span>{server.gameName}</span>
            <span className="sep" />
            <span className="mono text-xs">{displayVersion(server.version)}</span>
            <span className="sep" />
            <span>{module?.protocol?.toUpperCase() ?? 'TCP'} port {server.port}</span>
            {server.status !== 'offline' && (
              <>
                <span className="sep" />
                <span>Up {formatDuration(server.uptimeSec)}</span>
              </>
            )}
          </div>
          <div className="server-hero-address">
            <Globe size={12} />
            <span>{server.address}</span>
            <button onClick={() => void copyAddress()} aria-label="Copy address">
              <Copy size={12} />
            </button>
          </div>
        </div>

        <div className="server-hero-actions">
          <Button
            variant={online ? 'default' : 'primary'}
            onClick={() => void toggleServer()}
            loading={busy || server.status === 'installing'}
            disabled={server.status === 'stopping'}
          >
            {server.status === 'installing' ? (
              <>Installing {Math.round(server.installProgress ?? 0)}%</>
            ) : !server.installed ? (
              <><RefreshCw /> Install files</>
            ) : online ? (
              <><Square /> Stop</>
            ) : (
              <><Play /> Start server</>
            )}
          </Button>
          {server.installed && (
            <Button variant="soft" onClick={() => void restart()} disabled={busy || server.status === 'offline'}>
              <RotateCw /> Restart
            </Button>
          )}
          <div ref={menuRef} style={{ position: 'relative' }}>
            <button className="icon-btn" style={{ height: 40, width: 40, borderColor: 'var(--border)', background: 'var(--surface-2)' }} onClick={() => setMenuOpen((value) => !value)} aria-label="More actions">
              <MoreVertical />
            </button>
            {menuOpen && (
              <div className="dropdown" style={{ top: 46, right: 0 }}>
                <button
                  onClick={() => {
                    setMenuOpen(false)
                    void copyAddress()
                  }}
                >
                  <Copy /> Copy address
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false)
                    void api.system.showItemInFolder(server.installPath)
                  }}
                >
                  <FolderOpen /> Open server folder
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false)
                    setTab('console')
                  }}
                >
                  <Terminal /> Open console
                </button>
                <div className="dropdown-sep" />
                <button
                  onClick={() => {
                    setMenuOpen(false)
                    void installServer(server.id).catch(() => {})
                  }}
                >
                  <RefreshCw /> {server.installed ? 'Update server files' : 'Install server files'}
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    setMenuOpen(false)
                    setDeleteOpen(true)
                  }}
                >
                  <Trash2 /> Delete server
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {server.status === 'installing' && (
        <div className="install-banner">
          <div className="spinner" />
          <div className="install-banner-text">
            <h4>{server.installMessage || 'Installing server files'}</h4>
            <p>
              {Math.round(server.installProgress ?? 0)}% complete — you can keep using HostHive while this runs.
            </p>
          </div>
          <div className="progress" style={{ width: 160 }}>
            <span style={{ width: `${server.installProgress ?? 0}%` }} />
          </div>
        </div>
      )}

      {!server.installed && server.status !== 'installing' && (
        <div className="install-banner" style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
          <ServerIcon size={20} style={{ color: 'var(--muted)' }} />
          <div className="install-banner-text">
            <h4>Server files aren't installed yet</h4>
            <p>{server.installMessage || 'Install them once, then start and stop as often as you like.'}</p>
          </div>
          <Button size="sm" variant="primary" onClick={() => void toggleServer()} loading={busy}>
            Install now
          </Button>
        </div>
      )}

      {server.installMessage?.startsWith('Install failed') && (
        <div className="callout danger" style={{ marginTop: 12 }}>
          <ServerIcon />
          <div>
            <strong>Last install did not finish.</strong> {server.installMessage}
            <div style={{ marginTop: 8 }}>
              <Button size="xs" variant="soft" onClick={() => void installServer(server.id).catch(() => {})}>
                Try again
              </Button>
            </div>
          </div>
        </div>
      )}

      {module?.install.type === 'manual' && server.installed && server.status === 'offline' && (
        <div className="callout warn" style={{ marginTop: 12 }}>
          <FolderOpen />
          <div>
            <strong>One manual step.</strong> This game's server files are not downloaded by HostHive. Copy them into
            the server folder, then press Start.
            <div style={{ marginTop: 8 }}>
              <Button size="xs" variant="soft" onClick={() => void api.system.showItemInFolder(server.installPath)}>
                Open server folder
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="tabs" style={{ marginTop: 16 }}>
        {TABS.map((entry) => {
          const Icon = entry.icon
          return (
            <button key={entry.id} className={clsx('tab', tab === entry.id && 'active')} onClick={() => setTab(entry.id)}>
              <Icon /> {entry.label}
              {entry.id === 'players' && server.players.length > 0 && <span className="tab-count">{server.players.length}</span>}
              {entry.id === 'backups' && server.backups.length > 0 && <span className="tab-count">{server.backups.length}</span>}
            </button>
          )
        })}
      </div>

      <div className="tab-panel">
        {tab === 'overview' && (
          <OverviewTab server={server} lines={logs[server.id] ?? []} onTab={(next) => setTab(next as TabId)} />
        )}
        {tab === 'console' && (
          <ConsoleView server={server} lines={logs[server.id] ?? []} height="calc(100vh - 450px)" />
        )}
        {tab === 'players' && <PlayersTab server={server} />}
        {tab === 'files' && (
          <FileTab server={server} initialPath={filePath} />
        )}
        {tab === 'config' && <ConfigTab server={server} onOpenFiles={openFiles} />}
        {tab === 'mods' && <ModsTab server={server} onOpenFiles={openFiles} />}
        {tab === 'backups' && <BackupsTab server={server} />}
        {tab === 'schedule' && <ScheduleTab server={server} />}
        {tab === 'network' && <NetworkTab server={server} />}
        {tab === 'settings' && <ServerSettingsTab server={server} onDeleted={() => navigate('/servers')} />}
      </div>

      <DeleteServerModal
        server={deleteOpen ? server : null}
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => navigate('/servers')}
      />
    </div>
  )
}

function FileTab({ server, initialPath }: { server: ServerInstance; initialPath: string }) {
  return <FileBrowserLazy server={server} initialPath={initialPath} />
}

import { FileBrowser } from '../components/FileBrowser'
function FileBrowserLazy(props: { server: ServerInstance; initialPath: string }) {
  return <FileBrowser server={props.server} initialPath={props.initialPath} height="calc(100vh - 420px)" />
}
