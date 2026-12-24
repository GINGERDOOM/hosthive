import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Archive,
  CalendarClock,
  ChevronUp,
  FolderOpen,
  Gamepad2,
  LayoutDashboard,
  Network,
  Plus,
  Server,
  Settings,
  Terminal,
  Users
} from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../store/useAppStore'
import { GameArt } from './GameArt'
import { LogoMark, Wordmark } from './Logo'
import { StatusDot } from './ui'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/servers', label: 'Servers', icon: Server, end: false },
  { to: '/players', label: 'Players', icon: Users, end: false },
  { to: '/console', label: 'Console', icon: Terminal, end: false },
  { to: '/files', label: 'Files', icon: FolderOpen, end: false },
  { to: '/schedules', label: 'Schedules', icon: CalendarClock, end: false },
  { to: '/backups', label: 'Backups', icon: Archive, end: false },
  { to: '/network', label: 'Network', icon: Network, end: false },
  { to: '/library', label: 'Game Library', icon: Gamepad2, end: false, badge: 'modules' },
  { to: '/settings', label: 'Settings', icon: Settings, end: false }
]

export function Sidebar() {
  const servers = useAppStore((state) => state.servers)
  const modules = useAppStore((state) => state.modules)
  const settings = useAppStore((state) => state.settings)
  const setCreateOpen = useAppStore((state) => state.setCreateOpen)
  const location = useLocation()
  const navigate = useNavigate()

  const sorted = [...servers].sort((a, b) => a.name.localeCompare(b.name))
  const activeServerId = location.pathname.startsWith('/servers/')
    ? location.pathname.split('/')[2]
    : null

  return (
    <aside className="sidebar">
      <Link to="/" className="brand" aria-label="HostHive home">
        <LogoMark size={30} className="brand-mark" />
        <Wordmark />
      </Link>

      <nav className="nav">
        {NAV.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => clsx('nav-item', isActive && 'active')}
            >
              <Icon />
              <span>{item.label}</span>
              {item.badge === 'modules' && modules.length > 0 && (
                <span className="nav-badge">{modules.length}</span>
              )}
            </NavLink>
          )
        })}
      </nav>

      <div className="sidebar-section">
        <span className="sidebar-label">Servers</span>
        <button
          className="icon-btn"
          onClick={() => setCreateOpen(true)}
          aria-label="Create server"
          title="Create server"
        >
          <Plus />
        </button>
      </div>

      <div className="server-list">
        {sorted.map((server) => {
          const online = server.players.filter((player) => player.online).length
          return (
            <Link
              key={server.id}
              to={`/servers/${server.id}`}
              className={clsx('server-mini', activeServerId === server.id && 'active')}
              title={`${server.name} · ${server.gameName}`}
            >
              <div className="server-mini-art">
                <GameArt style={server.gameArt} />
              </div>
              <div className="server-mini-text">
                <div className="server-mini-name">
                  <span>{server.name}</span>
                  <StatusDot status={server.status} />
                </div>
                <div className="server-mini-meta">
                  {server.status === 'offline'
                    ? `${server.maxPlayers} slots · Offline`
                    : `${online}/${server.maxPlayers} Players`}
                </div>
              </div>
            </Link>
          )
        })}

        {sorted.length === 0 && (
          <button className="server-mini" onClick={() => setCreateOpen(true)} style={{ color: 'var(--muted-2)' }}>
            <div className="server-mini-art" style={{ display: 'grid', placeItems: 'center', background: 'var(--surface-3)' }}>
              <Plus size={13} />
            </div>
            <div className="server-mini-text">
              <div className="server-mini-name">Create a server</div>
              <div className="server-mini-meta">Takes about 2 minutes</div>
            </div>
          </button>
        )}
      </div>

      <div className="sidebar-bottom">
        <button className="user-card" onClick={() => navigate('/settings')}>
          <span className="avatar">{settings.user.name.slice(0, 2).toUpperCase()}</span>
          <span className="user-text">
            <span className="user-name">{settings.user.name}</span>
            <span className="user-role">{settings.user.role}</span>
          </span>
          <ChevronUp size={14} />
        </button>
      </div>

    </aside>
  )
}
