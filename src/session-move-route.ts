import type { HostContext, SessionControllerLike } from './dsh.ts'
import { registerSessionActionRoute } from './session-action-route.ts'
import { SESSION_MOVE_PATH, moveSessionRequest } from './session-move-wire.ts'

interface SessionMovement { canMove: boolean; moveSession(id: string, targetId: string): Promise<void> }

type MovementProvider = (() => SessionMovement | undefined) & { ready?: (kind: 'move') => Promise<void> | undefined }

/** Use the Host transaction or the reviewed in-package workspace adapter. */
export function registerSessionMoveRoute(ctx: HostContext, fallback: MovementProvider = () => undefined): void {
  ctx.inject(['connection', 'sessionController'], scope => {
    const controller = scope.get('sessionController') as SessionControllerLike
    registerSessionActionRoute(scope, {
      kind: 'move',
      path: SESSION_MOVE_PATH,
      ownedReason: 'busy',
      ready: () => typeof controller.moveSession === 'function' ? undefined : fallback.ready?.('move'),
      capability: () => typeof controller.moveSession === 'function' ? 'host'
        : fallback()?.canMove === true ? 'bridge-jsonl' : undefined,
      parse: moveSessionRequest,
      operation: ({ sessionId, targetWorkspaceId }) => {
        const backend = typeof controller.moveSession === 'function' ? controller : fallback()
        if (backend === undefined || ('canMove' in backend && !backend.canMove) || typeof backend.moveSession !== 'function') return
        return () => backend.moveSession!(sessionId, targetWorkspaceId)
      },
    })
  })
}
