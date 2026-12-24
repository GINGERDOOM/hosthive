import { useEffect, useState } from 'react'
import {
  Check,
  Copy,
  Globe,
  Laptop,
  Network,
  Router,
  Search,
  Shield,
  ShieldCheck,
  Wifi
} from 'lucide-react'
import type { FirewallGuidance, NetworkInterfaceInfo, PortCheckResult, PortMapping } from '@shared/types'
import { useAppStore } from '../store/useAppStore'
import { api } from '../lib/bridge'
import { Button } from '../components/ui'

export function NetworkPage() {
  const metrics = useAppStore((state) => state.metrics)
  const lanPeers = useAppStore((state) => state.lanPeers)
  const servers = useAppStore((state) => state.servers)
  const pushToast = useAppStore((state) => state.pushToast)
  const [interfaces, setInterfaces] = useState<NetworkInterfaceInfo[]>([])
  const [firewall, setFirewall] = useState<FirewallGuidance | null>(null)
  const [mappings, setMappings] = useState<PortMapping[]>([])
  const [port, setPort] = useState('25565')
  const [protocol, setProtocol] = useState<'tcp' | 'udp'>('tcp')
  const [check, setCheck] = useState<PortCheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [mapping, setMapping] = useState(false)
  const [mapError, setMapError] = useState<string | null>(null)

  useEffect(() => {
    void api.system.interfaces().then(setInterfaces).catch(() => {})
    void api.network.firewall().then(setFirewall).catch(() => {})
    void api.network.mappings().then(setMappings).catch(() => {})
  }, [])

  const primary = interfaces.find((info) => !info.internal && info.family === 'IPv4')
  const address = primary?.address ?? '192.168.1.42'

  const copy = async (value: string, title: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value)
      pushToast('success', title, value)
    } catch {
      pushToast('info', title, value)
    }
  }

  const runCheck = async (): Promise<void> => {
    const value = Number(port)
    if (!Number.isInteger(value) || value < 1 || value > 65535) {
      pushToast('error', 'Invalid port', 'Enter a port between 1 and 65535.')
      return
    }
    setChecking(true)
    try {
      setCheck(await api.network.checkPort(value, protocol))
    } catch (err) {
      pushToast('error', 'Port check failed', err instanceof Error ? err.message : String(err))
    } finally {
      setChecking(false)
    }
  }

  const map = async (): Promise<void> => {
    const value = Number(port)
    if (!Number.isInteger(value) || value < 1 || value > 65535) {
      pushToast('error', 'Invalid port', 'Enter a port between 1 and 65535.')
      return
    }
    setMapping(true)
    setMapError(null)
    try {
      const result = await api.network.map(value, protocol, 'HostHive game server')
      setMappings((current) => [...current, result])
      pushToast('success', 'UPnP mapping added', `${protocol.toUpperCase()} ${value}`)
    } catch (err) {
      setMapError(err instanceof Error ? err.message : String(err))
    } finally {
      setMapping(false)
    }
  }

  const unmap = async (id: string): Promise<void> => {
    try {
      await api.network.unmap(id)
      setMappings((current) => current.filter((entry) => entry.id !== id))
      pushToast('success', 'Mapping removed')
    } catch (err) {
      pushToast('error', 'Could not remove mapping', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="page">
      <div className="card pad-lg" style={{ marginBottom: 14 }}>
        <div className="row-between" style={{ gap: 24, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 14 }}>
            <div className="stat-icon" style={{ width: 46, height: 46, borderRadius: 13 }}>
              <Laptop size={22} />
            </div>
            <div>
              <div className="text-xs dim" style={{ letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600 }}>
                This machine
              </div>
              <div style={{ fontSize: 21, fontWeight: 650, letterSpacing: '-0.03em', marginTop: 2 }}>
                {metrics?.hostname ?? 'Your computer'}
              </div>
              <div className="text-xs muted" style={{ marginTop: 2 }}>
                {metrics?.platform ?? 'desktop'} · {metrics?.arch ?? 'x64'} · {interfaces.length} interfaces
              </div>
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <div className="copy-address" style={{ fontSize: 13, padding: '9px 12px' }}>
              <Globe size={13} /> {address}
            </div>
            <Button variant="soft" onClick={() => void copy(address, 'Local IP copied')}>
              <Copy /> Copy IP
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-3" style={{ marginBottom: 14 }}>
        <section className="card">
          <div className="card-head">
            <div><h3>Port checker</h3><p>Is anything already listening?</p></div>
            <Search size={15} className="muted" />
          </div>
          <div className="card-body">
            <div className="row" style={{ gap: 7 }}>
              <input
                className="input mono"
                value={port}
                onChange={(event) => setPort(event.target.value.replace(/[^0-9]/g, ''))}
                style={{ flex: 1 }}
              />
              <select className="select" style={{ width: 86 }} value={protocol} onChange={(event) => setProtocol(event.target.value as 'tcp' | 'udp')}>
                <option value="tcp">TCP</option>
                <option value="udp">UDP</option>
              </select>
            </div>
            <Button size="sm" variant="soft" style={{ marginTop: 8, width: '100%' }} onClick={() => void runCheck()} loading={checking}>
              Check port
            </Button>
            {check && (
              <div className={`callout ${check.available ? 'info' : 'warn'}`} style={{ marginTop: 10 }}>
                {check.available ? <Check /> : <Shield />}
                <div style={{ fontSize: 10.5 }}>{check.message}</div>
              </div>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div><h3>Port mappings</h3><p>Automatic via UPnP</p></div>
            <Router size={15} className="muted" />
          </div>
          <div className="card-body">
            <Button size="sm" variant="primary" style={{ width: '100%' }} onClick={() => void map()} loading={mapping}>
              Map {protocol.toUpperCase()} {port}
            </Button>
            {mapError && <div className="callout warn" style={{ marginTop: 10 }}><Router /><div style={{ fontSize: 10.5 }}>{mapError}</div></div>}
            <div style={{ marginTop: 10 }}>
              {mappings.length === 0 && <div className="text-xs dim">No mappings yet.</div>}
              {mappings.map((entry) => (
                <div className="mini-stat-row" key={entry.id}>
                  <span className="badge badge-purple">{entry.protocol}</span>
                  <span className="mono">{entry.port}</span>
                  <button className="text-xs red" style={{ marginLeft: 'auto' }} onClick={() => void unmap(entry.id)}>remove</button>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div><h3>Discovery</h3><p>HostHive devices nearby</p></div>
            <Wifi size={15} className="muted" />
          </div>
          <div className="card-body">
            <div className="row-between" style={{ marginBottom: 10 }}>
              <span className="text-xs muted">LAN broadcast is active</span>
              <span className="badge badge-green"><ShieldCheck size={10} /> Private</span>
            </div>
            {lanPeers.length === 0 && <div className="text-xs dim">No other HostHive devices found.</div>}
            {lanPeers.map((peer) => (
              <div className="lan-peer" key={`${peer.host}-${peer.port}`} style={{ marginTop: 6 }}>
                <span className="signal" />
                <div className="lan-peer-info">
                  <div className="lan-peer-name">{peer.name}</div>
                  <div className="lan-peer-sub">{peer.gameName} · {peer.host}:{peer.port}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-head">
            <div><h3>Firewall & router</h3><p>{firewall?.platform ?? 'Your platform'}</p></div>
            <Shield size={15} className="muted" />
          </div>
          <div className="card-body">
            <ol style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, lineHeight: 1.9, color: 'var(--muted)' }}>
              {(firewall?.steps ?? ['Loading platform guidance…']).map((step) => <li key={step}>{step}</li>)}
            </ol>
            {firewall?.command && (
              <>
                <div className="text-xs dim" style={{ marginTop: 12, marginBottom: 6 }}>Quick command</div>
                <div className="code-block">
                  {firewall.command}
                  <button className="copy" onClick={() => void copy(firewall.command!, 'Command copied')} aria-label="Copy">
                    <Copy size={12} />
                  </button>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div><h3>Interfaces</h3><p>Where players connect from</p></div>
            <Network size={15} className="muted" />
          </div>
          <div className="card-body">
            {interfaces.map((info) => (
              <div className="mini-stat-row" key={`${info.name}-${info.address}`}>
                <span className={info.internal ? 'dim' : 'green'}>{info.name}</span>
                <span className="mono">{info.address}</span>
                <strong>{info.internal ? 'loopback' : 'LAN'}</strong>
              </div>
            ))}
            <div className="callout warn" style={{ marginTop: 12 }}>
              <Globe />
              <div>
                <strong>Public access needs a router rule.</strong> UPnP is the easy path; if your router doesn't support
                it, forward the game's port to <span className="mono">{address}</span>.
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="card-head">
          <div><h3>Server addresses</h3><p>What to send your friends</p></div>
        </div>
        <div className="card-body">
          {servers.length === 0 && <div className="text-xs dim">No servers yet.</div>}
          {servers.map((server) => (
            <div className="list-row" key={server.id} style={{ paddingLeft: 0, paddingRight: 0 }}>
              <div className="list-row-main">
                <div className="list-row-title">{server.name}</div>
                <div className="list-row-sub">{server.gameName} · {server.port}</div>
              </div>
              <span className="mono text-xs">{server.address}</span>
              <button className="icon-btn sm" onClick={() => void copy(server.address, 'Address copied')} aria-label="Copy">
                <Copy />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
