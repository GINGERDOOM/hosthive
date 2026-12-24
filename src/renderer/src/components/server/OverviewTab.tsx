import { useMemo, useState } from 'react'
import {
  Archive,
  ArrowUpRight,
  Clock,
  Copy,
  Cpu,
  FolderOpen,
  Gauge,
  MemoryStick,
  RefreshCw,
  Terminal,
  Users
} from 'lucide-react'
import type { LogLine, ServerInstance } from '@shared/types'
import { useAppStore } from '../../store/useAppStore'
import { api } from '../../lib/bridge'
import { formatDate, formatDuration, formatMB, pct, shortRelative } from '../../lib/format'
import { AreaChart } from '../Charts'
import { ConsoleView } from '../ConsoleView'
import { Button, StatusLabel } from '../ui'

type Tab = string

export function OverviewTab({
  server,
  lines,
  onTab
}: {
  server: ServerInstance
  lines: LogLine[]
  onTab: (tab: Tab) => void
}) {
  const modules = useAppStore((state) => state.modules)
  const activity = useAppStore((state) => state.activity)
  const pushToast = useAppStore((state) => state.pushToast)
  const [metric, setMetric] = useState<'cpu' | 'ram'>('cpu')
  const [backingUp, setBackingUp] = useState(false)
  const module = modules.find((entry) => entry.id === server.gameId)

  const chartData = useMemo(
    () =>
      (server.history ?? []).map((point) => ({
        t: point.t,
        value: metric === 'cpu' ? point.cpu : point.ram
      })),
    [server.history, metric]
  )

  const recent = activity.filter((item) => item.serverId === server.id).slice(0, 4)

  const backup = async (): Promise<void> => {
    setBackingUp(true)
    try {
      await api.backups.create(server.id, { name: 'Manual backup' })
      pushToast('success', 'Backup created', `${server.name} was snapshotted.`)
    } catch (err) {
      pushToast('error', 'Backup failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBackingUp(false)
    }
  }

  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(server.address)
    pushToast('success', 'Address copied', server.address)
  }

  return (
    <>
      {!server.installed && server.status !== 'installing' && (
        <div className="callout warn" style={{ marginBottom: 14 }}>
          <Gauge />
          <div>
            <strong>Install the server files to unlock the console.</strong> The Install button in the header downloads
            everything and writes a ready-to-run config.
          </div>
        </div>
      )}

      <div className="metric-mini-grid">
        <div className="metric-mini">
          <div className="metric-mini-label">
            <Cpu /> CPU
          </div>
          <div className="metric-mini-value">{server.status === 'offline' ? '—' : `${server.cpu}%`}</div>
          <div className="metric-mini-sub">{server.status === 'offline' ? 'Server offline' : 'Process CPU usage'}</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label">
            <MemoryStick /> Memory
          </div>
          <div className="metric-mini-value">{server.status === 'offline' ? '—' : formatMB(server.ramMB)}</div>
          <div className="metric-mini-sub">
            {server.status === 'offline' ? `${formatMB(server.memoryMB)} allocated` : `${pct(server.ramMB, server.memoryMB)}% of ${formatMB(server.memoryMB)}`}
          </div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label">
            <Users /> Players
          </div>
          <div className="metric-mini-value">
            {server.players.filter((player) => player.online).length}
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>/{server.maxPlayers}</span>
          </div>
          <div className="metric-mini-sub">{server.status === 'online' ? 'Connected right now' : 'Waiting for players'}</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label">
            <Clock /> Uptime
          </div>
          <div className="metric-mini-value" style={{ fontSize: 17 }}>
            {server.status === 'offline' ? '—' : formatDuration(server.uptimeSec)}
          </div>
          <div className="metric-mini-sub">{server.autoRestart ? 'Auto-restart enabled' : 'Auto-restart off'}</div>
        </div>
      </div>

      <div className="tab-panel-grid">
        <div className="col" style={{ gap: 14 }}>
          <section className="card">
            <div className="card-head">
              <div>
                <h3>Performance</h3>
                <p>Live process metrics, sampled every few seconds</p>
              </div>
              <div className="segmented">
                <button className={metric === 'cpu' ? 'active' : ''} onClick={() => setMetric('cpu')}>
                  CPU
                </button>
                <button className={metric === 'ram' ? 'active' : ''} onClick={() => setMetric('ram')}>
                  RAM
                </button>
              </div>
            </div>
            <div className="card-body">
              <div className="row-between" style={{ marginBottom: 8 }}>
                <div className="chart-legend">
                  <span>
                    <i className="legend-dot" style={{ background: metric === 'cpu' ? 'var(--amber)' : 'var(--purple)' }} />
                    {metric === 'cpu' ? 'CPU usage' : 'Memory usage'}
                  </span>
                </div>
                <span className="text-xs dim">
                  {server.status === 'offline' ? 'Offline' : `Updated ${shortRelative(Date.now() - 2000)}`}
                </span>
              </div>
              <AreaChart
                data={chartData}
                height={236}
                color={metric === 'cpu' ? 'var(--amber)' : 'var(--purple)'}
                emptyText={server.status === 'offline' ? 'Start the server to begin collecting metrics.' : 'Collecting the first samples…'}
              />
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h3>Live console</h3>
                <p>{lines.length} lines this session</p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => onTab('console')}>
                Open console <ArrowUpRight size={13} />
              </button>
            </div>
            <div className="card-body" style={{ paddingTop: 12 }}>
              <ConsoleView server={server} lines={lines.slice(-160)} height={258} compact />
            </div>
          </section>
        </div>

        <div className="col" style={{ gap: 14 }}>
          <section className="card">
            <div className="card-head">
              <div>
                <h3>Server details</h3>
                <p>{module?.developer ?? 'HostHive module'}</p>
              </div>
              <StatusLabel status={server.status} dot={false} />
            </div>
            <div className="card-body">
              <dl className="info-list">
                <div className="info-row"><dt>Game</dt><dd>{server.gameName}</dd></div>
                <div className="info-row"><dt>Version</dt><dd className="mono">{server.version}</dd></div>
                <div className="info-row"><dt>Protocol</dt><dd>{module?.protocol?.toUpperCase() ?? 'TCP'}</dd></div>
                <div className="info-row"><dt>Port</dt><dd className="mono">{server.port}</dd></div>
                <div className="info-row"><dt>Installed</dt><dd>{formatDate(server.createdAt)}</dd></div>
                <div className="info-row"><dt>Disk usage</dt><dd>{formatMB(server.diskMB)}</dd></div>
                <div className="info-row"><dt>Folder</dt><dd className="mono text-xs" title={server.installPath}>{server.installPath.split(/[\\/]/).pop()}</dd></div>
              </dl>

              <div className="row" style={{ marginTop: 14, gap: 6 }}>
                <Button size="sm" style={{ flex: 1 }} onClick={() => void copy()}>
                  <Copy /> Address
                </Button>
                <Button size="sm" style={{ flex: 1 }} onClick={() => void api.system.showItemInFolder(server.installPath)}>
                  <FolderOpen /> Folder
                </Button>
              </div>
              <div className="row" style={{ marginTop: 6, gap: 6 }}>
                <Button size="sm" variant="soft" style={{ flex: 1 }} onClick={() => void backup()} loading={backingUp}>
                  <Archive /> Backup now
                </Button>
                <Button size="sm" variant="ghost" style={{ flex: 1 }} onClick={() => onTab('console')}>
                  <Terminal /> Console
                </Button>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h3>Recent activity</h3>
                <p>Just this server</p>
              </div>
            </div>
            <div className="card-body" style={{ paddingTop: 6, paddingBottom: 8 }}>
              {recent.length === 0 && <div className="text-xs dim">Nothing has happened yet.</div>}
              {recent.map((item) => (
                <div className="activity-item" key={item.id}>
                  <div className="activity-icon" data-kind={item.kind}>
                    <RefreshCw size={12} />
                  </div>
                  <div className="activity-body">
                    <div className="activity-title">{item.title}</div>
                    {item.detail && <div className="activity-detail">{item.detail}</div>}
                    <div className="activity-time">{shortRelative(item.t)}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
