import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FolderOpen } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { FileBrowser } from '../components/FileBrowser'
import { EmptyState } from '../components/ui'

export function FilesPage() {
  const servers = useAppStore((state) => state.servers)
  const [params, setParams] = useSearchParams()
  const [serverId, setServerId] = useState(params.get('server') ?? servers[0]?.id ?? '')
  const server = servers.find((entry) => entry.id === serverId) ?? servers[0]

  if (!servers.length) {
    return (
      <div className="page">
        <div className="card">
          <EmptyState
            icon={<FolderOpen size={30} />}
            title="No files to browse yet"
            description="Create a server and its world, configs, mods and logs will be one click away."
          />
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="row-between" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 8 }}>
          <span className="text-xs dim">Server</span>
          <select
            className="toolbar-select"
            value={server?.id}
            onChange={(event) => {
              setServerId(event.target.value)
              setParams({ server: event.target.value }, { replace: true })
            }}
          >
            {servers.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.name}</option>
            ))}
          </select>
          {server && <span className="badge">{server.gameName}</span>}
        </div>
        <span className="text-xs dim">Tip: double-click a folder to step inside. Ctrl/⌘ + S saves the open file.</span>
      </div>
      {server && <FileBrowser key={server.id} server={server} height="calc(100vh - 235px)" />}
    </div>
  )
}
