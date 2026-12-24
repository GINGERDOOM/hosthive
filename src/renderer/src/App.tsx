import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAppStore } from './store/useAppStore'
import { AppShell } from './components/AppShell'
import { LogoMark, Wordmark } from './components/Logo'
import { Button } from './components/ui'
import { Dashboard } from './pages/Dashboard'
import { Servers } from './pages/Servers'
import { ServerDetail } from './pages/ServerDetail'
import { Players } from './pages/Players'
import { ConsolePage } from './pages/ConsolePage'
import { FilesPage } from './pages/FilesPage'
import { SchedulesPage } from './pages/SchedulesPage'
import { BackupsPage } from './pages/BackupsPage'
import { NetworkPage } from './pages/NetworkPage'
import { GameLibrary } from './pages/GameLibrary'
import { SettingsPage } from './pages/SettingsPage'
import { Onboarding } from './pages/Onboarding'
import { NotFound } from './pages/NotFound'

export default function App() {
  const init = useAppStore((state) => state.init)
  const settings = useAppStore((state) => state.settings)

  useEffect(() => {
    void init()
  }, [init])

  useEffect(() => {
    const apply = (): void => {
      const resolved =
        settings.theme === 'system'
          ? window.matchMedia('(prefers-color-scheme: light)').matches
            ? 'light'
            : 'dark'
          : settings.theme
      document.documentElement.dataset.theme = resolved
      document.documentElement.dataset.reduceMotion = String(settings.reduceMotion)
      document.documentElement.style.colorScheme = resolved
    }
    apply()
    const media = window.matchMedia('(prefers-color-scheme: light)')
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [settings.theme, settings.reduceMotion])

  return (
    <HashRouter>
      <BootGate>
        <ErrorBoundary>
          <Routes>
          <Route path="/welcome" element={<Onboarding />} />
          <Route element={<AppShell />}>
            <Route index element={<Dashboard />} />
            <Route path="/servers" element={<Servers />} />
            <Route path="/servers/:id" element={<ServerDetail />} />
            <Route path="/players" element={<Players />} />
            <Route path="/console" element={<ConsolePage />} />
            <Route path="/files" element={<FilesPage />} />
            <Route path="/schedules" element={<SchedulesPage />} />
            <Route path="/backups" element={<BackupsPage />} />
            <Route path="/network" element={<NetworkPage />} />
            <Route path="/library" element={<GameLibrary />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          </Routes>
        </ErrorBoundary>
      </BootGate>
    </HashRouter>
  )
}

function BootGate({ children }: { children: ReactNode }) {
  const ready = useAppStore((state) => state.ready)
  const error = useAppStore((state) => state.bootError)
  const settings = useAppStore((state) => state.settings)
  const location = useLocation()

  if (!ready) {
    return (
      <div className="boot-screen">
        <LogoMark size={54} />
        <Wordmark />
        <p>Waking the hive…</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="boot-screen">
        <div className="boot-error card pad-lg">
          <LogoMark size={34} />
          <h2 style={{ marginTop: 14, fontSize: 19 }}>HostHive could not start</h2>
          <p style={{ marginTop: 8, color: 'var(--muted)', fontSize: 12.5, lineHeight: 1.6 }}>{error}</p>
          <Button variant="primary" style={{ marginTop: 18 }} onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      </div>
    )
  }

  if (!settings.onboardingComplete && location.pathname !== '/welcome') {
    return <Navigate to="/welcome" replace />
  }

  return <>{children}</>
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('HostHive UI crashed', error, info.componentStack)
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div className="boot-screen">
        <div className="boot-error card pad-lg">
          <LogoMark size={36} />
          <h2 style={{ marginTop: 14, fontSize: 19 }}>Something went sideways</h2>
          <p style={{ marginTop: 8, color: 'var(--muted)', fontSize: 12.5, lineHeight: 1.6 }}>
            The interface hit an unexpected error. Your servers and files are unaffected.
          </p>
          <pre
            className="mono"
            style={{
              marginTop: 12,
              padding: 10,
              textAlign: 'left',
              fontSize: 10,
              color: 'var(--muted-2)',
              background: 'var(--surface-2)',
              borderRadius: 8,
              maxHeight: 120,
              overflow: 'auto',
              whiteSpace: 'pre-wrap'
            }}
          >
            {this.state.error.message}
          </pre>
          <Button variant="primary" style={{ marginTop: 16 }} onClick={() => window.location.reload()}>
            Reload HostHive
          </Button>
        </div>
      </div>
    )
  }
}
