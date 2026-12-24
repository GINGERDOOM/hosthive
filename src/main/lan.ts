import dgram from 'node:dgram'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import { LAN_DISCOVERY_PORT, type LanPeer } from '@shared/types'
import { getStore } from './store'
import { paths } from './paths'
import { logger } from './logger'

/**
 * Zero-config LAN discovery.
 *
 * Every HostHive instance broadcasts its online servers to UDP 41420 and
 * listens for the same packets. No cloud service, no accounts — just a few
 * hundred bytes every four seconds on the local network.
 */

const MAGIC = 'HOSTHIVE/1'

interface Advertisement {
  magic: string
  appId: string
  host: string
  servers: {
    id: string
    name: string
    gameId: string
    gameName: string
    port: number
    players: number
    maxPlayers: number
  }[]
}

function identity(): string {
  const file = join(paths.tools, 'lan-id')
  try {
    if (existsSync(file)) {
      const value = readFileSync(file, 'utf8').trim()
      if (value) return value
    }
    const id = randomUUID()
    writeFileSync(file, id, 'utf8')
    return id
  } catch {
    return randomUUID()
  }
}

export class LanService {
  private socket: dgram.Socket | null = null
  private timer: NodeJS.Timeout | null = null
  private cleanup: NodeJS.Timeout | null = null
  private peers = new Map<string, LanPeer>()
  private appId = identity()
  private onPeers: (peers: LanPeer[]) => void = () => {}

  setListener(listener: (peers: LanPeer[]) => void): void {
    this.onPeers = listener
  }

  start(): void {
    if (this.socket) return
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
    this.socket = socket

    socket.on('error', (err) => {
      logger.warn(`LAN discovery socket error: ${err.message}`)
    })

    socket.on('message', (message, remote) => {
      if (remote.address === undefined) return
      try {
        const data = JSON.parse(message.toString('utf8')) as Advertisement
        if (data.magic !== MAGIC || data.appId === this.appId) return
        const now = Date.now()
        for (const server of data.servers ?? []) {
          const key = `${data.appId}:${server.id}`
          this.peers.set(key, {
            id: server.id,
            name: server.name,
            gameId: server.gameId,
            gameName: server.gameName,
            host: remote.address,
            port: server.port,
            players: server.players,
            maxPlayers: server.maxPlayers,
            lastSeen: now
          })
        }
        this.publish()
      } catch {
        /* not one of ours */
      }
    })

    socket.bind({ port: LAN_DISCOVERY_PORT, address: '0.0.0.0', exclusive: false }, () => {
      try {
        socket.setBroadcast(true)
      } catch {
        /* ignore */
      }
      logger.info(`LAN discovery listening on UDP ${LAN_DISCOVERY_PORT}`)
      this.broadcast()
    })

    this.timer = setInterval(() => this.broadcast(), 4000)
    this.cleanup = setInterval(() => {
      const cutoff = Date.now() - 15_000
      let changed = false
      for (const [key, peer] of this.peers) {
        if (peer.lastSeen < cutoff) {
          this.peers.delete(key)
          changed = true
        }
      }
      if (changed) this.publish()
    }, 5000)
    this.timer.unref?.()
    this.cleanup.unref?.()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    if (this.cleanup) clearInterval(this.cleanup)
    this.timer = null
    this.cleanup = null
    try {
      this.socket?.close()
    } catch {
      /* ignore */
    }
    this.socket = null
    this.peers.clear()
    this.publish()
  }

  list(): LanPeer[] {
    return [...this.peers.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  private broadcast(): void {
    if (!this.socket) return
    const servers = getStore().servers
      .filter((server) => server.status === 'online' || server.status === 'starting')
      .map((server) => ({
        id: server.id,
        name: server.name,
        gameId: server.gameId,
        gameName: server.gameName,
        port: server.port,
        players: server.players.filter((player) => player.online).length,
        maxPlayers: server.maxPlayers
      }))
    if (!servers.length) return

    const payload: Advertisement = {
      magic: MAGIC,
      appId: this.appId,
      host: os.hostname(),
      servers
    }
    const buffer = Buffer.from(JSON.stringify(payload))
    try {
      this.socket.send(buffer, LAN_DISCOVERY_PORT, '255.255.255.255')
      this.socket.send(buffer, LAN_DISCOVERY_PORT, '239.255.42.42')
    } catch (err) {
      logger.debug('LAN broadcast failed', err)
    }
  }

  private publish(): void {
    this.onPeers(this.list())
  }
}

export const lan = new LanService()
