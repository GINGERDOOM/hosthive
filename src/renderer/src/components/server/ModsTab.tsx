import { useMemo } from 'react'
import { Boxes, FolderOpen, HardDrive, Info, Package, Puzzle, Wrench } from 'lucide-react'
import type { ServerInstance } from '@shared/types'
import { useAppStore } from '../../store/useAppStore'
import { api } from '../../lib/bridge'
import { Button } from '../ui'

const FOLDERS: Record<string, string[]> = {
  minecraft: ['world/datapacks', 'config', 'mods'],
  valheim: ['BepInEx/plugins', 'BepInEx/config'],
  cs2: ['game/csgo/addons', 'game/csgo/maps/workshop'],
  rust: ['oxide/plugins', 'oxide/config'],
  ark: ['ShooterGame/Saved/Mods'],
  'project-zomboid': ['mods', 'Workshop'],
  '7-days-to-die': ['Mods'],
  tf2: ['tf/addons', 'tf/custom'],
  'garrys-mod': ['garrysmod/addons'],
  satisfactory: ['FactoryGame/Mods'],
  enshrouded: ['mods'],
  palworld: ['Pal/Content/Paks/~mods']
}

export function ModsTab({ server, onOpenFiles }: { server: ServerInstance; onOpenFiles: (path?: string) => void }) {
  const modules = useAppStore((state) => state.modules)
  const pushToast = useAppStore((state) => state.pushToast)
  const module = modules.find((entry) => entry.id === server.gameId)
  const folders = useMemo(() => FOLDERS[server.gameId] ?? [], [server.gameId])

  const openFolder = (path: string): void => {
    onOpenFiles(path)
  }

  const showOnDisk = async (path: string): Promise<void> => {
    const full = `${server.installPath.replace(/[\\/]$/, '')}/${path}`
    try {
      await api.system.showItemInFolder(full)
    } catch {
      pushToast('info', 'Folder path', full)
    }
  }

  return (
    <>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 15 }}>Mods, plugins & add-ons</h2>
          <p className="text-xs muted" style={{ marginTop: 2 }}>
            {module?.supports.workshop ? `${module.supports.workshop} supported` : 'Managed by the game server'}
          </p>
        </div>
        <Button variant="soft" onClick={() => onOpenFiles()}>
          <FolderOpen /> Browse files
        </Button>
      </div>

      <div className="grid grid-2" style={{ marginBottom: 14 }}>
        <section className="card">
          <div className="card-head">
            <div>
              <h3>Where mods live</h3>
              <p>HostHive opens straight into the right folder</p>
            </div>
            <Puzzle size={16} className="muted" />
          </div>
          <div className="card-body" style={{ paddingTop: 4 }}>
            {folders.length === 0 && (
              <div className="text-xs muted" style={{ padding: '10px 0' }}>
                This game doesn't expose a standard mod folder. Check the game's documentation or use the Files tab.
              </div>
            )}
            {folders.map((folder) => (
              <div className="list-row" key={folder} style={{ paddingLeft: 0, paddingRight: 0 }}>
                <div className="activity-icon" data-kind="backup">
                  <Package />
                </div>
                <div className="list-row-main">
                  <div className="list-row-title mono" style={{ fontSize: 11.5 }}>{folder}</div>
                  <div className="list-row-sub">Drop files here, then restart the server</div>
                </div>
                <Button size="xs" variant="ghost" onClick={() => openFolder(folder)}>
                  Browse
                </Button>
                <Button size="xs" variant="ghost" onClick={() => void showOnDisk(folder)}>
                  Reveal
                </Button>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h3>Before you add anything</h3>
              <p>A safe workflow for modded servers</p>
            </div>
            <Wrench size={16} className="muted" />
          </div>
          <div className="card-body">
            <ol style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, lineHeight: 1.9, color: 'var(--muted)' }}>
              <li>Stop the server from the header.</li>
              <li>Press <strong>Backup now</strong> on the Backups tab.</li>
              <li>Copy the mod files into the correct folder.</li>
              <li>Start the server and watch the console for load errors.</li>
            </ol>
            <div className="callout warn" style={{ marginTop: 14 }}>
              <Info />
              <div>
                Mods are executed by the game server. Only install things you trust, and check that the mod version
                matches <span className="mono">{server.version}</span>.
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h3>{module?.supports.workshop ? module.supports.workshop : 'Game-specific notes'}</h3>
            <p>{module?.name}</p>
          </div>
          <Boxes size={16} className="muted" />
        </div>
        <div className="card-body">
          {server.gameId === 'minecraft' ? (
            <div className="grid grid-2">
              <div>
                <h4 style={{ fontSize: 12.5, marginBottom: 6 }}>Data packs</h4>
                <p className="text-xs muted" style={{ lineHeight: 1.65 }}>
                  Drop <span className="mono">.zip</span> data packs into{' '}
                  <span className="mono">world/datapacks</span> and run <span className="mono">/reload</span> in-game.
                  This module runs the official Mojang server, so data packs work out of the box.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: 12.5, marginBottom: 6 }}>Plugins</h4>
                <p className="text-xs muted" style={{ lineHeight: 1.65 }}>
                  Bukkit/Paper plugins need a Paper server jar. You can replace{' '}
                  <span className="mono">server.jar</span> with a Paper build from{' '}
                  <button
                    className="amber"
                    onClick={() => void api.system.openExternal('https://papermc.io/downloads/paper')}
                    style={{ textDecoration: 'underline' }}
                  >
                    papermc.io
                  </button>{' '}
                  and restart. HostHive will keep using the same folder and config.
                </p>
              </div>
            </div>
          ) : module?.supports.workshop ? (
            <div>
              <p className="text-xs muted" style={{ lineHeight: 1.7, marginBottom: 12 }}>
                Subscribe to items in {module.supports.workshop}, then copy them into the server's workshop folder.
                HostHive does not download workshop content automatically yet — it keeps your server files and updates
                clean.
              </p>
              <div className="row">
                <Button size="sm" variant="soft" onClick={() => onOpenFiles(folders[0])}>
                  <FolderOpen /> Open workshop folder
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void api.system.openExternal(module.website ?? 'https://steamcommunity.com/workshop/')}
                >
                  <HardDrive /> Browse workshop
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs muted" style={{ lineHeight: 1.7 }}>
              {module?.name} doesn't have built-in workshop support in HostHive. Check the game's documentation for mod
              installation, or use the Files tab to place files manually. Back up first — it takes one click.
            </p>
          )}
        </div>
      </div>
    </>
  )
}
