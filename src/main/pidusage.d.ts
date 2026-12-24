declare module 'pidusage' {
  export interface PidUsage {
    cpu: number
    memory: number
    ppid?: number
    pid?: number
    ctime?: number
    elapsed?: number
    timestamp?: number
  }
  function pidusage(pid: number | number[]): Promise<PidUsage>
  namespace pidusage {
    function clear(pid?: number | number[]): void
  }
  export = pidusage
}
