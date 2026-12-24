import { useEffect, useState } from 'react'
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  Network,
  Router,
  Shield,
  ShieldCheck,
  Wifi
} from 'lucide-react'
import type { FirewallGuidance, NetworkInterfaceInfo, PortCheckResult, PortMapping, ServerInstance } from '@shared/types'
import { useAppStore } from '../../store/useAppStore'
import { api } from '../../lib/bridge'
import { Button } from '../ui'

export function NetworkTab({ server }: { server: ServerInstance }) {
  const lanPeers = useAppStore((state) => state.lanPeers)
  const modules = useAppStore((state) => state.modules)
  const pushToast = useAppStore((state) => state.pushToast)
  const module = modules.find((entry) => entry.id === server.gameId)
  const [interfaces, setInterfaces] = useState<NetworkInterfaceInfo[]>([])
  const [firewall, setFirewall] = useState<FirewallGuidance | null>(null)
  const [mappings, setMappings] = useState<PortMapping[]>([])
  const [protocol, setProtocol] = useState<'tcp' | 'udp'>(module?.protocol === 'udp' ? 'udp' : 'tcp')
  const [check, setCheck] = useState<PortCheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [mapping, setMapping] = useState(false)
  const [mappingError, setMappingError] = useState<string | null>(null)

  useEffect(() => {
    void api.system.interfaces().then(setInterfaces).catch(() => {})
    void api.network.firewall().then(setFirewall).catch(() => {})
    void api.network.mappings().then(setMappings).catch(() => {})
  }, [server.id])

  const copy = async (value: string, label = 'Copied'): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value)
      pushToast('success', label, value)
    } catch {
      pushToast('info', label, value)
    }
  }

  const runCheck = async (): Promise<void> => {
    setChecking(true)
    try {
      setCheck(await api.network.checkPort(server.port, protocol))
    } catch (err) {
      pushToast('error', 'Port check failed', err instanceof Error ? err.message : String(err))
    } finally {
      setChecking(false)
    }
  }

  const map = async (): Promise<void> => {
    setMapping(true)
    setMappingError(null)
    try {
      const result = await api.network.map(server.port, protocol, `${server.name} (${server.gameName})`)
      setMappings((current) => [...current, result])
      pushToast('success', 'Port mapped with UPnP', `${protocol.toUpperCase()} ${server.port} is now reachable.`)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setMappingError(message)
    } finally {
      setMapping(false)
    }
  }

  const unmap = async (mappingId: string): Promise<void> => {
    try {
      await api.network.unmap(mappingId)
      setMappings((current) => current.filter((entry) => entry.id !== mappingId))
      pushToast('success', 'Port mapping removed')
    } catch (err) {
      pushToast('error', 'Could not remove mapping', err instanceof Error ? err.message : String(err))
    }
  }

  const lanAddress = server.address
  const connectCommand =
    server.gameId === 'cs2' || server.gameId === 'tf2' || server.gameId === 'garrys-mod'
      ? `connect ${lanAddress}`
      : lanAddress
  const firewallCommand = firewall?.command?.replace('25565,2456,27015', String(server.port))

  return (
    <>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 15 }}>Network & sharing</h2>
          <p className="text-xs muted" style={{ marginTop: 2 }}>
            Everything a friend needs to join, plus the router bits explained.
          </p>
        </div>
        <Button variant="primary" onClick={() => void copy(lanAddress, 'Join address copied')}>
          <Copy /> Copy join address
        </Button>
      </div>

      <div className="grid grid-2" style={{ marginBottom: 14 }}>
        <section className="card">
          <div className="card-head">
            <div>
              <h3>Share this server</h3>
              <p>Same Wi-Fi or wired network</p>
            </div>
            <Wifi size={16} className="muted" />
          </div>
          <div className="card-body">
            <div className="callout" style={{ alignItems: 'center' }}>
              <Link2 />
              <div style={{ flex: 1 }}>
                <div className="text-xs dim" style={{ marginBottom: 3 }}>Local address</div>
                <div className="mono" style={{ fontSize: 13, color: 'var(--text)' }}>{lanAddress}</div>
              </div>
              <button className="icon-btn sm" onClick={() => void copy(lanAddress, 'Address copied')} aria-label="Copy">
                <Copy />
              </button>
            </div>

            <div className="code-block" style={{ marginTop: 10 }}>
              {connectCommand}
              <button className="copy" onClick={() => void copy(connectCommand, 'Connect command copied')} aria-label="Copy command">
                <Copy size={12} />
              </button>
            </div>

            <p className="text-xs muted" style={{ marginTop: 12, lineHeight: 1.6 }}>
              {server.gameId === 'minecraft'
                ? 'In Minecraft, choose Multiplayer → Add Server and paste the address. Friends on your network can join right away.'
                : 'Steam friends can open the developer console (F3) and paste the connect command above.'}
            </p>

            <div className="row" style={{ marginTop: 14 }}>
              <span className={`badge ${server.status === 'online' ? 'badge-green' : ''}`}>
                {server.status === 'online' ? 'Accepting connections' : 'Server offline'}
              </span>
              <span className="badge">{server.port}/{protocol.toUpperCase()}</span>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h3>Reachability check</h3>
              <p>Is the port free on this machine?</p>
            </div>
            <ShieldCheck size={16} className="muted" />
          </div>
          <div className="card-body">
            <div className="row" style={{ gap: 8 }}>
              <select className="select" style={{ width: 110 }} value={protocol} onChange={(event) => setProtocol(event.target.value as 'tcp' | 'udp')}>
                <option value="tcp">TCP</option>
                <option value="udp">UDP</option>
              </select>
              <input className="input mono" value={server.port} readOnly />
              <Button variant="soft" onClick={() => void runCheck()} loading={checking}>Check port</Button>
            </div>

            {check && (
              <div className={`callout ${check.available ? 'info' : 'warn'}`} style={{ marginTop: 12 }}>
                {check.available ? <Check /> : <Shield />}
                <div>{check.message}{check.available ? ' Start the server and this port will listen for players.' : ''}</div>
              </div>
            )}

            <p className="text-xs muted" style={{ marginTop: 12, lineHeight: 1.6 }}>
              A free port means HostHive can bind to it. If friends outside your network still can't connect, forward it
              on your router or try UPnP below.
            </p>
          </div>
        </section>
      </div>

      <div className="grid grid-2" style={{ marginBottom: 14 }}>
        <section className="card">
          <div className="card-head">
            <div>
              <h3>UPnP port mapping</h3>
              <p>Let the router open the door for you</p>
            </div>
            <Router size={16} className="muted" />
          </div>
          <div className="card-body">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <span className="text-xs muted">
                Maps {protocol.toUpperCase()} {server.port} on your router. UPnP must be enabled.
              </span>
              <Button size="sm" variant="primary" onClick={() => void map()} loading={mapping}>
                Map port
              </Button>
            </div>

            {mappingError && (
              <div className="callout warn" style={{ marginBottom: 12 }}>
                <Router />
                <div>{mappingError} You can forward the port manually — see the firewall guide.</div>
              </div>
            )}

            {mappings.length === 0 && <div className="text-xs dim">No UPnP mappings from HostHive yet.</div>}
            {mappings.map((entry) => (
              <div className="list-row" key={entry.id} style={{ paddingLeft: 0, paddingRight: 0 }}>
                <span className="badge badge-purple">{entry.protocol}</span>
                <div className="list-row-main">
                  <div className="list-row-title mono">{entry.port}</div>
                  <div className="list-row-sub">{entry.description}</div>
                </div>
                <Button size="xs" variant="ghost" onClick={() => void unmap(entry.id)}>Remove</Button>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h3>HostHive devices nearby</h3>
              <p>Discovered automatically on your LAN</p>
            </div>
            <Wifi size={16} className="muted" />
          </div>
          <div className="card-body">
            {lanPeers.length === 0 && <div className="text-xs dim">No other HostHive devices found yet.</div>}
            {lanPeers.map((peer) => (
              <div className="lan-peer" key={`${peer.host}-${peer.port}`}>
                <span className="signal" />
                <div className="lan-peer-info">
                  <div className="lan-peer-name">{peer.name}</div>
                  <div className="lan-peer-sub">{peer.gameName} · {peer.host}:{peer.port}</div>
                </div>
                <span className="badge">{peer.players}/{peer.maxPlayers}</span>
              </div>
            ))}
            <div className="callout info" style={{ marginTop: 12 }}>
              <Network />
              <div>
                Discovery uses a tiny UDP broadcast. No accounts, no internet, no data leaves your network.
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <div>
            <h3>Firewall & router guide</h3>
            <p>{firewall?.platform ?? 'Your platform'}</p>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => void api.system.openExternal('https://portforward.com/router.htm')}
          >
            Port forwarding guide <ExternalLink size={12} />
          </button>
        </div>
        <div className="card-body">
          <div className="grid grid-2">
            <ol style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, lineHeight: 1.9, color: 'var(--muted)' }}>
              {(firewall?.steps ?? []).map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div>
              {firewall?.command && (
                <>
                  <div className="text-xs dim" style={{ marginBottom: 6 }}>PowerShell (run as Administrator)</div>
                  <div className="code-block">
                    {firewallCommand}
                    <button className="copy" onClick={() => void copy(firewallCommand!, 'Command copied')} aria-label="Copy command">
                      <Copy size={12} />
                    </button>
                  </div>
                </>
              )}
              <div className="callout warn" style={{ marginTop: 12 }}>
                <Globe />
                <div>
                  <strong>Exposing a server to the internet?</strong> Only share the address with people you trust. Read
                  the game's admin guidance and keep RCON passwords private.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="card" style={{ marginTop: 14 }}>
        <div className="card-head">
          <div>
            <h3>Going public without opening ports</h3>
            <p>Use a tunnel when you don't want to touch the router</p>
          </div>
          <Globe size={16} className="muted" />
        </div>
        <div className="card-body">
          <p className="text-xs muted" style={{ lineHeight: 1.65 }}>
            A tunnel creates an outbound connection from this computer, so there is no inbound port to forward and
            your home IP stays hidden. Share the tunnel address instead of <span className="mono">{lanAddress}</span>.
            HostHive does not bundle a tunnel client — choose a provider you trust, and keep RCON/admin passwords
            private.
          </p>
          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant="soft"
              onClick={() =>
                void api.system.openExternal(
                  'https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/'
                )
              }
            >
              <ExternalLink /> Cloudflare Tunnel guide
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void api.system.openExternal('https://playit.gg/')}>
              <ExternalLink /> playit.gg
            </Button>
          </div>
        </div>
      </section>

      <div className="grid grid-2" style={{ marginTop: 14 }}>
        <div className="card pad">
          <h4 style={{ fontSize: 12.5, marginBottom: 8 }}>Network interfaces</h4>
          {interfaces.map((info) => (
            <div className="mini-stat-row" key={`${info.name}-${info.address}`}>
              <span className={info.internal ? 'dim' : 'green'}>{info.name}</span>
              <strong className="mono">{info.address}</strong>
            </div>
          ))}
          {interfaces.length === 0 && <div className="text-xs dim">No interfaces reported.</div>}
        </div>
        <div className="card pad">
          <h4 style={{ fontSize: 12.5, marginBottom: 8 }}>Sharing checklist</h4>
          <div className="mini-stat-row"><ShieldCheck size={13} /> Server online <strong>{server.status === 'online' ? 'Yes' : 'No'}</strong></div>
          <div className="mini-stat-row"><Network size={13} /> Address copied <strong>Ready</strong></div>
          <div className="mini-stat-row"><Shield size={13} /> UPnP mapped <strong>{mappings.length ? `${mappings.length} rule(s)` : 'Optional'}</strong></div>
        </div>
      </div>
    </>
  )
}
