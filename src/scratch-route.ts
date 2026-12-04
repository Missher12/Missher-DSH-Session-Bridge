import type { HostContext, WorkspaceRegistryLike } from './dsh.ts'
import { jsonRequest, jsonResponse, registerBufferedRoute } from './connection-route.ts'
import { ensureScratchWorkspace, findScratchWorkspace } from './fixed-scratch.ts'
import { SCRATCH_PATH, scratchTitle } from './scratch-wire.ts'
import type { ScratchWorkspace } from './scratch-wire.ts'

export type { BridgeConnection as ScratchConnection } from './connection-route.ts'
export { ensureScratchWorkspace, findScratchWorkspace } from './fixed-scratch.ts'

/** Mount the fixed workspace route with one active registration per Host scope. */
export function registerScratchRoute(ctx: HostContext, root: string): void {
  ctx.inject(['connection', 'workspaceRegistry'], scope => {
    const registry = scope.get('workspaceRegistry') as WorkspaceRegistryLike
    let pending: Promise<ScratchWorkspace> | undefined
    registerBufferedRoute(scope, SCRATCH_PATH, 'session-bridge: scratch route', async (request, closing) => {
      try {
        if (closing) throw new Error('session-bridge is unloading')
        if (request.method === 'GET') {
          return jsonResponse({ ok: true, value: await findScratchWorkspace(registry, root, request.signal) })
        }
        const title = scratchTitle(await jsonRequest(request, 'scratch request requires application/json'))
        request.signal.throwIfAborted()
        pending ??= ensureScratchWorkspace(registry, root, title, request.signal)
          .finally(() => { pending = undefined })
        return jsonResponse({ ok: true, value: await pending })
      } catch (error) {
        return jsonResponse({ ok: false, error: {
          code: 'session-bridge/scratch-failed',
          message: error instanceof Error ? error.message : String(error), details: {},
        } })
      }
    })
  })
}
