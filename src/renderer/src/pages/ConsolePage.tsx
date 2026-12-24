import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Terminal } from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../store/useAppStore'
import { ConsoleView } from '../components/ConsoleView'
import { GameArt } from '../components/GameArt'
import { EmptyState, StatusDot } from '../components/ui'

export function ConsolePage() {
  const servers = useAppStore((state) => state.servers)
  const logs = useAppStore((state) => state.logs)
  const loadLogs = useAppStore((state) => state.loadLogs)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const selectedId = params.get('server') ?? servers.find((server) => server.status === 'online')?.id ?? servers[0]?.id
  const selected = servers.find((server) => server.id === selectedId)

  useEffect(() => {
    if (selected) void loadLogs(selected.id)
  }, [selected?.id, loadLogs])

  if (!servers.length) {
    return (
      <div className="page">
        <div className="card">
          <EmptyState
            icon={<Terminal size={30} />}
            title="No consoles yet"
            description="Create a server first. Its live console, chat and command input will appear here."
          />
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <div style={{ display: 'grid', gridTemplateColumns: '250px minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
        <div className="col" style={{ gap: 6 }}>
          <div className="sidebar-label" style={{ padding: '0 8px 6px' }}>Choose a server</div>
          {servers.map((server) => (
            <button
              key={server.id}
              className={clsx('server-mini', selected?.id === server.id && 'active')}
              style={{ minHeight: 48, padding: '8px 9px' }}
              onClick={() => setParams({ server: server.id }, { replace: true })}
            >
              <div className="server-mini-art" style={{ width: 32, height: 32 }}>
                <GameArt style={server.gameArt} />
              </div>
              <div className="server-mini-text">
                <div className="server-mini-name">
                  <span>{server.name}</span>
                  <StatusDot status={server.status} />
                </div>
                <div className="server-mini-meta">{server.gameName} · {server.players.length}/{server.maxPlayers}</div>
              </div>
            </button>
          ))}
          <button className="btn btn-sm btn-ghost" style={{ marginTop: 8 }} onClick={() => selected && navigate(`/servers/${selected.id}?tab=console`)}>
            Open full server page
          </button>
        </div>

        {selected ? (
          <ConsoleView server={selected} lines={logs[selected.id] ?? []} height="calc(100vh - 235px)" />
        ) : (
          <div className="card">
            <EmptyState icon={<Terminal size={28} />} title="Pick a server" description="Select a server on the left to see its console." />
          </div>
        )}
      </div>
    </div>
  )
}
