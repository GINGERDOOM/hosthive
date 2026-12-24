import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Archive,
  BellOff,
  PackageOpen,
  Play,
  Power,
  Settings2,
  UserPlus,
  X
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { shortRelative } from '../lib/format'

const ICONS = {
  start: Play,
  stop: Power,
  backup: Archive,
  player: UserPlus,
  error: AlertTriangle,
  install: PackageOpen,
  schedule: Settings2
}

export function NotificationsDrawer() {
  const open = useAppStore((state) => state.notificationsOpen)
  const setOpen = useAppStore((state) => state.setNotificationsOpen)
  const activity = useAppStore((state) => state.activity)
  const servers = useAppStore((state) => state.servers)
  const navigate = useNavigate()

  if (!open) return null

  return createPortal(
    <>
      <div className="drawer-backdrop" onClick={() => setOpen(false)} />
      <aside className="drawer" aria-label="Notifications">
        <div className="drawer-head">
          <div>
            <h3>Notifications</h3>
            <p>Everything that happened across your hive</p>
          </div>
          <button className="icon-btn sm" onClick={() => setOpen(false)} aria-label="Close notifications">
            <X />
          </button>
        </div>
        <div className="drawer-body">
          {activity.length === 0 && (
            <div className="empty" style={{ paddingTop: 64 }}>
              <div className="empty-visual" style={{ width: 62, height: 62 }}>
                <BellOff size={22} />
              </div>
              <h3>All quiet</h3>
              <p>Starts, stops, backups and player events will show up here.</p>
            </div>
          )}
          {activity.slice(0, 30).map((item) => {
            const Icon = ICONS[item.kind] ?? PackageOpen
            const server = servers.find((entry) => entry.id === item.serverId)
            return (
              <button
                key={item.id}
                className="notification"
                onClick={() => {
                  if (item.serverId) {
                    navigate(`/servers/${item.serverId}`)
                    setOpen(false)
                  }
                }}
              >
                <div className="notification-icon" data-kind={item.kind}>
                  <Icon />
                </div>
                <div>
                  <div className="notification-title">{item.title}</div>
                  {item.detail && <div className="notification-detail">{item.detail}</div>}
                  <div className="notification-time">
                    {shortRelative(item.t)}
                    {server ? ` · ${server.name}` : ''}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </aside>
    </>,
    document.body
  )
}
