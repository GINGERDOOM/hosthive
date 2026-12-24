import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  Boxes,
  Download,
  FolderPlus,
  Gamepad2,
  HardDrive,
  Plus,
  Search,
  ShieldCheck,
  Users
} from 'lucide-react'
import type { GameModule } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'
import { formatMB } from '../lib/format'
import { GameArt } from '../components/GameArt'
import { Button, EmptyState, Modal } from '../components/ui'

const GENRES = ['All', 'Survival', 'Sandbox', 'FPS', 'Co-op', 'Automation', 'Open World']

function installLabel(module: GameModule): string {
  if (module.install.type === 'steamcmd') return 'SteamCMD'
  if (module.install.type === 'minecraft') return 'Official download'
  if (module.install.type === 'manual') return 'Manual setup'
  return 'Built in'
}

export function GameLibrary() {
  const modules = useAppStore((state) => state.modules)
  const servers = useAppStore((state) => state.servers)
  const openCreate = useAppStore((state) => state.openCreate)
  const refreshModules = useAppStore((state) => state.refreshModules)
  const pushToast = useAppStore((state) => state.pushToast)
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('All')
  const [selected, setSelected] = useState<GameModule | null>(null)
  const [adding, setAdding] = useState(false)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return modules.filter((module) => {
      const matchesGenre =
        genre === 'All' ||
        (genre === 'Co-op'
          ? module.genres.some((entry) => /co-op|multiplayer/i.test(entry))
          : module.genres.some((entry) => entry.toLowerCase() === genre.toLowerCase()))
      const matchesQuery = !needle || `${module.name} ${module.tagline} ${module.developer}`.toLowerCase().includes(needle)
      return matchesGenre && matchesQuery
    })
  }, [modules, query, genre])

  const addModule = async (): Promise<void> => {
    setAdding(true)
    try {
      const added = await api.modules.installFromFolder()
      if (added) {
        await refreshModules()
        pushToast('success', 'Module added', `${added.name} is now in your library.`)
      }
    } catch (err) {
      pushToast('error', 'Could not add module', err instanceof Error ? err.message : String(err))
    } finally {
      setAdding(false)
    }
  }

  const countFor = (moduleId: string): number => servers.filter((server) => server.gameId === moduleId).length

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Game Library</h2>
          <p>{modules.length} modules · community modules are plain JSON, no code execution.</p>
        </div>
        <div className="toolbar">
          <div className="input-wrap">
            <Search />
            <input className="input" placeholder="Search games…" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <Button variant="soft" onClick={() => void addModule()} loading={adding}>
            <FolderPlus /> Add module
          </Button>
        </div>
      </div>

      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 18 }}>
        {GENRES.map((entry) => (
          <button key={entry} className={`chip ${genre === entry ? 'active' : ''}`} onClick={() => setGenre(entry)}>
            {entry}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Gamepad2 size={30} />}
            title="No games match"
            description="Try another search, or add a community module by pointing HostHive at a folder containing a manifest.json."
            actions={
              <Button variant="soft" onClick={() => void addModule()} loading={adding}>
                <FolderPlus /> Add a module
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cards">
          {filtered.map((module) => {
            const count = countFor(module.id)
            return (
              <article
                key={module.id}
                className="game-card"
                onClick={() => setSelected(module)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') setSelected(module)
                }}
              >
                <div className="game-card-art">
                  <GameArt style={module.art} />
                  {module.featured && <span className="badge game-card-badge">Featured</span>}
                  {module.source === 'community' && <span className="badge game-card-badge" style={{ left: 'auto', right: 10 }}>Community</span>}
                  <div className="game-card-title">
                    <h3>{module.name}</h3>
                    <span>v{module.moduleVersion}</span>
                  </div>
                </div>
                <div className="game-card-body">
                  <p className="game-card-tagline">{module.tagline}</p>
                  <div className="game-card-meta">
                    <span><Users size={10} /> {module.maxPlayers} players</span>
                    <span><HardDrive size={10} /> {module.install.estimatedSizeMB ? formatMB(module.install.estimatedSizeMB) : 'Varies'}</span>
                  </div>
                  <div className="game-card-foot">
                    <span className="install-kind"><Download size={11} /> {installLabel(module)}</span>
                    {count > 0 ? (
                      <span className="badge badge-green">{count} server{count === 1 ? '' : 's'}</span>
                    ) : (
                      <button
                        className="btn btn-xs btn-soft"
                        onClick={(event) => {
                          event.stopPropagation()
                          openCreate(module.id)
                        }}
                      >
                        <Plus /> Create
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <div className="callout info" style={{ marginTop: 18 }}>
        <Boxes />
        <div>
          <strong>Make any game a HostHive game.</strong> A module declares how to download, configure and launch a
          server. Read <span className="mono">docs/game-modules.md</span> and copy the template in{' '}
          <span className="mono">games/_template</span> to get started.
        </div>
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        size="md"
        title={selected?.name}
        description={selected ? `${selected.developer} · ${selected.genres.join(' · ')}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>Close</Button>
            {selected?.website && (
              <Button variant="ghost" onClick={() => void api.system.openExternal(selected.website!)}>
                <ArrowUpRight /> Website
              </Button>
            )}
            <Button
              variant="primary"
              onClick={() => {
                if (selected) {
                  const id = selected.id
                  setSelected(null)
                  openCreate(id)
                }
              }}
            >
              <Plus /> Create server
            </Button>
          </>
        }
      >
        {selected && (
          <>
            <div style={{ height: 160, borderRadius: 12, overflow: 'hidden', marginBottom: 16 }}>
              <GameArt style={selected.art} />
            </div>
            <p className="text-sm muted" style={{ lineHeight: 1.7 }}>{selected.description}</p>

            <div className="grid grid-2" style={{ marginTop: 16 }}>
              <div className="card-inset pad" style={{ padding: 12 }}>
                <div className="text-xs dim">Download</div>
                <div style={{ fontSize: 12, fontWeight: 550, marginTop: 3 }}>{installLabel(selected)}</div>
                <div className="text-xs dim" style={{ marginTop: 4, lineHeight: 1.5 }}>{selected.install.note ?? 'Managed automatically.'}</div>
              </div>
              <div className="card-inset pad" style={{ padding: 12 }}>
                <div className="text-xs dim">Server</div>
                <div style={{ fontSize: 12, fontWeight: 550, marginTop: 3 }}>{selected.protocol.toUpperCase()} · port {selected.defaultPort}</div>
                <div className="text-xs dim" style={{ marginTop: 4 }}>{selected.maxPlayers} players · about {selected.install.estimatedSizeMB ? formatMB(selected.install.estimatedSizeMB) : 'unknown size'}</div>
              </div>
            </div>

            <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 14 }}>
              {selected.supports.whitelist && <span className="badge badge-green"><ShieldCheck size={10} /> Whitelist</span>}
              {selected.supports.bans && <span className="badge">Bans</span>}
              {selected.supports.rcon && <span className="badge">RCON</span>}
              {selected.supports.workshop && <span className="badge badge-purple">{selected.supports.workshop}</span>}
              {selected.versions?.length ? <span className="badge">{selected.versions.length} versions</span> : null}
            </div>

            {selected.docsUrl && (
              <button
                className="btn btn-ghost btn-sm"
                style={{ marginTop: 14, paddingLeft: 0 }}
                onClick={() => void api.system.openExternal(selected.docsUrl!)}
              >
                Server documentation <ArrowUpRight size={12} />
              </button>
            )}
          </>
        )}
      </Modal>
    </div>
  )
}
