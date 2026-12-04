import type { SessionListReader, SessionProjectionReader } from './session-menu.js'
import type { SessionContextMenus } from './session-context-menu.js'
import type { SessionBridgeKey } from './locales.js'
import type { WorkspaceMoveSource } from './session-move.js'
import type { WorkspacePlacementSource } from './scratch-placement.js'

/** The client services used by this plugin in DSH 0.1.7-rc.2. */
export interface ClientContextLike {
  readonly locale: {
    register(namespace: string, dictionaries: Record<string, unknown>): unknown
    bind?(namespace: string): (key: SessionBridgeKey) => string
    subscribe?(listener: () => void): () => void
  }
  readonly slots: {
    inject(slot: string, register: () => unknown): unknown
    register<Injected extends object>(options: {
      readonly name: string
      readonly id?: string
      readonly key?: string
      readonly order?: number
      readonly priority?: number
      readonly locale?: string
      readonly inject?: () => Injected
    }, component: unknown): () => void
  }
  readonly uiWorkspace: {
    pickDirectory(): Promise<string | null>
    /** Optional on older Hosts; the picker remains usable without sidebar placement. */
    registerTrailingWorkspace?(workspaceId: string): () => void
  }
  readonly workspaces: {
    readonly list: WorkspaceMoveSource & WorkspacePlacementSource
    create(input: { readonly path: string }): Promise<{ readonly workspaceId: string }>
  }
  readonly sessions: SessionListReader
  get?: {
    (name: 'remote.session'): SessionProjectionReader | undefined
    (name: 'contextMenus'): SessionContextMenus | undefined
  }
  effect(disposer: () => unknown, label?: string): void
}
