import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Grid3X3, List, Plus, Search, Server as ServerIcon, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import type { ServerInstance } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { ServerCard } from '../components/ServerCard'
import { GameArt } from '../components/GameArt'
import { Button, EmptyState, Modal, StatusLabel, Switch } from '../components/ui'
import { displayVersion, formatDuration, pct } from '../lib/format'

export function Servers() {
  const servers = useAppStore((state) => state.servers)
  const removeServer = useAppStore((state) => state.removeServer)
  const pushToast = useAppStore((state) => state.pushToast)
  const setCreateOpen = useAppStore((state) => state.setCreateOpen)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState<'default' | 'name' | 'players' | 'cpu'>('default')
  const [deleting, setDeleting] = useState<ServerInstance | null>(null)
  const [deleteFiles, setDeleteFiles] = useState(false)
  const [busy, setBusy] = useState(false)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const list = servers.filter((server) => {
      const matchesQuery =
        !needle || `${server.name} ${server.gameName} ${server.version}`.toLowerCase().includes(needle)
      const matchesStatus =
        status === 'all' ||
        (status === 'offline'
          ? server.status === 'offline' || server.status === 'crashed'
          : server.status === status)
      return matchesQuery && matchesStatus
    })
    if (sort === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name))
    if (sort === 'players') return [...list].sort((a, b) => b.players.length - a.players.length)
    if (sort === 'cpu') return [...list].sort((a, b) => b.cpu - a.cpu)
    return list
  }, [servers, query, status, sort])

  const confirmDelete = async (): Promise<void> => {
    if (!deleting) return
    setBusy(true)
    try {
      await removeServer(deleting.id, deleteFiles)
      pushToast('success', 'Server removed', `${deleting.name} was removed from HostHive.`)
      setDeleting(null)
      setDeleteFiles(false)
    } catch (err) {
      pushToast('error', 'Could not remove server', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Your servers</h2>
          <p>{servers.length} worlds · {servers.filter((server) => server.status === 'online').length} online right now</p>
        </div>
        <div className="toolbar">
          <div className="input-wrap">
            <Search />
            <input className="input" placeholder="Search servers…" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <select className="toolbar-select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All status</option>
            <option value="online">Online</option>
            <option value="starting">Starting</option>
            <option value="offline">Offline</option>
          </select>
          <select className="toolbar-select" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
            <option value="default">Default order</option>
            <option value="name">Name</option>
            <option value="players">Players</option>
            <option value="cpu">CPU</option>
          </select>
          <div className="segmented">
            <button className={clsx(view === 'grid' && 'active')} onClick={() => setView('grid')} aria-label="Grid view">
              <Grid3X3 />
            </button>
            <button className={clsx(view === 'list' && 'active')} onClick={() => setView('list')} aria-label="List view">
              <List />
            </button>
          </div>
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus /> New server
          </Button>
        </div>
      </div>

      {servers.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ServerIcon size={32} />}
            title="No servers yet"
            description="Spin up a Minecraft world, a CS2 lobby or a Valheim adventure. HostHive takes care of the boring parts."
            actions={
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                <Plus /> Create your first server
              </Button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Search size={26} />}
            title="No servers match"
            description="Try a different search term or status filter."
            actions={<Button onClick={() => { setQuery(''); setStatus('all') }}>Clear filters</Button>}
          />
        </div>
      ) : view === 'grid' ? (
        <div className="grid grid-servers">
          {filtered.map((server) => (
            <ServerCard key={server.id} server={server} onDelete={setDeleting} />
          ))}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Server</th>
                <th>Status</th>
                <th>Players</th>
                <th>CPU</th>
                <th>RAM</th>
                <th>Uptime</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((server) => (
                <tr key={server.id}>
                  <td>
                    <Link to={`/servers/${server.id}`} className="server-table-name">
                      <div className="art">
                        <GameArt style={server.gameArt} />
                      </div>
                      <div>
                        <h4>{server.name}</h4>
                        <p>{displayVersion(server.version)} · {server.gameName}</p>
                      </div>
                    </Link>
                  </td>
                  <td><StatusLabel status={server.status} /></td>
                  <td className="mono text-sm">{server.players.length}/{server.maxPlayers}</td>
                  <td className="mono text-sm">{server.status === 'offline' ? '—' : `${server.cpu}%`}</td>
                  <td className="mono text-sm">{server.status === 'offline' ? '—' : `${pct(server.ramMB, server.memoryMB)}%`}</td>
                  <td className="text-sm muted">{server.status === 'offline' ? '—' : formatDuration(server.uptimeSec)}</td>
                  <td className="actions">
                    <Button size="xs" onClick={() => (window.location.hash = `#/servers/${server.id}`)}>Manage</Button>
                    <button className="icon-btn sm" style={{ marginLeft: 6 }} onClick={() => setDeleting(server)} aria-label="Delete server">
                      <Trash2 />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete ${deleting?.name ?? 'server'}?`}
        description="This removes the server from HostHive. You can optionally delete its files and backups too."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" onClick={() => void confirmDelete()} loading={busy}>
              Delete server
            </Button>
          </>
        }
      >
        <div className="row-between" style={{ padding: '4px 0' }}>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 550 }}>Delete server files</div>
            <div className="text-xs dim" style={{ marginTop: 2 }}>
              Removes the world, configs and backups from disk. This cannot be undone.
            </div>
          </div>
          <Switch checked={deleteFiles} onChange={setDeleteFiles} />
        </div>
      </Modal>
    </div>
  )
}
