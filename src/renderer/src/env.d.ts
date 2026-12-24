import type { HostHiveApi } from '@shared/types'

declare global {
  interface Window {
    hosthive?: HostHiveApi
  }
}

declare module '*.woff2' {
  const source: string
  export default source
}
