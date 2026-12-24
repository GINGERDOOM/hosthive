import type { HostHiveApi } from '@shared/types'
import { demoApi } from './demo'

/** In Electron this is the preload bridge; in a browser it is the demo backend. */
export const api: HostHiveApi = window.hosthive ?? demoApi
export const isDesktop = Boolean(window.hosthive)
