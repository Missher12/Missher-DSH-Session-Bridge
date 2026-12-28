import { registerSessionActionRoute } from "./session-action-route.js";
import { SESSION_MOVE_PATH, moveSessionRequest } from "./session-move-wire.js";
/** Use the Host transaction or the reviewed in-package workspace adapter. */
export function registerSessionMoveRoute(ctx, fallback = () => undefined) {
    ctx.inject(['connection', 'sessionController'], scope => {
        const controller = scope.get('sessionController');
        registerSessionActionRoute(scope, {
            kind: 'move',
            path: SESSION_MOVE_PATH,
            ownedReason: 'busy',
            ready: () => typeof controller.moveSession === 'function' ? undefined : fallback.ready?.('move'),
            capability: () => typeof controller.moveSession === 'function' ? 'host'
                : fallback()?.canMove === true ? 'bridge-jsonl' : undefined,
            parse: moveSessionRequest,
            operation: ({ sessionId, targetWorkspaceId }) => {
                const backend = typeof controller.moveSession === 'function' ? controller : fallback();
                if (backend === undefined || ('canMove' in backend && !backend.canMove) || typeof backend.moveSession !== 'function')
                    return;
                return () => backend.moveSession(sessionId, targetWorkspaceId);
            },
        });
    });
}
