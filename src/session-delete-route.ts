import type { HostContext, SessionControllerLike } from './dsh.ts'
import { registerSessionActionRoute } from './session-action-route.ts'
import { hasLegacyDeletion } from './session-deletion.ts'
import type { SessionDeletion } from './session-deletion.ts'
import { SESSION_DELETE_PATH, deletionSessionId } from './session-delete-wire.ts'

type DeletionProvider = (() => SessionDeletion | undefined) & { ready?: () => Promise<void> | undefined }
type DeleteBackend = 'host-session' | 'host-archived' | 'bridge-jsonl'

function deleteBackend(controller: SessionControllerLike, companion?: SessionDeletion): DeleteBackend | undefined {
  if (companion !== undefined) return 'bridge-jsonl'
  if (hasLegacyDeletion(controller)) return undefined
  if (typeof controller.deleteSession === 'function') return 'host-session'
  if (typeof controller.deleteArchivedSession === 'function') return 'host-archived'
  return undefined
}

/** Use an admitted transaction to permanently delete the addressed session. */
export function registerSessionDeleteRoute(ctx: HostContext, fallback: DeletionProvider = () => undefined): void {
  ctx.inject(['connection', 'sessionController'], scope => {
    const controller = scope.get('sessionController') as SessionControllerLike
    registerSessionActionRoute(scope, {
      kind: 'delete',
      path: SESSION_DELETE_PATH,
      ownedReason: 'owned',
      // A startup recovery may still be in progress on the first menu open.
      ready: fallback.ready,
      capability: () => deleteBackend(controller, fallback()),
      parse: payload => ({ sessionId: deletionSessionId(payload) }),
      operation: ({ sessionId }) => {
        const companion = fallback()
        switch (deleteBackend(controller, companion)) {
          case 'host-session': return () => controller.deleteSession!(sessionId)
          case 'host-archived': return () => controller.deleteArchivedSession!(sessionId)
          case 'bridge-jsonl': return () => companion!.deleteSession(sessionId)
          default: return undefined
        }
      },
    })
  })
}
