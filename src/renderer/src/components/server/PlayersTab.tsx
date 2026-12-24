import { useEffect, useState } from 'react'
import { Ban, RefreshCw, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react'
import type { ServerInstance } from '@shared/types'
import { useAppStore } from '../../store/useAppStore'
import { api } from '../../lib/bridge'
import { shortRelative } from '../../lib/format'
import { Button, ConfirmDialog, EmptyState, StatusLabel } from '../ui'

export function PlayersTab({ server }: { server: ServerInstance }) {
  const modules = useAppStore((state) => state.modules)
  const pushToast = useAppStore((state) => state.pushToast)
  const [bans, setBans] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmBan, setConfirmBan] = useState<string | null>(null)
  const [whitelistName, setWhitelistName] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const module = modules.find((entry) => entry.id === server.gameId)
  const online = server.status === 'online' || server.status === 'starting'
  const canKick = Boolean(module?.adminCommands?.kick)
  const canBan = Boolean(module?.adminCommands?.ban)

  useEffect(() => {
    let active = true
    api.servers
      .bans(server.id)
      .then((list) => {
        if (active) setBans(list)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [server.id])

  const refresh = async (): Promise<void> => {
    setRefreshing(true)
    try {
      await api.servers.players(server.id)
    } catch (err) {
      pushToast('error', 'Could not query players', err instanceof Error ? err.message : String(err))
    } finally {
      setTimeout(() => setRefreshing(false), 900)
    }
  }

  const kick = async (player: string): Promise<void> => {
    setBusy(player)
    try {
      await api.servers.kick(server.id, player)
      pushToast('success', 'Player kicked', `${player} was removed.`)
    } catch (err) {
      pushToast('error', 'Kick failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const ban = async (player: string): Promise<void> => {
    setBusy(player)
    try {
      await api.servers.ban(server.id, player)
      setBans((current) => [...current, player])
      pushToast('success', 'Player banned', `${player} can no longer join.`)
    } catch (err) {
      pushToast('error', 'Ban failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
      setConfirmBan(null)
    }
  }

  const unban = async (player: string): Promise<void> => {
    setBusy(player)
    try {
      await api.servers.unban(server.id, player)
      setBans((current) => current.filter((entry) => entry !== player))
      pushToast('success', 'Player unbanned', `${player} can join again.`)
    } catch (err) {
      pushToast('error', 'Unban failed', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const whitelist = async (): Promise<void> => {
    const name = whitelistName.trim()
    if (!name) return
    const template = module?.adminCommands?.whitelist ?? 'whitelist add {player}'
    try {
      await api.servers.command(server.id, template.replace('{player}', name))
      setWhitelistName('')
      pushToast('success', 'Added to whitelist', `${name} can now join when the whitelist is on.`)
    } catch (err) {
      pushToast('error', 'Could not update whitelist', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 15 }}>Connected players</h2>
          <p className="text-xs muted" style={{ marginTop: 2 }}>
            {online ? `${server.players.length} of ${server.maxPlayers} slots in use` : 'Server is offline'}
          </p>
        </div>
        <div className="row">
          <StatusLabel status={server.status} />
          <Button size="sm" variant="ghost" onClick={() => void refresh()} loading={refreshing} disabled={!online}>
            <RefreshCw /> Refresh
          </Button>
        </div>
      </div>

      <div className="card">
        {server.players.length === 0 ? (
          <EmptyState
            icon={<Users size={30} />}
            title={online ? 'No players yet' : 'Nobody can join right now'}
            description={
              online
                ? `Share ${server.address} with your friends. This list updates the moment someone joins.`
                : 'Start the server and share the address. Connected players will appear here automatically.'
            }
          />
        ) : (
          <div className="list-stack">
            {server.players.map((player) => (
              <div className="list-row" key={player.id}>
                <div className="avatar-sm">{(player.name[0] ?? '?').toUpperCase()}</div>
                <div className="list-row-main">
                  <div className="list-row-title">
                    {player.name}
                    <span className="player-dot" />
                  </div>
                  <div className="list-row-sub">
                    Joined {shortRelative(player.joinedAt)}
                    {player.ping !== undefined && (
                      <>
                        <span className="dot-sep" />
                        {player.ping} ms
                      </>
                    )}
                  </div>
                </div>
                <div className="list-row-actions">
                  {canKick && (
                    <Button size="xs" variant="ghost" onClick={() => void kick(player.name)} loading={busy === player.name}>
                      <UserMinus /> Kick
                    </Button>
                  )}
                  {canBan && (
                    <Button size="xs" variant="danger" onClick={() => setConfirmBan(player.name)} disabled={busy === player.name}>
                      <Ban /> Ban
                    </Button>
                  )}
                  {!canKick && !canBan && <span className="text-xs dim">Use the console</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-2" style={{ marginTop: 14 }}>
        <section className="card">
          <div className="card-head">
            <div>
              <h3>Banned players</h3>
              <p>Stored by HostHive and the game server</p>
            </div>
            <span className="badge">{bans.length}</span>
          </div>
          <div className="card-body" style={{ paddingTop: 4 }}>
            {bans.length === 0 && <div className="text-xs dim" style={{ padding: '8px 0' }}>No bans. Be nice to each other.</div>}
            {bans.map((player) => (
              <div className="list-row" key={player} style={{ paddingLeft: 0, paddingRight: 0 }}>
                <div className="avatar-sm" style={{ color: 'var(--red)' }}>{(player[0] ?? '?').toUpperCase()}</div>
                <div className="list-row-main">
                  <div className="list-row-title">{player}</div>
                  <div className="list-row-sub">Banned from this server</div>
                </div>
                <Button size="xs" variant="ghost" onClick={() => void unban(player)} loading={busy === player}>
                  Unban
                </Button>
              </div>
            ))}
          </div>
        </section>

        {module?.supports.whitelist ? (
          <section className="card">
            <div className="card-head">
              <div>
                <h3>Whitelist</h3>
                <p>Add a player without editing JSON</p>
              </div>
              <ShieldCheck size={16} className="muted" />
            </div>
            <div className="card-body">
              <p className="text-xs muted" style={{ lineHeight: 1.6, marginBottom: 12 }}>
                Run <span className="mono amber">whitelist on</span> in the console to enforce it. Players you add here are
                sent straight to the server.
              </p>
              <div className="row" style={{ gap: 8 }}>
                <input
                  className="input"
                  placeholder="Player name"
                  value={whitelistName}
                  onChange={(event) => setWhitelistName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void whitelist()
                  }}
                  disabled={!online}
                />
                <Button variant="soft" onClick={() => void whitelist()} disabled={!online || !whitelistName.trim()}>
                  <UserPlus /> Add
                </Button>
              </div>
              {!online && <div className="field-help" style={{ marginTop: 8 }}>Start the server to change the whitelist.</div>}
            </div>
          </section>
        ) : (
          <section className="card">
            <div className="card-head">
              <div>
                <h3>Moderation</h3>
                <p>What this game supports</p>
              </div>
            </div>
            <div className="card-body">
              <dl className="info-list">
                <div className="info-row"><dt>Kick</dt><dd>{module?.adminCommands?.kick ? 'Supported' : 'Best effort'}</dd></div>
                <div className="info-row"><dt>Ban</dt><dd>{module?.supports.bans ? 'Supported' : 'Not available'}</dd></div>
                <div className="info-row"><dt>Whitelist</dt><dd>{module?.supports.whitelist ? 'Supported' : 'Not available'}</dd></div>
              </dl>
            </div>
          </section>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmBan)}
        onClose={() => setConfirmBan(null)}
        onConfirm={() => confirmBan && void ban(confirmBan)}
        title={`Ban ${confirmBan ?? 'player'}?`}
        message={
          <>
            <strong>{confirmBan}</strong> will be disconnected and blocked from rejoining {server.name}. You can undo this
            from the banned list.
          </>
        }
        confirmLabel="Ban player"
        danger
        busy={busy === confirmBan}
      />
    </>
  )
}
