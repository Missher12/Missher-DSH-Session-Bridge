import { jsonRequest, jsonResponse, registerBufferedRoute } from "./connection-route.js";
import { ensureScratchWorkspace, findScratchWorkspace } from "./fixed-scratch.js";
import { SCRATCH_PATH, scratchTitle } from "./scratch-wire.js";
export { ensureScratchWorkspace, findScratchWorkspace } from "./fixed-scratch.js";
/** Mount the fixed workspace route with one active registration per Host scope. */
export function registerScratchRoute(ctx, root) {
    ctx.inject(['connection', 'workspaceRegistry'], scope => {
        const registry = scope.get('workspaceRegistry');
        let pending;
        registerBufferedRoute(scope, SCRATCH_PATH, 'session-bridge: scratch route', async (request, closing) => {
            try {
                if (closing)
                    throw new Error('session-bridge is unloading');
                if (request.method === 'GET') {
                    return jsonResponse({ ok: true, value: await findScratchWorkspace(registry, root, request.signal) });
                }
                const title = scratchTitle(await jsonRequest(request, 'scratch request requires application/json'));
                request.signal.throwIfAborted();
                pending ??= ensureScratchWorkspace(registry, root, title, request.signal)
                    .finally(() => { pending = undefined; });
                return jsonResponse({ ok: true, value: await pending });
            }
            catch (error) {
                return jsonResponse({ ok: false, error: {
                        code: 'session-bridge/scratch-failed',
                        message: error instanceof Error ? error.message : String(error), details: {},
                    } });
            }
        });
    });
}
