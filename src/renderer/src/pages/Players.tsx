import { useEffect, useMemo, useState } from 'react'
import { Ban, Search, ShieldCheck, UserMinus, Users } from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'
import { shortRelative } from '../lib/format'
import { GameArt } from '../components/GameArt'
import { Button, ConfirmDialog, EmptyState, StatusDot } from '../components/ui'

interface BanEntry {
  serverId: string
  serverName: string
  player: string
}

export function Players() {
  const servers = useAppStore((state) => state.servers)
  const modules = useAppStore((state) => state.modules)
  const pushToast = useAppStore((state) => state.pushToast)
  const [query, setQuery] = useState('')
  const [serverFilter, setServerFilter] = useState('all')
  const [tab, setTab] = useState<'online' | 'banned'>('online')
  const [bans, setBans] = useState<BanEntry[]>([])
  const [confirmBan, setConfirmBan] = useState<{ serverId: string; serverName: string; player: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void Promise.all(
      servers.map(async (server) => {
        try {
          const list = await api.servers.bans(server.id)
          return list.map((player) => ({ serverId: server.id, serverName: server.name, player }))
        } catch {
          return []
        }
      })
    ).then((groups) => {
      if (active) setBans(groups.flat())
    })
    return () => {
      active = false
    }
  }, [servers.length])

  const rows = useMemo(
    () =>
      servers
        .flatMap((server) =>
          server.players
            .filter((player) => player.online)
            .map((player) => ({ player, server }))
        )
        .sort((a, b) => b.player.joinedAt - a.player.joinedAt),
    [servers]
  )

  const filtered = rows.filter(({ player, server }) => {
    if (serverFilter !== 'all' && server.id !== serverFilter) return false
    return !query.trim() || player.name.toLowerCase().includes(query.trim().toLowerCase())
  })

  const totalSlots = servers.reduce((sum, server) => sum + server.maxPlayers, 0)
  const onlineServers = servers.filter((server) => server.status === 'online').length

  const kick = async (serverId: string, player: string): Promise<void> => {
    setBusy(player)
    try {
      await api.servers.kick(serverId, player)
      pushToast('success', 'Player kicked', player)
    } catch (err) {
      pushToast('error', 'Kick failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const ban = async (): Promise<void> => {
    if (!confirmBan) return
    setBusy(confirmBan.player)
    try {
      await api.servers.ban(confirmBan.serverId, confirmBan.player)
      setBans((current) => [...current, { serverId: confirmBan.serverId, serverName: confirmBan.serverName, player: confirmBan.player }])
      pushToast('success', 'Player banned', `${confirmBan.player} can no longer join ${confirmBan.serverName}.`)
    } catch (err) {
      pushToast('error', 'Ban failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
      setConfirmBan(null)
    }
  }

  const unban = async (entry: BanEntry): Promise<void> => {
    setBusy(entry.player)
    try {
      await api.servers.unban(entry.serverId, entry.player)
      setBans((current) => current.filter((item) => !(item.serverId === entry.serverId && item.player === entry.player)))
      pushToast('success', 'Player unbanned', entry.player)
    } catch (err) {
      pushToast('error', 'Unban failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="page">
      <div className="metric-mini-grid">
        <div className="metric-mini">
          <div className="metric-mini-label"><Users /> Online now</div>
          <div className="metric-mini-value">{rows.length}</div>
          <div className="metric-mini-sub">Across all servers</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label"><ShieldCheck /> Capacity</div>
          <div className="metric-mini-value">{totalSlots}</div>
          <div className="metric-mini-sub">Total player slots</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label"><StatusDot status="online" /> Servers</div>
          <div className="metric-mini-value">{onlineServers}</div>
          <div className="metric-mini-sub">Online right now</div>
        </div>
        <div className="metric-mini">
          <div className="metric-mini-label"><Ban /> Bans</div>
          <div className="metric-mini-value">{bans.length}</div>
          <div className="metric-mini-sub">Across the hive</div>
        </div>
      </div>

      <div className="page-head" style={{ marginTop: 20 }}>
        <div>
          <h2>Players</h2>
          <p>Moderate everyone from one place.</p>
        </div>
        <div className="toolbar">
          <div className="input-wrap">
            <Search />
            <input className="input" placeholder="Search players…" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <select className="toolbar-select" value={serverFilter} onChange={(event) => setServerFilter(event.target.value)}>
            <option value="all">All servers</option>
            {servers.map((server) => (
              <option key={server.id} value={server.id}>{server.name}</option>
            ))}
          </select>
          <div className="segmented">
            <button className={clsx(tab === 'online' && 'active')} onClick={() => setTab('online')}>Online</button>
            <button className={clsx(tab === 'banned' && 'active')} onClick={() => setTab('banned')}>Banned</button>
          </div>
        </div>
      </div>

      {tab === 'online' ? (
        <div className="card">
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Users size={30} />}
              title={rows.length ? 'No one matches' : 'The hive is quiet'}
              description={
                rows.length
                  ? 'Try another name or server. Players show up here the moment they connect.'
                  : 'Start a server and share its address. Connected players will appear here automatically.'
              }
              actions={<Button onClick={() => { setQuery(''); setServerFilter('all') }}>Clear filters</Button>}
            />
          ) : (
            <div className="table-wrap" style={{ border: 0 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th>Server</th>
                    <th>Joined</th>
                    <th>Ping</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(({ player, server }) => {
                    const mod = modules.find((entry) => entry.id === server.gameId)
                    return (
                    <tr key={`${server.id}-${player.id}`}>
                      <td>
                        <div className="row">
                          <div className="avatar-sm">{(player.name[0] ?? '?').toUpperCase()}</div>
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 550 }}>{player.name}</div>
                            <div className="text-xs dim">{player.online ? 'Online' : 'Offline'}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="row" style={{ gap: 7 }}>
                          <div style={{ width: 22, height: 22, borderRadius: 5, overflow: 'hidden' }}>
                            <GameArt style={server.gameArt} />
                          </div>
                          <span>{server.name}</span>
                        </div>
                      </td>
                      <td className="text-sm muted">{shortRelative(player.joinedAt)}</td>
                      <td className="mono text-sm">{player.ping ? `${player.ping} ms` : '—'}</td>
                      <td className="actions">
                        {mod?.adminCommands?.kick && (
                          <Button size="xs" variant="ghost" onClick={() => void kick(server.id, player.name)} loading={busy === player.name}>
                            <UserMinus /> Kick
                          </Button>
                        )}
                        {mod?.adminCommands?.ban && (
                          <Button
                            size="xs"
                            variant="danger"
                            onClick={() => setConfirmBan({ serverId: server.id, serverName: server.name, player: player.name })}
                          >
                            <Ban /> Ban
                          </Button>
                        )}
                        {!mod?.adminCommands?.kick && !mod?.adminCommands?.ban && (
                          <span className="text-xs dim">Console only</span>
                        )}
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          {bans.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={30} />}
              title="No bans across the hive"
              description="Bans you issue from a server's Players tab show up here with an easy undo."
            />
          ) : (
            <div className="list-stack">
              {bans.map((entry) => (
                <div className="list-row" key={`${entry.serverId}-${entry.player}`}>
                  <div className="avatar-sm" style={{ color: 'var(--red)' }}>{(entry.player[0] ?? '?').toUpperCase()}</div>
                  <div className="list-row-main">
                    <div className="list-row-title">{entry.player}</div>
                    <div className="list-row-sub">Banned from {entry.serverName}</div>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => void unban(entry)} loading={busy === entry.player}>
                    Unban
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmBan)}
        onClose={() => setConfirmBan(null)}
        onConfirm={() => void ban()}
        title={`Ban ${confirmBan?.player ?? 'player'}?`}
        message={
          <>
            <strong>{confirmBan?.player}</strong> will be disconnected from {confirmBan?.serverName} and blocked from
            rejoining. You can undo this in the Banned tab.
          </>
        }
        confirmLabel="Ban player"
        danger
        busy={busy === confirmBan?.player}
      />
    </div>
  )
}
