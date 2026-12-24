import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  Check,
  Download,
  FolderOpen,
  Info,
  Monitor,
  Moon,
  Network,
  Palette,
  RefreshCw,
  Server,
  Shield,
  Sparkles,
  Sun,
  User,
  Wrench
} from 'lucide-react'
import clsx from 'clsx'
import { APP_VERSION } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'
import { formatMB } from '../lib/format'
import { Button, Field, SettingsRow, Switch } from '../components/ui'

const SECTIONS = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'servers', label: 'Server defaults', icon: Server },
  { id: 'network', label: 'Network', icon: Network },
  { id: 'updates', label: 'Updates', icon: Download },
  { id: 'privacy', label: 'Privacy', icon: Shield },
  { id: 'advanced', label: 'Advanced', icon: Wrench },
  { id: 'about', label: 'About', icon: Info }
] as const

type Section = (typeof SECTIONS)[number]['id']

export function SettingsPage() {
  const settings = useAppStore((state) => state.settings)
  const saveSettings = useAppStore((state) => state.saveSettings)
  const updateStatus = useAppStore((state) => state.updateStatus)
  const refreshModules = useAppStore((state) => state.refreshModules)
  const pushToast = useAppStore((state) => state.pushToast)
  const navigate = useNavigate()
  const [section, setSection] = useState<Section>('appearance')
  const [name, setName] = useState(settings.user.name)
  const [role, setRole] = useState(settings.user.role)
  const [defaultMemory, setDefaultMemory] = useState(settings.defaultMemoryMB)
  const [paths, setPaths] = useState<Record<string, string> | null>(null)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    setName(settings.user.name)
    setRole(settings.user.role)
    setDefaultMemory(settings.defaultMemoryMB)
  }, [settings.user.name, settings.user.role, settings.defaultMemoryMB])

  useEffect(() => {
    void api.system.getPaths().then(setPaths).catch(() => {})
  }, [])

  const checkUpdates = async (): Promise<void> => {
    setChecking(true)
    try {
      const status = await api.app.checkForUpdates()
      if (status.status === 'available') {
        pushToast('info', `HostHive ${status.version} is available`, 'Download it from the Updates section.')
      } else if (status.status === 'up-to-date') {
        pushToast('success', 'You are up to date', `HostHive ${api.appVersion}`)
      } else {
        pushToast('info', 'Update check', status.error ?? 'Updates are only checked in packaged builds.')
      }
    } catch (err) {
      pushToast('error', 'Update check failed', err instanceof Error ? err.message : String(err))
    } finally {
      setChecking(false)
    }
  }

  const openFolder = async (path: string): Promise<void> => {
    if (!path) return
    await api.system.showItemInFolder(path)
  }

  const replayWelcome = async (): Promise<void> => {
    await saveSettings({ onboardingComplete: false })
    navigate('/welcome')
  }

  const addModule = async (): Promise<void> => {
    try {
      const added = await api.modules.installFromFolder()
      if (added) {
        await refreshModules()
        pushToast('success', 'Module added', added.name)
      }
    } catch (err) {
      pushToast('error', 'Could not add module', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="page">
      <div className="settings-layout">
        <nav className="settings-nav">
          {SECTIONS.map((entry) => {
            const Icon = entry.icon
            return (
              <button key={entry.id} className={clsx(section === entry.id && 'active')} onClick={() => setSection(entry.id)}>
                <Icon /> {entry.label}
              </button>
            )
          })}
        </nav>

        <div>
          {section === 'appearance' && (
            <>
              <section className="card settings-section">
                <div className="settings-section-head">
                  <h3>Theme</h3>
                  <p>Dark is the default. Light is easier on bright rooms.</p>
                </div>
                <div className="settings-section-body">
                  <SettingsRow title="Colour theme" description="HostHive follows your choice across every window.">
                    <div className="theme-choice">
                      {[
                        { id: 'dark', label: 'Dark', icon: Moon },
                        { id: 'light', label: 'Light', icon: Sun },
                        { id: 'system', label: 'System', icon: Monitor }
                      ].map((entry) => (
                        <button
                          key={entry.id}
                          className={clsx('theme-card', settings.theme === entry.id && 'active')}
                          onClick={() => void saveSettings({ theme: entry.id as 'dark' | 'light' | 'system' })}
                        >
                          <div className={`theme-preview ${entry.id}`}>
                            <i /><i /><i />
                          </div>
                          <span>{entry.label}</span>
                        </button>
                      ))}
                    </div>
                  </SettingsRow>
                  <SettingsRow title="Reduce motion" description="Turn off card lifts and ambient animations.">
                    <Switch checked={settings.reduceMotion} onChange={(next) => void saveSettings({ reduceMotion: next })} />
                  </SettingsRow>
                  <SettingsRow title="Show advanced settings" description="Reveal power-user options in game configs and forms.">
                    <Switch checked={settings.showAdvanced} onChange={(next) => void saveSettings({ showAdvanced: next })} />
                  </SettingsRow>
                </div>
              </section>
            </>
          )}

          {section === 'profile' && (
            <section className="card settings-section">
              <div className="settings-section-head">
                <h3>Your profile</h3>
                <p>Local only — no account, no sign-in, no cloud.</p>
              </div>
              <div className="settings-section-body">
                <div className="row" style={{ gap: 14, padding: '16px 0' }}>
                  <div
                    className="avatar lg"
                    style={{
                      background: `linear-gradient(135deg, ${settings.user.avatarColor}33, ${settings.user.avatarColor}12)`,
                      borderColor: `${settings.user.avatarColor}66`,
                      color: settings.user.avatarColor
                    }}
                  >
                    {(name || 'H').slice(0, 2).toUpperCase()}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{name || 'Player'}</div>
                    <div className="text-xs dim">{role || 'Owner'}</div>
                  </div>
                </div>
                <div className="grid grid-2">
                  <Field label="Display name">
                    <input className="input" value={name} maxLength={40} onChange={(event) => setName(event.target.value)} />
                  </Field>
                  <Field label="Role" hint="Shown in the sidebar">
                    <input className="input" value={role} maxLength={40} onChange={(event) => setRole(event.target.value)} />
                  </Field>
                </div>
                <div className="field" style={{ marginTop: 14 }}>
                  <span className="field-label">Avatar colour</span>
                  <div className="row" style={{ gap: 8 }}>
                    {['#F6A623', '#9B8AFB', '#3DDC97', '#59A7F7', '#FF6B6B', '#E2A45E'].map((color) => (
                      <button
                        key={color}
                        onClick={() => void saveSettings({ user: { avatarColor: color } })}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: '50%',
                          background: color,
                          border: settings.user.avatarColor === color ? '2px solid #fff' : '2px solid transparent',
                          boxShadow: settings.user.avatarColor === color ? `0 0 0 3px ${color}33` : 'none'
                        }}
                        aria-label={color}
                      >
                        {settings.user.avatarColor === color && <Check size={13} color="#1b1204" />}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ marginTop: 18 }}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      void saveSettings({ user: { name: name.trim() || 'Player', role: role.trim() || 'Owner' } })
                      pushToast('success', 'Profile saved')
                    }}
                  >
                    Save profile
                  </Button>
                </div>
              </div>
            </section>
          )}

          {section === 'servers' && (
            <section className="card settings-section">
              <div className="settings-section-head">
                <h3>Server defaults</h3>
                <p>Used for new servers. Existing servers keep their own values.</p>
              </div>
              <div className="settings-section-body">
                <SettingsRow title="Default memory" description="The slider starts here when creating a server.">
                  <strong style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{formatMB(defaultMemory)}</strong>
                </SettingsRow>
                <div style={{ padding: '0 0 16px' }}>
                  <input
                    type="range"
                    className="slider"
                    min={1024}
                    max={32768}
                    step={512}
                    value={defaultMemory}
                    style={{ ['--fill' as string]: `${((defaultMemory - 1024) / (32768 - 1024)) * 100}%` }}
                    onChange={(event) => setDefaultMemory(Number(event.target.value))}
                    onMouseUp={() => void saveSettings({ defaultMemoryMB: defaultMemory })}
                    onTouchEnd={() => void saveSettings({ defaultMemoryMB: defaultMemory })}
                  />
                </div>
                <SettingsRow title="Server folder" description={settings.defaultInstallDir || 'HostHive data folder'}>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={async () => {
                      const chosen = await api.system.chooseFolder()
                      if (chosen) await saveSettings({ defaultInstallDir: chosen })
                    }}
                  >
                    <FolderOpen /> Choose
                  </Button>
                </SettingsRow>
                <SettingsRow title="Launch HostHive at login" description="For an always-on machine. Servers marked auto-start come up too.">
                  <Switch checked={settings.autoStartOnBoot} onChange={(next) => void saveSettings({ autoStartOnBoot: next })} />
                </SettingsRow>
                <SettingsRow title="Keep in tray when closing" description="Servers keep running while the window is hidden.">
                  <Switch checked={settings.closeToTray} onChange={(next) => void saveSettings({ closeToTray: next })} />
                </SettingsRow>
                <SettingsRow title="Start minimised" description="Open HostHive straight to the tray.">
                  <Switch checked={settings.startMinimized} onChange={(next) => void saveSettings({ startMinimized: next })} />
                </SettingsRow>
              </div>
            </section>
          )}

          {section === 'network' && (
            <section className="card settings-section">
              <div className="settings-section-head">
                <h3>Network</h3>
                <p>Local-first by default. Nothing is exposed unless you choose it.</p>
              </div>
              <div className="settings-section-body">
                <SettingsRow title="LAN discovery" description="Advertise online servers to other HostHive apps on the same network.">
                  <Switch checked={settings.lanDiscovery} onChange={(next) => void saveSettings({ lanDiscovery: next })} />
                </SettingsRow>
                <SettingsRow title="UPnP port mapping" description="Allow the Network tab to ask your router for port mappings.">
                  <Switch checked={settings.upnp} onChange={(next) => void saveSettings({ upnp: next })} />
                </SettingsRow>
                <SettingsRow title="Public exposure" description="HostHive never exposes a server automatically. Sharing is always an explicit action.">
                  <span className="badge badge-green">Off by default</span>
                </SettingsRow>
                <div style={{ paddingTop: 16 }}>
                  <Button variant="soft" onClick={() => navigate('/network')}>
                    Open Network tools <ArrowUpRight size={13} />
                  </Button>
                </div>
              </div>
            </section>
          )}

          {section === 'updates' && (
            <section className="card settings-section">
              <div className="settings-section-head">
                <h3>Updates</h3>
                <p>Automatic updates keep the app secure without interrupting servers.</p>
              </div>
              <div className="settings-section-body">
                <SettingsRow title="HostHive Desktop" description={`Installed version ${api.appVersion ?? APP_VERSION}`}>
                  <span className="badge badge-green">Free & open source</span>
                </SettingsRow>
                <SettingsRow title="Automatically check for updates" description="Checks once a day in the background. Nothing is installed without your click.">
                  <Switch checked={settings.autoUpdate} onChange={(next) => void saveSettings({ autoUpdate: next })} />
                </SettingsRow>
                <div className="callout" style={{ marginTop: 14 }}>
                  <Sparkles />
                  <div>
                    <strong>{updateStatus?.status === 'available' ? `Version ${updateStatus.version} is ready` : updateStatus?.status === 'ready' ? 'Update downloaded' : 'Stay current'}</strong>
                    <div style={{ marginTop: 2 }}>
                      {updateStatus?.status === 'available'
                        ? 'Download the update now — servers keep running until you restart.'
                        : updateStatus?.status === 'ready'
                          ? 'Restart HostHive to finish installing.'
                          : 'Updates include new game modules, safety fixes and interface improvements.'}
                    </div>
                    <div className="row" style={{ marginTop: 10 }}>
                      <Button size="sm" variant="soft" onClick={() => void checkUpdates()} loading={checking}>
                        <RefreshCw /> Check now
                      </Button>
                      {updateStatus?.status === 'available' && (
                        <Button size="sm" variant="primary" onClick={() => void api.app.downloadUpdate()}>
                          <Download /> Download
                        </Button>
                      )}
                      {updateStatus?.status === 'ready' && (
                        <Button size="sm" variant="primary" onClick={() => void api.app.installUpdate()}>
                          Restart & install
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void api.system.openExternal('https://github.com/GINGERDOOM/hosthive/blob/main/CHANGELOG.md')
                        }
                      >
                        Changelog <ArrowUpRight size={12} />
                      </Button>
                    </div>
                    {updateStatus?.releaseNotes && (
                      <div className="text-xs dim" style={{ marginTop: 10, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                        {updateStatus.releaseNotes.slice(0, 600)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {section === 'privacy' && (
            <section className="card settings-section">
              <div className="settings-section-head">
                <h3>Privacy</h3>
                <p>No account. No ads. No tracking by default.</p>
              </div>
              <div className="settings-section-body">
                <SettingsRow title="Anonymous usage analytics" description="Off by default. If enabled, sends only app version, OS and feature counts — never server names, addresses or files.">
                  <Switch checked={settings.telemetry} onChange={(next) => void saveSettings({ telemetry: next })} />
                </SettingsRow>
                <SettingsRow title="Crash reports" description="Off by default. Share a stack trace so we can fix crashes faster.">
                  <Switch checked={settings.crashReports} onChange={(next) => void saveSettings({ crashReports: next })} />
                </SettingsRow>
                <div className="callout info" style={{ marginTop: 14 }}>
                  <Shield />
                  <div>
                    Everything — worlds, configs, backups, player lists — stays on this computer. HostHive only connects to
                    the internet to download server files, game modules or updates.
                  </div>
                </div>
              </div>
            </section>
          )}

          {section === 'advanced' && (
            <section className="card settings-section">
              <div className="settings-section-head">
                <h3>Advanced</h3>
                <p>Files, logs and developer conveniences.</p>
              </div>
              <div className="settings-section-body">
                <SettingsRow title="Data folder" description={paths?.data ?? 'Loading…'}>
                  <Button size="sm" variant="ghost" onClick={() => paths && void openFolder(paths.data)} disabled={!paths}>
                    <FolderOpen /> Reveal
                  </Button>
                </SettingsRow>
                <SettingsRow title="Server files" description={paths?.servers ?? 'Loading…'}>
                  <Button size="sm" variant="ghost" onClick={() => paths && void openFolder(paths.servers)} disabled={!paths}>
                    <FolderOpen /> Reveal
                  </Button>
                </SettingsRow>
                <SettingsRow title="Application logs" description="Rotating log file with diagnostics.">
                  <Button size="sm" variant="ghost" onClick={() => void api.app.openLogs()}>
                    <FolderOpen /> Open logs
                  </Button>
                </SettingsRow>
                <SettingsRow title="Community modules" description="Add a folder containing a manifest.json.">
                  <Button size="sm" variant="ghost" onClick={() => void addModule()}>
                    <FolderOpen /> Add module
                  </Button>
                </SettingsRow>
                <SettingsRow title="Welcome tour" description="See the first-run flow again.">
                  <Button size="sm" variant="ghost" onClick={() => void replayWelcome()}>
                    Replay
                  </Button>
                </SettingsRow>
              </div>
            </section>
          )}

          {section === 'about' && (
            <section className="card settings-section">
              <div className="settings-section-head">
                <h3>About HostHive</h3>
                <p>HOST. PLAY. SCALE.</p>
              </div>
              <div className="settings-section-body">
                <div className="row" style={{ gap: 14, padding: '18px 0' }}>
                  <div style={{ width: 54, height: 54, borderRadius: 15, background: 'var(--amber-soft)', display: 'grid', placeItems: 'center', border: '1px solid rgba(246,166,35,.2)' }}>
                    <Sparkles size={24} style={{ color: 'var(--amber)' }} />
                  </div>
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 680, letterSpacing: '-0.03em' }}>HostHive Desktop</div>
                    <div className="text-xs dim">Version {api.appVersion ?? APP_VERSION} · MIT licensed · free forever</div>
                  </div>
                </div>
                <p className="text-sm muted" style={{ lineHeight: 1.7 }}>
                  A local-first game server manager built with Electron, React and TypeScript. No accounts, no cloud, no
                  subscriptions — just your machine doing what it does best.
                </p>
                <div className="row" style={{ marginTop: 16, flexWrap: 'wrap' }}>
                  <Button size="sm" variant="soft" onClick={() => void api.system.openExternal('https://github.com/GINGERDOOM/hosthive')}>
                    GitHub <ArrowUpRight size={12} />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void api.system.openExternal('https://github.com/GINGERDOOM/hosthive/blob/main/docs/game-modules.md')}>
                    Module docs
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void api.system.openExternal('https://github.com/GINGERDOOM/hosthive/blob/main/LICENSE')}>
                    License
                  </Button>
                </div>
                <div className="callout" style={{ marginTop: 18 }}>
                  <Info />
                  <div>
                    Built on the shoulders of Minecraft, SteamCMD, Paper, Valheim and a thousand community wikis. Game
                    names and trademarks belong to their respective owners.
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
