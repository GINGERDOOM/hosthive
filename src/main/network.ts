import dgram from 'node:dgram'
import net from 'node:net'
import os from 'node:os'
import type { FirewallGuidance, NetworkInterfaceInfo, PortCheckResult, PortMapping } from '@shared/types'
import { getStore, saveSoon } from './store'
import { logger } from './logger'

/** Port checks, interface enumeration, firewall guidance and optional UPnP. */

export function interfaces(): NetworkInterfaceInfo[] {
  const out: NetworkInterfaceInfo[] = []
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.family !== 'IPv4') continue
      out.push({ name, address: info.address, family: info.family, internal: info.internal, mac: info.mac })
    }
  }
  return out
}

export function primaryAddress(): string {
  const candidates = interfaces().filter((info) => !info.internal).map((info) => info.address)
  return (
    candidates.find((ip) => ip.startsWith('192.168.')) ??
    candidates.find((ip) => ip.startsWith('10.')) ??
    candidates.find((ip) => /^172\.(1[6-9]|2\d|3[01])\./.test(ip)) ??
    candidates[0] ??
    '127.0.0.1'
  )
}

export async function checkPort(port: number, protocol: 'tcp' | 'udp'): Promise<PortCheckResult> {
  if (protocol === 'tcp') {
    return new Promise((resolve) => {
      const server = net.createServer()
      server.unref()
      server.once('error', (err: NodeJS.ErrnoException) => {
        resolve({
          port,
          protocol,
          available: false,
          message:
            err.code === 'EADDRINUSE'
              ? `TCP ${port} is already in use. Pick another port or stop the app using it.`
              : `Could not test TCP ${port}: ${err.message}`
        })
      })
      server.listen({ port, host: '0.0.0.0', exclusive: true }, () => {
        server.close(() =>
          resolve({ port, protocol, available: true, message: `TCP ${port} is free.` })
        )
      })
    })
  }

  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4')
    socket.once('error', (err: NodeJS.ErrnoException) => {
      socket.close()
      resolve({
        port,
        protocol,
        available: false,
        message:
          err.code === 'EADDRINUSE'
            ? `UDP ${port} is already in use. Pick another port.`
            : `Could not test UDP ${port}: ${err.message}`
      })
    })
    socket.bind({ port, address: '0.0.0.0', exclusive: true }, () => {
      socket.close(() => resolve({ port, protocol, available: true, message: `UDP ${port} is free.` }))
    })
  })
}

export function firewallGuidance(): FirewallGuidance {
  if (process.platform === 'win32') {
    return {
      platform: 'Windows',
      steps: [
        'Open Windows Security → Firewall & network protection → Allow an app through firewall.',
        'Click “Change settings”, then “Allow another app…” and pick the server executable.',
        'Tick both Private and Public networks so friends on other networks can connect.',
        'Alternatively run the PowerShell command below in an Administrator terminal.'
      ],
      command:
        'New-NetFirewallRule -DisplayName "HostHive Game Servers" -Direction Inbound -Protocol UDP -LocalPort 25565,2456,27015 -Action Allow'
    }
  }
  if (process.platform === 'darwin') {
    return {
      platform: 'macOS',
      steps: [
        'Open System Settings → Network → Firewall.',
        'Choose Options and add the server executable to “Allow incoming connections”.',
        'macOS may prompt the first time a server starts — choose Allow.'
      ]
    }
  }
  return {
    platform: 'Linux',
    steps: [
      'If ufw is enabled, allow the game port (replace 25565 with yours).',
      'If you use firewalld, add the port to the public zone.',
      'Docker users: publish the port with -p 25565:25565/udp.'
    ],
    command: 'sudo ufw allow 25565/udp && sudo ufw allow 25565/tcp'
  }
}

/**
 * UPnP is optional and frequently disabled on consumer routers, so every
 * failure is translated into an actionable message rather than a stack trace.
 */

let natClient: { map: Function; unmap: Function; externalIp: Function } | null = null

function getNatClient(): { map: Function; unmap: Function; externalIp: Function } {
  if (natClient) return natClient
  try {
    // Optional dependency, loaded lazily so a missing module never breaks boot.
    const Nat = require('nat-api')
    natClient = new Nat({ ttl: 0 })
    return natClient!
  } catch {
    throw new Error(
      'UPnP support is not available in this build. Forward the port on your router instead — the Network page has a guide.'
    )
  }
}

export function mappings(): PortMapping[] {
  return getStore().mappings
}

export async function mapPort(
  port: number,
  protocol: 'tcp' | 'udp',
  description: string
): Promise<PortMapping> {
  const client = getNatClient()
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('The router did not respond to UPnP. It may be disabled or unsupported.')),
      12_000
    )
    client.map(
      {
        publicPort: port,
        privatePort: port,
        protocol: protocol.toUpperCase(),
        description: description.slice(0, 60),
        ttl: 0
      },
      (err: Error | null) => {
        clearTimeout(timeout)
        if (err) reject(new Error(`UPnP failed: ${err.message}`))
        else resolve()
      }
    )
  })

  const mapping: PortMapping = {
    id: `map_${Date.now().toString(36)}`,
    port,
    protocol: protocol === 'tcp' ? 'TCP' : 'UDP',
    description,
    createdAt: Date.now()
  }
  getStore().mappings.push(mapping)
  saveSoon()
  logger.info(`UPnP mapped ${protocol.toUpperCase()} ${port}`)
  return mapping
}

export async function unmapPort(id: string): Promise<void> {
  const store = getStore()
  const mapping = store.mappings.find((entry) => entry.id === id)
  if (!mapping) return
  try {
    const client = getNatClient()
    await new Promise<void>((resolve) => {
      client.unmap(
        { publicPort: mapping.port, privatePort: mapping.port, protocol: mapping.protocol },
        () => resolve()
      )
      setTimeout(resolve, 5000)
    })
  } catch (err) {
    logger.warn('UPnP unmap failed', err)
  }
  store.mappings = store.mappings.filter((entry) => entry.id !== id)
  saveSoon()
}
