import { registerSessionActionRoute } from "./session-action-route.js";
import { hasLegacyDeletion } from "./session-deletion.js";
import { SESSION_DELETE_PATH, deletionSessionId } from "./session-delete-wire.js";
function deleteBackend(controller, companion) {
    if (companion !== undefined)
        return 'bridge-jsonl';
    if (hasLegacyDeletion(controller))
        return undefined;
    if (typeof controller.deleteSession === 'function')
        return 'host-session';
    if (typeof controller.deleteArchivedSession === 'function')
        return 'host-archived';
    return undefined;
}
/** Use an admitted transaction to permanently delete the addressed session. */
export function registerSessionDeleteRoute(ctx, fallback = () => undefined) {
    ctx.inject(['connection', 'sessionController'], scope => {
        const controller = scope.get('sessionController');
        registerSessionActionRoute(scope, {
            kind: 'delete',
            path: SESSION_DELETE_PATH,
            ownedReason: 'owned',
            // A startup recovery may still be in progress on the first menu open.
            ready: fallback.ready,
            capability: () => deleteBackend(controller, fallback()),
            parse: payload => ({ sessionId: deletionSessionId(payload) }),
            operation: ({ sessionId }) => {
                const companion = fallback();
                switch (deleteBackend(controller, companion)) {
                    case 'host-session': return () => controller.deleteSession(sessionId);
                    case 'host-archived': return () => controller.deleteArchivedSession(sessionId);
                    case 'bridge-jsonl': return () => companion.deleteSession(sessionId);
                    default: return undefined;
                }
            },
        });
    });
}
