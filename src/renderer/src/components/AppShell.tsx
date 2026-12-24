import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { shortRelative } from '../lib/format'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { NotificationsDrawer } from './NotificationsDrawer'
import { CommandPalette } from './CommandPalette'
import { CreateServerFlow } from './CreateServerFlow'
import { LogoMark } from './Logo'
import { ToastStack } from './ui'

export function AppShell() {
  const servers = useAppStore((state) => state.servers)
  const metrics = useAppStore((state) => state.metrics)
  const toasts = useAppStore((state) => state.toasts)
  const dismissToast = useAppStore((state) => state.dismissToast)
  const setPalette = useAppStore((state) => state.setPaletteOpen)
  const location = useLocation()
  const [checkedAt, setCheckedAt] = useState(Date.now())

  useEffect(() => {
    setCheckedAt(Date.now())
  }, [metrics, servers])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPalette(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPalette])

  useEffect(() => {
    document.querySelector('.page-scroll')?.scrollTo({ top: 0 })
  }, [location.pathname])

  const crashed = servers.filter((server) => server.status === 'crashed').length
  const v = metrics?.appVersion ?? '1.2.0'

  return (
    <div className="app">
      <Sidebar />
      <div className="main-col">
        <TopBar />
        <main className="page-scroll">
          <Outlet />
        </main>
        <footer className="footer-status">
          <ShieldCheck className="shield" />
          <span className="footer-ok">{crashed ? `${crashed} server${crashed === 1 ? '' : 's'} needs attention` : 'All systems operational'}</span>
          <span className="footer-dot" />
          <span>Last checked {shortRelative(checkedAt)}</span>
          <span className="footer-right">
            <LogoMark size={13} />
            <span className="footer-brand">HostHive Desktop</span>
            <span>v{v}</span>
            <i className="footer-live" />
          </span>
        </footer>
      </div>

      <CreateServerFlow />
      <CommandPalette />
      <NotificationsDrawer />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
