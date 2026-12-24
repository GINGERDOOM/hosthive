import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Copy,
  ExternalLink,
  FolderOpen,
  MoreVertical,
  Play,
  RefreshCw,
  RotateCw,
  Square,
  Terminal,
  Trash2
} from 'lucide-react'
import clsx from 'clsx'
import type { ServerInstance } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'
import { displayVersion, formatMB, pct } from '../lib/format'
import { GameArt } from './GameArt'
import { Sparkline } from './Charts'
import { Button, StatusDot, StatusLabel } from './ui'

export function ServerCard({ server, onDelete }: { server: ServerInstance; onDelete?: (server: ServerInstance) => void }) {
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const startServer = useAppStore((state) => state.startServer)
  const stopServer = useAppStore((state) => state.stopServer)
  const restartServer = useAppStore((state) => state.restartServer)
  const installServer = useAppStore((state) => state.installServer)
  const pushToast = useAppStore((state) => state.pushToast)

  const offline = server.status === 'offline' || server.status === 'crashed'
  const cpuHistory = offline ? [0, 0, 0] : (server.history ?? []).map((point) => point.cpu)
  const ramHistory = offline ? [0, 0, 0] : (server.history ?? []).map((point) => point.ram)
  const ramPercent = pct(server.ramMB, server.memoryMB)
  const running = server.status === 'online' || server.status === 'starting' || server.status === 'stopping'
  const busy = server.status === 'starting' || server.status === 'stopping' || server.status === 'installing'

  useEffect(() => {
    if (!menu) return
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menu])

  const connect = async (event: ReactMouseEvent): Promise<void> => {
    event.stopPropagation()
    try {
      await navigator.clipboard.writeText(server.address)
      pushToast('success', 'Address copied', `${server.address} is on your clipboard.`)
    } catch {
      pushToast('info', 'Server address', server.address)
    }
  }

  const open = (event: ReactMouseEvent, path: string): void => {
    event.stopPropagation()
    navigate(path)
  }

  const run = async (event: ReactMouseEvent, action: 'start' | 'stop' | 'restart' | 'install'): Promise<void> => {
    event.stopPropagation()
    setMenu(false)
    try {
      if (action === 'start') await startServer(server.id)
      if (action === 'stop') await stopServer(server.id)
      if (action === 'restart') await restartServer(server.id)
      if (action === 'install') await installServer(server.id)
    } catch {
      /* store surfaces the error */
    }
  }

  return (
    <div
      className={clsx('server-card', server.status === 'offline' && 'is-offline')}
      role="button"
      tabIndex={0}
      onClick={() => navigate(`/servers/${server.id}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') navigate(`/servers/${server.id}`)
      }}
    >
      <div className="server-card-top">
        <div className="server-art">
          <GameArt style={server.gameArt} />
        </div>
        <div className="server-info">
          <div className="server-name-row">
            <h3>{server.name}</h3>
            <StatusDot status={server.status} />
          </div>
          <div className="server-version">{displayVersion(server.version)}</div>
          <div className="server-players">
            <UsersIcon />
            {server.players.filter((player) => player.online).length} / {server.maxPlayers} Players
          </div>
        </div>
        <div ref={menuRef} style={{ position: 'absolute', top: 10, right: 9 }}>
          <button
            className="server-card-menu"
            style={{ position: 'static' }}
            onClick={(event) => {
              event.stopPropagation()
              setMenu((value) => !value)
            }}
            aria-label="Server actions"
          >
            <MoreVertical />
          </button>
          {menu && (
            <div className="dropdown" style={{ top: 30, right: 0 }} onClick={(event) => event.stopPropagation()}>
              {running ? (
                <button onClick={(event) => void run(event, 'stop')}>
                  <Square /> Stop server
                </button>
              ) : (
                <button onClick={(event) => void run(event, 'start')} disabled={!server.installed}>
                  <Play /> Start server
                </button>
              )}
              <button onClick={(event) => void run(event, 'restart')} disabled={!server.installed}>
                <RotateCw /> Restart
              </button>
              <button onClick={(event) => void run(event, 'install')}>
                <RefreshCw /> {server.installed ? 'Update files' : 'Install files'}
              </button>
              <div className="dropdown-sep" />
              <button onClick={(event) => open(event, `/servers/${server.id}?tab=console`)}>
                <Terminal /> Open console
              </button>
              <button
                onClick={(event) => {
                  event.stopPropagation()
                  void api.system.showItemInFolder(server.installPath)
                }}
              >
                <FolderOpen /> Show folder
              </button>
              <button
                onClick={(event) => {
                  event.stopPropagation()
                  setMenu(false)
                  void navigator.clipboard.writeText(server.address)
                  pushToast('success', 'Address copied', server.address)
                }}
              >
                <Copy /> Copy address
              </button>
              {onDelete && (
                <>
                  <div className="dropdown-sep" />
                  <button
                    className="danger"
                    onClick={(event) => {
                      event.stopPropagation()
                      setMenu(false)
                      onDelete(server)
                    }}
                  >
                    <Trash2 /> Delete server
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {server.status === 'installing' ? (
        <div style={{ padding: '2px 0' }}>
          <div className="row-between" style={{ marginBottom: 5 }}>
            <span className="text-xs muted">Installing server files</span>
            <span className="text-xs amber">{Math.round(server.installProgress ?? 0)}%</span>
          </div>
          <div className="progress">
            <span style={{ width: `${server.installProgress ?? 0}%` }} />
          </div>
        </div>
      ) : (
        <div className="server-metrics">
          <div className="metric-block">
            <div className="metric-head">
              <span>CPU</span>
              <strong>{server.status === 'offline' ? '—' : `${server.cpu}%`}</strong>
            </div>
            <Sparkline
              data={cpuHistory}
              className="metric-spark"
              height={24}
              color={offline ? 'var(--muted-2)' : 'var(--amber)'}
              fallbackSeed={server.port}
              filled={!offline}
            />
          </div>
          <div className="metric-block">
            <div className="metric-head">
              <span>RAM</span>
              <strong>{server.status === 'offline' ? '—' : `${ramPercent}%`}</strong>
            </div>
            <Sparkline
              data={ramHistory}
              className="metric-spark"
              height={24}
              color={offline ? 'var(--muted-2)' : 'var(--purple)'}
              fallbackSeed={server.port + 3}
              filled={!offline}
            />
          </div>
        </div>
      )}

      <div className="server-actions">
        <Button size="sm" variant="primary" onClick={connect} disabled={server.status === 'offline'}>
          <ExternalLink /> Connect
        </Button>
        <Button size="sm" onClick={(event) => open(event, `/servers/${server.id}?tab=console`)}>
          Console
        </Button>
        <Button size="sm" onClick={(event) => open(event, `/servers/${server.id}`)}>
          Manage
        </Button>
      </div>

      {busy && (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', borderRadius: 'inherit' }}>
          <span className="sr-only">
            <StatusLabel status={server.status} />
            {server.installMessage}
          </span>
        </div>
      )}
    </div>
  )
}

function UsersIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  )
}
