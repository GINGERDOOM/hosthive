import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Bell, Plus, Search, Settings } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { statusLabel } from '../lib/format'
import { IconButton } from './IconButton'

const TITLES: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'Dashboard', subtitle: 'Overview of all your game servers' },
  '/servers': { title: 'Servers', subtitle: 'Every world in your hive, one place' },
  '/players': { title: 'Players', subtitle: 'Everyone connected across your servers' },
  '/console': { title: 'Console', subtitle: 'Live output and commands' },
  '/files': { title: 'Files', subtitle: 'Browse, edit and upload server files' },
  '/schedules': { title: 'Schedules', subtitle: 'Automate restarts, backups and commands' },
  '/backups': { title: 'Backups', subtitle: 'Snapshots of your worlds, safe and restorable' },
  '/network': { title: 'Network', subtitle: 'Ports, LAN discovery and sharing' },
  '/library': { title: 'Game Library', subtitle: 'Modules for every game you can host' },
  '/settings': { title: 'Settings', subtitle: 'Make HostHive yours' }
}

export function TopBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const servers = useAppStore((state) => state.servers)
  const activity = useAppStore((state) => state.activity)
  const setPaletteOpen = useAppStore((state) => state.setPaletteOpen)
  const setNotificationsOpen = useAppStore((state) => state.setNotificationsOpen)
  const setCreateOpen = useAppStore((state) => state.setCreateOpen)

  const parts = location.pathname.split('/').filter(Boolean)
  const serverId = parts[0] === 'servers' && parts[1] ? parts[1] : null
  const server = serverId ? servers.find((entry) => entry.id === serverId) : null

  const meta = server
    ? { title: server.name, subtitle: `${server.gameName} · ${statusLabel(server.status)}` }
    : TITLES[location.pathname] ?? { title: 'HostHive', subtitle: 'HOST. PLAY. SCALE.' }

  const unread = activity.some((item) => Date.now() - item.t < 1000 * 60 * 60 * 24)

  return (
    <header className="topbar">
      <div className="topbar-title">
        <h1>{meta.title}</h1>
        <p>{meta.subtitle}</p>
      </div>

      <div className="topbar-actions">
        <button className="topbar-search" onClick={() => setPaletteOpen(true)} aria-label="Search">
          <Search />
          <span>Search servers, pages…</span>
          <kbd>⌘K</kbd>
        </button>

        <div className="bell-wrap">
          <IconButton
            label="Notifications"
            onClick={() => setNotificationsOpen(true)}
            icon={<Bell />}
          />
          {unread && <i className="bell-dot" />}
        </div>

        <IconButton label="Settings" onClick={() => navigate('/settings')} icon={<Settings />} />

        <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
          <Plus />
          Add Server
        </button>
      </div>
    </header>
  )
}
