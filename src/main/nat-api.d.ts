declare module 'nat-api' {
  interface NatOptions {
    ttl?: number
  }
  interface MapOptions {
    publicPort: number
    privatePort: number
    protocol: string
    description?: string
    ttl?: number
  }
  export default class Nat {
    constructor(options?: NatOptions)
    map(options: MapOptions, callback: (err: Error | null, result?: unknown) => void): void
    unmap(options: MapOptions, callback: (err: Error | null) => void): void
    externalIp(callback: (err: Error | null, ip?: string) => void): void
  }
}
