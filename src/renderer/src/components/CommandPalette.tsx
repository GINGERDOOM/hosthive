import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  Archive,
  CalendarClock,
  FolderOpen,
  Gamepad2,
  LayoutDashboard,
  Moon,
  Network,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  Sparkles,
  Sun,
  Terminal,
  Users
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'

interface PaletteItem {
  id: string
  label: string
  hint?: string
  group: string
  icon: typeof Server
  run: () => void
}

export function CommandPalette() {
  const open = useAppStore((state) => state.paletteOpen)
  const setOpen = useAppStore((state) => state.setPaletteOpen)
  const setCreateOpen = useAppStore((state) => state.setCreateOpen)
  const servers = useAppStore((state) => state.servers)
  const settings = useAppStore((state) => state.settings)
  const saveSettings = useAppStore((state) => state.saveSettings)
  const refreshModules = useAppStore((state) => state.refreshModules)
  const pushToast = useAppStore((state) => state.pushToast)
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
      setTimeout(() => inputRef.current?.focus(), 40)
    }
  }, [open])

  const items = useMemo<PaletteItem[]>(() => {
    const go = (path: string) => () => {
      navigate(path)
      setOpen(false)
    }
    const pages: PaletteItem[] = [
      { id: 'p-dash', label: 'Dashboard', group: 'Go to', icon: LayoutDashboard, run: go('/') },
      { id: 'p-servers', label: 'Servers', group: 'Go to', icon: Server, run: go('/servers') },
      { id: 'p-players', label: 'Players', group: 'Go to', icon: Users, run: go('/players') },
      { id: 'p-console', label: 'Console', group: 'Go to', icon: Terminal, run: go('/console') },
      { id: 'p-files', label: 'Files', group: 'Go to', icon: FolderOpen, run: go('/files') },
      { id: 'p-schedules', label: 'Schedules', group: 'Go to', icon: CalendarClock, run: go('/schedules') },
      { id: 'p-backups', label: 'Backups', group: 'Go to', icon: Archive, run: go('/backups') },
      { id: 'p-network', label: 'Network', group: 'Go to', icon: Network, run: go('/network') },
      { id: 'p-library', label: 'Game Library', group: 'Go to', icon: Gamepad2, run: go('/library') },
      { id: 'p-settings', label: 'Settings', group: 'Go to', icon: Settings, run: go('/settings') }
    ]

    const serverItems: PaletteItem[] = servers.map((server) => ({
      id: `s-${server.id}`,
      label: server.name,
      hint: `${server.gameName} · ${server.players.length}/${server.maxPlayers}`,
      group: 'Servers',
      icon: Server,
      run: go(`/servers/${server.id}`)
    }))

    const actions: PaletteItem[] = [
      {
        id: 'a-create',
        label: 'Create a server',
        group: 'Actions',
        icon: Plus,
        run: () => {
          setOpen(false)
          setCreateOpen(true)
        }
      },
      {
        id: 'a-theme',
        label: `Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`,
        group: 'Actions',
        icon: settings.theme === 'dark' ? Sun : Moon,
        run: () => {
          void saveSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
          setOpen(false)
        }
      },
      {
        id: 'a-modules',
        label: 'Refresh game modules',
        group: 'Actions',
        icon: RefreshCw,
        run: async () => {
          await refreshModules()
          pushToast('success', 'Game modules refreshed')
          setOpen(false)
        }
      },
      {
        id: 'a-update',
        label: 'Check for updates',
        group: 'Actions',
        icon: Sparkles,
        run: async () => {
          const status = await api.app.checkForUpdates()
          pushToast(
            status.status === 'available' ? 'info' : 'success',
            status.status === 'available' ? `HostHive ${status.version} is available` : 'HostHive is up to date',
            status.error
          )
          setOpen(false)
        }
      },
      {
        id: 'a-welcome',
        label: 'Replay the welcome tour',
        group: 'Actions',
        icon: Sparkles,
        run: go('/welcome')
      }
    ]

    return [...actions, ...serverItems, ...pages]
  }, [navigate, servers, setCreateOpen, setOpen, settings.theme, saveSettings, refreshModules, pushToast])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return items
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(needle) ||
        item.hint?.toLowerCase().includes(needle) ||
        item.group.toLowerCase().includes(needle)
    )
  }, [items, query])

  useEffect(() => {
    setActive(0)
  }, [query])

  if (!open) return null

  const choose = (index: number): void => {
    const item = filtered[index]
    if (item) void item.run()
  }

  let lastGroup = ''

  return createPortal(
    <div
      className="palette-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false)
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="palette-input-row">
          <Search />
          <input
            ref={inputRef}
            className="palette-input"
            placeholder="Where do you want to go?"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpen(false)
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActive((current) => Math.min(filtered.length - 1, current + 1))
              }
              if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActive((current) => Math.max(0, current - 1))
              }
              if (event.key === 'Enter') {
                event.preventDefault()
                choose(active)
              }
            }}
          />
          <kbd className="kbd">ESC</kbd>
        </div>
        <div className="palette-results">
          {filtered.length === 0 && <div className="palette-empty">No matches. Try “backup” or a server name.</div>}
          {filtered.map((item, index) => {
            const Icon = item.icon
            const header = item.group !== lastGroup ? item.group : null
            lastGroup = item.group
            return (
              <div key={item.id}>
                {header && <div className="palette-group">{header}</div>}
                <button
                  className={`palette-item ${index === active ? 'active' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(index)}
                >
                  <Icon />
                  <span>{item.label}</span>
                  {item.hint && <span className="hint">{item.hint}</span>}
                </button>
              </div>
            )
          })}
        </div>
        <div className="palette-foot">
          <span><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> navigate</span>
          <span><kbd className="kbd">↵</kbd> open</span>
          <span><kbd className="kbd">⌘K</kbd> anywhere</span>
        </div>
      </div>
    </div>,
    document.body
  )
}
