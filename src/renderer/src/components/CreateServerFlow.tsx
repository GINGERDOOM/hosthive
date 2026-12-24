import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  FolderOpen,
  Gamepad2,
  HardDrive,
  Info,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
  X
} from 'lucide-react'
import clsx from 'clsx'
import type { CreateServerInput, GameModule } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'
import { formatMB } from '../lib/format'
import { GameArt } from './GameArt'
import { LogoMark } from './Logo'
import { Button, Field, Modal, StatusLabel } from './ui'
import { ProgressRing } from './Charts'

interface Props {
  embedded?: boolean
  onFinish?: (serverId: string) => void
}

const FILTERS = ['All', 'Survival', 'Sandbox', 'FPS', 'Automation', 'Co-op']

export function CreateServerFlow({ embedded = false, onFinish }: Props) {
  const open = useAppStore((state) => (embedded ? true : state.createOpen))
  const setCreateOpen = useAppStore((state) => state.setCreateOpen)
  const modules = useAppStore((state) => state.modules)
  const settings = useAppStore((state) => state.settings)
  const servers = useAppStore((state) => state.servers)
  const installs = useAppStore((state) => state.installs)
  const createServer = useAppStore((state) => state.createServer)
  const createGameId = useAppStore((state) => state.createGameId)
  const installServer = useAppStore((state) => state.installServer)
  const startServer = useAppStore((state) => state.startServer)
  const pushToast = useAppStore((state) => state.pushToast)
  const navigate = useNavigate()

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [gameId, setGameId] = useState('minecraft')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [name, setName] = useState('My Minecraft Server')
  const [port, setPort] = useState('25565')
  const [version, setVersion] = useState('latest')
  const [branch, setBranch] = useState('public')
  const [maxPlayers, setMaxPlayers] = useState('20')
  const [memoryMB, setMemoryMB] = useState(6144)
  const [autoStart, setAutoStart] = useState(false)
  const [autoRestart, setAutoRestart] = useState(true)
  const [dailyBackup, setDailyBackup] = useState(true)
  const [startAfter, setStartAfter] = useState(true)
  const [portCheck, setPortCheck] = useState<{ state: 'idle' | 'checking' | 'ok' | 'bad'; message?: string }>({ state: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [installing, setInstalling] = useState(false)
  const [done, setDone] = useState(false)
  const [started, setStarted] = useState(false)
  const busyRef = useRef(false)

  const module = modules.find((entry) => entry.id === gameId) ?? modules[0]
  const liveServer = createdId ? servers.find((server) => server.id === createdId) : null
  const progress = liveServer?.installProgress ?? (installing ? 2 : 0)

  function seedModule(next: GameModule | undefined): void {
    if (!next) return
    setGameId(next.id)
    setName(next.id === 'minecraft' ? 'My Minecraft Server' : `${next.name} Server`)
    setPort(String(next.defaultPort))
    setVersion(next.version)
    setBranch(next.install.steamBranch || next.branches?.[0] || 'public')
    setMaxPlayers(String(next.maxPlayers))
    setMemoryMB(Math.max(2048, Math.min(16384, settings.defaultMemoryMB || 6144)))
    setPortCheck({ state: 'idle' })
  }

  const reset = (): void => {
    const initial =
      modules.find((entry) => entry.id === createGameId) ??
      modules.find((entry) => entry.featured) ??
      modules[0]
    setStep(1)
    seedModule(initial)
    setQuery('')
    setFilter('All')
    setCreatedId(null)
    setInstalling(false)
    setDone(false)
    setStarted(false)
    setError(null)
    setPortCheck({ state: 'idle' })
    busyRef.current = false
  }

  useEffect(() => {
    if (open) reset()
    // Intentionally only when the dialog opens; reset() reads current modules.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const applyModule = (next: GameModule): void => {
    seedModule(next)
  }

  const filteredModules = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return modules.filter((entry) => {
      const inFilter =
        filter === 'All' ||
        (filter === 'Co-op'
          ? entry.genres.some((genre) => /co-op|multiplayer/i.test(genre))
          : entry.genres.some((genre) => genre.toLowerCase() === filter.toLowerCase()))
      const matches = !needle || `${entry.name} ${entry.tagline} ${entry.genres.join(' ')}`.toLowerCase().includes(needle)
      return inFilter && matches
    })
  }, [modules, query, filter])

  const openFolder = async (): Promise<void> => {
    if (!liveServer) return
    await api.system.showItemInFolder(liveServer.installPath)
  }

  const checkPort = async (): Promise<void> => {
    const value = Number(port)
    if (!Number.isFinite(value) || value < 1 || value > 65535) {
      setPortCheck({ state: 'bad', message: 'Enter a port between 1 and 65535.' })
      return
    }
    setPortCheck({ state: 'checking' })
    try {
      const results = []
      results.push(await api.network.checkPort(value, module?.protocol === 'udp' ? 'udp' : 'tcp'))
      if (module?.protocol === 'both') results.push(await api.network.checkPort(value, 'udp'))
      const blocked = results.filter((result) => !result.available)
      setPortCheck(
        blocked.length
          ? { state: 'bad', message: blocked.map((result) => result.message).join(' ') }
          : { state: 'ok', message: `Port ${value} is free.` }
      )
    } catch (err) {
      setPortCheck({ state: 'bad', message: err instanceof Error ? err.message : 'Could not check that port.' })
    }
  }

  const validate = (): string | null => {
    if (!module) return 'No game modules are installed.'
    if (name.trim().length < 2) return 'Give your server a name (at least 2 characters).'
    const portValue = Number(port)
    if (!Number.isInteger(portValue) || portValue < 1 || portValue > 65535) return 'Port must be between 1 and 65535.'
    const slots = Number(maxPlayers)
    if (!Number.isInteger(slots) || slots < 1 || slots > 1000) return 'Player slots must be between 1 and 1000.'
    if (memoryMB < 512) return 'Allocate at least 512 MB of memory.'
    return null
  }

  const beginInstall = async (): Promise<void> => {
    if (busyRef.current) return
    const problem = validate()
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setStep(3)
    busyRef.current = true
    setInstalling(true)

    try {
      let serverId = createdId
      if (!serverId) {
        const input: CreateServerInput = {
          gameId,
          name: name.trim(),
          port: Number(port),
          maxPlayers: Number(maxPlayers),
          memoryMB,
          version,
          branch,
          autoStart,
          autoRestart,
          install: false
        }
        const created = await createServer(input)
        serverId = created.id
        setCreatedId(created.id)
        if (dailyBackup) {
          await api.schedules.upsert(created.id, {
            id: `sch_${Date.now().toString(36)}`,
            kind: 'backup',
            cron: '0 4 * * *',
            enabled: true
          })
        }
      }

      await installServer(serverId)
      const installed = useAppStore.getState().servers.find((server) => server.id === serverId)

      if (installed && startAfter && gameId !== 'factorio') {
        try {
          await startServer(serverId)
          setStarted(true)
        } catch {
          /* the install succeeded; start errors are surfaced by the store */
        }
      }
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setInstalling(false)
      busyRef.current = false
    }
  }

  const finish = (serverId: string): void => {
    if (!embedded) setCreateOpen(false)
    if (onFinish) onFinish(serverId)
    else navigate(`/servers/${serverId}`)
  }

  const close = (): void => {
    if (installing) {
      pushToast('info', 'Installation continues', 'HostHive will keep downloading in the background.')
    }
    setCreateOpen(false)
  }

  const steps = [
    { number: 1, title: 'Choose a game', subtitle: 'What are we hosting?' },
    { number: 2, title: 'Make it yours', subtitle: 'Name, ports and resources' },
    { number: 3, title: 'Set up the hive', subtitle: 'Download and launch' }
  ]

  const content = (
    <div className={clsx('onboarding-wizard', embedded && 'embedded')}>
      <div className="wizard-rail">
        <LogoMark size={34} />
        <h3>Your new server</h3>
        <p>Fourteen game modules are installed. You can add more from the community at any time.</p>

        <div className="wizard-steps">
          {steps.map((entry) => (
            <div
              key={entry.number}
              className={clsx('wizard-step', step === entry.number && 'active', (step > entry.number || (entry.number === 3 && done)) && 'done')}
            >
              <span className="num">{step > entry.number || (entry.number === 3 && done) ? <Check size={11} /> : entry.number}</span>
              <span>
                <strong>{entry.title}</strong>
                <span>{entry.subtitle}</span>
              </span>
            </div>
          ))}
        </div>

        <div className="wizard-tip">
          <strong>Good to know</strong>
          HostHive is free forever, runs entirely on your machine, and never sends telemetry. Only server file downloads touch the internet.
        </div>
      </div>

      <div className="wizard-main">
        {!embedded && (
          <button
            className="icon-btn sm"
            onClick={close}
            aria-label="Close"
            style={{ position: 'absolute', top: 16, right: 16, zIndex: 5 }}
          >
            <X />
          </button>
        )}

        <div className="wizard-head">
          <h2>
            {step === 1 && 'What are we playing?'}
            {step === 2 && `Configure ${module?.name ?? 'your server'}`}
            {step === 3 && (done ? 'Welcome to your hive.' : 'Building your server')}
          </h2>
          <p>
            {step === 1 && 'Pick a game. HostHive handles the downloads, config files and launch arguments.'}
            {step === 2 && 'Sensible defaults are already filled in — change what you like.'}
            {step === 3 &&
              (done
                ? 'Everything is installed. Open it up, invite your friends, and play.'
                : 'This can take a few minutes depending on the game. You can keep using the app.')}
          </p>
        </div>

        <div className="wizard-body">
          {step === 1 && (
            <>
              <div className="row" style={{ marginBottom: 14, gap: 8, flexWrap: 'wrap' }}>
                <div className="input-wrap" style={{ flex: 1, minWidth: 180 }}>
                  <Gamepad2 size={15} />
                  <input
                    className="input"
                    placeholder="Search the library…"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </div>
                {FILTERS.map((entry) => (
                  <button
                    key={entry}
                    className={clsx('chip', filter === entry && 'active')}
                    onClick={() => setFilter(entry)}
                  >
                    {entry}
                  </button>
                ))}
              </div>

              <div className="game-pick-grid">
                {filteredModules.map((entry) => (
                  <button
                    key={entry.id}
                    className={clsx('game-pick', entry.id === gameId && 'selected')}
                    onClick={() => applyModule(entry)}
                    onDoubleClick={() => {
                      applyModule(entry)
                      setStep(2)
                    }}
                  >
                    <div className="game-pick-art">
                      <GameArt style={entry.art} />
                      {entry.install.type === 'manual' && (
                        <span className="badge" style={{ position: 'absolute', top: 6, left: 6, background: 'rgba(8,9,13,.7)', color: '#fff' }}>
                          Manual
                        </span>
                      )}
                      {entry.id === gameId && (
                        <span className="game-pick-check">
                          <Check />
                        </span>
                      )}
                    </div>
                    <div className="game-pick-body">
                      <h4>{entry.name}</h4>
                      <p>{entry.tagline}</p>
                    </div>
                  </button>
                ))}
              </div>
              {filteredModules.length === 0 && (
                <div className="empty" style={{ padding: 30 }}>
                  <h3>No games match</h3>
                  <p>Try another search, or add a community module from the Game Library.</p>
                </div>
              )}
            </>
          )}

          {step === 2 && module && (
            <>
              <div className="wizard-summary">
                <div className="art">
                  <GameArt style={module.art} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4>{module.name}</h4>
                  <p>{module.tagline}</p>
                </div>
                <span className="badge badge-amber">
                  {module.install.type === 'steamcmd'
                    ? 'SteamCMD'
                    : module.install.type === 'minecraft'
                      ? 'Official download'
                      : module.install.type === 'manual'
                        ? 'Manual setup'
                        : 'Ready'}
                </span>
              </div>

              <div className="wizard-form" style={{ marginTop: 16 }}>
                <Field label="Server name" error={error && error.toLowerCase().includes('name') ? error : undefined}>
                  <input
                    className="input"
                    value={name}
                    maxLength={60}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Friday Night Server"
                  />
                </Field>

                <Field
                  label="Game port"
                  hint={
                    <button className="text-xs amber" onClick={checkPort} type="button">
                      Check availability
                    </button>
                  }
                >
                  <div className="input-wrap">
                    <input
                      className="input input-mono"
                      value={port}
                      inputMode="numeric"
                      onChange={(event) => {
                        setPort(event.target.value.replace(/[^0-9]/g, ''))
                        setPortCheck({ state: 'idle' })
                      }}
                    />
                    {portCheck.state === 'checking' && <Loader2 className="spin" size={14} style={{ left: 'auto', right: 12 }} />}
                  </div>
                  {portCheck.state === 'ok' && <span className="field-help green">{portCheck.message}</span>}
                  {portCheck.state === 'bad' && <span className="field-error">{portCheck.message}</span>}
                  {portCheck.state === 'idle' && (
                    <span className="field-help">
                      {module.protocol.toUpperCase()} · default {module.defaultPort}
                    </span>
                  )}
                </Field>

                {module.versions && module.versions.length > 0 && (
                  <Field label="Version">
                    <select className="select" value={version} onChange={(event) => setVersion(event.target.value)}>
                      {module.versions.map((entry) => (
                        <option key={entry} value={entry}>
                          {entry === 'latest' ? 'Latest release' : entry}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}

                {module.branches && module.branches.length > 1 && (
                  <Field label="Branch">
                    <select className="select" value={branch} onChange={(event) => setBranch(event.target.value)}>
                      {module.branches.map((entry) => (
                        <option key={entry} value={entry}>
                          {entry}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}

                <Field label="Player slots">
                  <input
                    className="input"
                    value={maxPlayers}
                    inputMode="numeric"
                    onChange={(event) => setMaxPlayers(event.target.value.replace(/[^0-9]/g, ''))}
                  />
                </Field>

                <div className="full resource-box">
                  <div className="resource-head">
                    <span>
                      <strong>{formatMB(memoryMB)}</strong> memory
                    </span>
                    <span>Recommended: {module.install.estimatedSizeMB && module.install.estimatedSizeMB > 10000 ? '8 GB' : '4 GB'}</span>
                  </div>
                  <input
                    className="slider"
                    type="range"
                    min={1024}
                    max={32768}
                    step={512}
                    value={memoryMB}
                    style={{ ['--fill' as string]: `${((memoryMB - 1024) / (32768 - 1024)) * 100}%` }}
                    onChange={(event) => setMemoryMB(Number(event.target.value))}
                  />
                  <div className="resource-scale">
                    <span>1 GB</span>
                    <span>8 GB</span>
                    <span>16 GB</span>
                    <span>32 GB</span>
                  </div>
                </div>

                <div className="full col" style={{ gap: 10 }}>
                  <label className="check-line">
                    <input type="checkbox" hidden checked={autoRestart} onChange={(event) => setAutoRestart(event.target.checked)} />
                    <span className="checkbox" data-checked={autoRestart}>{autoRestart && <Check size={11} />}</span>
                    Auto-restart if the server crashes
                  </label>
                  <label className="check-line">
                    <input type="checkbox" hidden checked={dailyBackup} onChange={(event) => setDailyBackup(event.target.checked)} />
                    <span className="checkbox" data-checked={dailyBackup}>{dailyBackup && <Check size={11} />}</span>
                    Take a backup every day at 04:00
                  </label>
                  <label className="check-line">
                    <input type="checkbox" hidden checked={autoStart} onChange={(event) => setAutoStart(event.target.checked)} />
                    <span className="checkbox" data-checked={autoStart}>{autoStart && <Check size={11} />}</span>
                    Start this server when HostHive opens
                  </label>
                  {module.install.type !== 'manual' && (
                    <label className="check-line">
                      <input type="checkbox" hidden checked={startAfter} onChange={(event) => setStartAfter(event.target.checked)} />
                      <span className="checkbox" data-checked={startAfter}>{startAfter && <Check size={11} />}</span>
                      Start it as soon as installation finishes
                    </label>
                  )}
                </div>
              </div>

              {module.id === 'minecraft' && (
                <div className="callout info" style={{ marginTop: 16 }}>
                  <Info />
                  <div>
                    Creating a Minecraft server means you agree to the{' '}
                    <a
                      className="amber"
                      href="https://aka.ms/MinecraftEULA"
                      onClick={(event) => {
                        event.preventDefault()
                        void api.system.openExternal('https://aka.ms/MinecraftEULA')
                      }}
                    >
                      Minecraft EULA
                    </a>
                    . HostHive writes <span className="mono">eula=true</span> for you.
                  </div>
                </div>
              )}

              {module.install.type === 'manual' && (
                <div className="callout warn" style={{ marginTop: 16 }}>
                  <Info />
                  <div>
                    <strong>This server needs a manual download.</strong> {module.install.note}
                  </div>
                </div>
              )}

              {error && (
                <div className="callout danger" style={{ marginTop: 16 }}>
                  <Info />
                  <div>{error}</div>
                </div>
              )}
            </>
          )}

          {step === 3 && (
            <>
              {error ? (
                <div className="install-stage">
                  <div className="empty-visual" style={{ color: 'var(--red)', background: 'var(--red-soft)' }}>
                    <Info size={26} />
                  </div>
                  <h3>That didn't go to plan</h3>
                  <p>{error}</p>
                  <div className="row" style={{ marginTop: 16 }}>
                    <Button variant="soft" onClick={() => beginInstall()} loading={installing}>
                      <RefreshCw /> Retry install
                    </Button>
                    {liveServer && (
                      <Button variant="ghost" onClick={openFolder}>
                        <FolderOpen /> Open folder
                      </Button>
                    )}
                  </div>
                </div>
              ) : done ? (
                <div className="install-stage">
                  <div
                    className="empty-visual"
                    style={{ color: 'var(--green)', background: 'var(--green-soft)', borderColor: 'rgba(61,220,151,.25)' }}
                  >
                    <CheckCircle2 size={38} />
                  </div>
                  <h3>{liveServer?.name ?? name} is ready</h3>
                  <p>
                    {started || liveServer?.status === 'online' || liveServer?.status === 'starting'
                      ? 'The server is starting up. Friends on your network can join using the address below.'
                      : module?.install.type === 'manual'
                        ? 'Add the server files to the folder, then press Start. The Files tab opens right into it.'
                        : 'Open the server to watch the console and invite your friends.'}
                  </p>
                  {liveServer && (
                    <div className="row" style={{ marginTop: 12 }}>
                      <span className="badge badge-green">
                        <ShieldCheck size={11} /> Installed
                      </span>
                      <span className="mono text-sm muted">{liveServer.address}</span>
                    </div>
                  )}
                  <div className="row" style={{ marginTop: 22 }}>
                    {liveServer && (
                      <Button variant="primary" onClick={() => finish(liveServer.id)}>
                        <Play /> Open server
                      </Button>
                    )}
                    {liveServer && module?.install.type === 'manual' && (
                      <Button variant="soft" onClick={openFolder}>
                        <FolderOpen /> Add server files
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="install-stage">
                  <ProgressRing progress={progress} />
                  <h3>{liveServer?.installMessage ?? 'Preparing your server'}</h3>
                  <p>
                    {module?.install.type === 'manual'
                      ? 'Preparing the folder and configuration. Server files are added manually afterwards.'
                      : `Downloading ${module?.name ?? 'server'} files. This is a one-time setup.`}
                  </p>
                  <div className="row" style={{ marginTop: 10 }}>
                    <StatusLabel status={liveServer?.status ?? 'installing'} />
                    {module?.install.estimatedSizeMB && (
                      <span className="text-xs dim">about {formatMB(module.install.estimatedSizeMB)}</span>
                    )}
                  </div>

                  <div className="install-log">
                    {(installs[createdId ?? ''] ?? []).map((entry, index) => (
                      <div key={index} className={entry.progress >= 100 ? 'ok' : 'active'}>
                        <span className="dim">[{String(entry.progress).padStart(3, ' ')}%]</span> {entry.message}
                        {entry.detail ? <span className="dim"> — {entry.detail}</span> : null}
                      </div>
                    ))}
                    {!(installs[createdId ?? ''] ?? []).length && (
                      <div className="dim">Waiting for the installer to report progress…</div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="wizard-foot">
          <div className="left">
            {step === 1 && (
              <>
                <Gamepad2 size={12} /> {modules.length} game modules installed
              </>
            )}
            {step === 2 && (
              <>
                <HardDrive size={12} /> {formatMB(memoryMB)} RAM · {maxPlayers} slots
              </>
            )}
            {step === 3 && !done && (
              <>
                <Download size={12} /> You can close this — installs keep running
              </>
            )}
            {step === 3 && done && (
              <>
                <Sparkles size={12} /> HOST. PLAY. SCALE.
              </>
            )}
          </div>

          {step === 1 && (
            <>
              {!embedded && (
                <Button variant="ghost" onClick={close}>
                  Cancel
                </Button>
              )}
              <Button variant="primary" onClick={() => setStep(2)} disabled={!module}>
                Continue <ArrowRight />
              </Button>
            </>
          )}

          {step === 2 && (
            <>
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ArrowLeft /> Back
              </Button>
              <Button variant="primary" onClick={() => void beginInstall()} loading={installing}>
                Create server <ArrowRight />
              </Button>
            </>
          )}

          {step === 3 && !done && (
            <>
              <Button variant="ghost" onClick={close}>
                {installing ? 'Run in background' : 'Close'}
              </Button>
            </>
          )}

          {step === 3 && done && liveServer && (
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setCreateOpen(false)
                  navigate('/')
                }}
              >
                Dashboard
              </Button>
              <Button variant="primary" onClick={() => finish(liveServer.id)}>
                Open server <ChevronRight />
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )

  if (embedded) return content

  return (
    <Modal open={open} onClose={close} size="xl" bodyClassName="flush" className="create-modal">
      {content}
    </Modal>
  )
}
