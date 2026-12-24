import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Cpu,
  Gamepad2,
  MemoryStick,
  Plus,
  Server,
  Users,
  Wifi
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { ServerCard } from '../components/ServerCard'
import { Sparkline } from '../components/Charts'
import { Button, EmptyState, StatusDot } from '../components/ui'
import { pct, shortRelative } from '../lib/format'

const ACTIVITY_ICONS = {
  start: '▶',
  stop: '■',
  backup: '▲',
  player: '●',
  error: '!',
  install: '↓',
  schedule: '◷'
}

function averageSeries(series: number[][]): number[] {
  const usable = series.filter((item) => item.length > 1)
  if (!usable.length) return []
  const length = Math.min(...usable.map((item) => item.length))
  return Array.from({ length }, (_, index) => {
    const sum = usable.reduce((total, item) => total + item[item.length - length + index], 0)
    return Math.round(sum / usable.length)
  })
}

export function Dashboard() {
  const servers = useAppStore((state) => state.servers)
  const activity = useAppStore((state) => state.activity)
  const lanPeers = useAppStore((state) => state.lanPeers)
  const settings = useAppStore((state) => state.settings)
  const setCreateOpen = useAppStore((state) => state.setCreateOpen)
  const setNotificationsOpen = useAppStore((state) => state.setNotificationsOpen)
  const [statusFilter, setStatusFilter] = useState('all')

  const active = servers.filter((server) => server.status === 'online' || server.status === 'starting')
  const online = servers.filter((server) => server.status === 'online').length
  const starting = servers.filter((server) => server.status === 'starting').length
  const offline = servers.filter((server) => server.status === 'offline' || server.status === 'crashed').length
  const totalPlayers = active.reduce(
    (sum, server) => sum + server.players.filter((player) => player.online).length,
    0
  )
  const avgCpu = active.length ? Math.round(active.reduce((sum, server) => sum + server.cpu, 0) / active.length) : 0
  const avgRam = active.length
    ? Math.round(active.reduce((sum, server) => sum + pct(server.ramMB, server.memoryMB), 0) / active.length)
    : 0

  const cpuSeries = useMemo(
    () => averageSeries(active.map((server) => (server.history ?? []).map((point) => point.cpu))),
    [active]
  )
  const ramSeries = useMemo(
    () => averageSeries(active.map((server) => (server.history ?? []).map((point) => point.ram))),
    [active]
  )

  const filtered = servers.filter((server) => {
    if (statusFilter === 'all') return true
    if (statusFilter === 'online') return server.status === 'online'
    if (statusFilter === 'starting') return server.status === 'starting'
    if (statusFilter === 'offline') return server.status === 'offline' || server.status === 'crashed'
    return true
  })

  const primary = servers.find((server) => server.status === 'online')
  const recent = activity.slice(0, 5)

  return (
    <div className="page">
      <div className="stat-grid">
        <article className="stat-card">
          <div className="stat-top">
            <div className="stat-icon">
              <Server />
            </div>
            <div className="stat-label">Total Servers</div>
          </div>
          <div className="stat-value">{servers.length}</div>
          <div className="stat-sub">
            <span className="green">{online} online</span>
            {starting > 0 && (
              <>
                <span className="dot-sep" />
                <span className="amber">{starting} starting</span>
              </>
            )}
            <span className="dot-sep" />
            <span>{offline} offline</span>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div className="stat-icon">
              <Users />
            </div>
            <div className="stat-label">Total Players</div>
          </div>
          <div className="stat-value">{totalPlayers}</div>
          <div className="stat-sub">Online across all your servers</div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div className="stat-icon">
              <Cpu />
            </div>
            <div className="stat-label">Avg CPU Usage</div>
          </div>
          <div className="stat-value">
            {avgCpu}
            <span className="unit">%</span>
          </div>
          <div className="stat-sub">Across {active.length} running server{active.length === 1 ? '' : 's'}</div>
          <div className="stat-spark">
            <Sparkline data={cpuSeries} height={42} color="var(--amber)" fallbackSeed={5} />
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div className="stat-icon">
              <MemoryStick />
            </div>
            <div className="stat-label">Avg RAM Usage</div>
          </div>
          <div className="stat-value">
            {avgRam}
            <span className="unit">%</span>
          </div>
          <div className="stat-sub">Of allocated memory</div>
          <div className="stat-spark">
            <Sparkline data={ramSeries} height={42} color="var(--purple)" fallbackSeed={9} />
          </div>
        </article>
      </div>

      <div className="section-head">
        <div>
          <h2>
            All Servers <span className="count">{servers.length}</span>
          </h2>
          <p>Your worlds, consoles and backups live here.</p>
        </div>
        <div className="row">
          <select className="toolbar-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">All Status</option>
            <option value="online">Online</option>
            <option value="starting">Starting</option>
            <option value="offline">Offline</option>
          </select>
        </div>
      </div>

      {servers.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Gamepad2 size={32} />}
            title="Your hive is empty"
            description="Create your first server and invite your friends. HostHive downloads the files, writes the config and starts it for you."
            actions={
              <>
                <Button variant="primary" onClick={() => setCreateOpen(true)}>
                  <Plus /> Create a server
                </Button>
                <Button onClick={() => (window.location.hash = '#/library')}>Browse games</Button>
              </>
            }
          />
        </div>
      ) : (
        <div className="grid grid-servers">
          {filtered.map((server) => (
            <ServerCard key={server.id} server={server} />
          ))}
        </div>
      )}

      {filtered.length === 0 && servers.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <EmptyState
            icon={<Server size={28} />}
            title="Nothing in this view"
            description="No servers match that status filter. Try “All Status” to see the whole hive."
          />
        </div>
      )}

      <div className="grid grid-2" style={{ marginTop: 24 }}>
        <section className="card">
          <div className="card-head">
            <div>
              <h3>Recent activity</h3>
              <p>What happened while you were away</p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setNotificationsOpen(true)}>
              View all <ArrowUpRight size={13} />
            </button>
          </div>
          <div className="card-body" style={{ paddingTop: 4, paddingBottom: 6 }}>
            {recent.length === 0 && <div className="dim text-sm">No activity yet. Start a server to get things moving.</div>}
            {recent.map((item) => (
              <div className="activity-item" key={item.id}>
                <div className="activity-icon" data-kind={item.kind}>
                  <span style={{ fontSize: 10, fontWeight: 700 }}>{ACTIVITY_ICONS[item.kind] ?? '•'}</span>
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

        <section className="card">
          <div className="card-head">
            <div>
              <h3>Your network</h3>
              <p>Friends on your LAN can join with one click</p>
            </div>
            <Link to="/network" className="btn btn-ghost btn-sm">
              Network <ArrowUpRight size={13} />
            </Link>
          </div>
          <div className="card-body">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div className="row" style={{ gap: 9 }}>
                <span className="stat-icon" style={{ width: 30, height: 30 }}>
                  <Wifi size={14} />
                </span>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 550 }}>{lanPeers.length ? `${lanPeers.length} HostHive device${lanPeers.length === 1 ? '' : 's'} found` : 'LAN discovery is on'}</div>
                  <div className="text-xs dim">
                    {primary ? `Share ${primary.address} with friends` : 'Start a server to share it on your network'}
                  </div>
                </div>
              </div>
              <StatusDot status={lanPeers.length ? 'online' : 'offline'} />
            </div>

            {lanPeers.slice(0, 3).map((peer) => (
              <div className="lan-peer" key={`${peer.host}-${peer.port}`}>
                <span className="signal" />
                <div className="lan-peer-info">
                  <div className="lan-peer-name">{peer.name}</div>
                  <div className="lan-peer-sub">
                    {peer.gameName} · {peer.host}:{peer.port}
                  </div>
                </div>
                <span className="badge">{peer.players}/{peer.maxPlayers}</span>
              </div>
            ))}
            {lanPeers.length === 0 && (
              <div className="callout">
                <Wifi />
                <div>
                  Open a second HostHive on another computer on your network and its servers will appear here, automatically.
                </div>
              </div>
            )}

          </div>
        </section>
      </div>

      <div className="row" style={{ marginTop: 22, justifyContent: 'center' }}>
        <span className="text-xs dim">
          {settings.user.name} · {settings.user.role} · HostHive keeps your worlds local and private.
        </span>
      </div>
    </div>
  )
}
