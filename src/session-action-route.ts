import { jsonRequest, jsonResponse, registerBufferedRoute } from './connection-route.ts'
import type { HostContext } from './dsh.ts'

interface SessionAction<Payload> {
  readonly kind: 'delete' | 'move'
  readonly path: string
  readonly ownedReason: 'owned' | 'busy'
  readonly ready?: () => Promise<void> | undefined
  readonly capability: () => string | undefined
  readonly parse: (payload: unknown) => Payload
  readonly operation: (payload: Payload) => (() => Promise<void>) | undefined
}

export function registerSessionActionRoute<Payload>(scope: HostContext, action: SessionAction<Payload>): void {
  const { kind } = action
  const prefix = `session/${kind}-`
  const codePattern = new RegExp(`^${prefix}[a-z-]+$`, 'u')

  registerBufferedRoute(scope, action.path, `session-bridge: ${kind} route`, async (request, closing) => {
    try {
      if (action.ready) await action.ready()
      if (closing) throw new Error(prefix + 'busy')
      if (request.method === 'GET') {
        const backend = action.capability()
        return jsonResponse(backend === undefined
          ? { supported: false, reason: prefix + 'unsupported' }
          : { supported: true, backend })
      }
      const input = action.parse(await jsonRequest(request, `${kind} requires application/json`))
      request.signal.throwIfAborted()
      const run = action.operation(input)
      if (run === undefined) throw new Error(prefix + 'unsupported')
      await run()
      return jsonResponse({ ok: true, value: input })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const declared = (error as { readonly code?: unknown })?.code
      const code = typeof declared === 'string' && codePattern.test(declared) ? declared
        : codePattern.test(message) ? message
        : error instanceof Error && error.name === 'SessionAlreadyOwnedError' ? prefix + action.ownedReason
        : error instanceof TypeError || error instanceof SyntaxError ? prefix + 'invalid'
        : prefix + 'failed'
      return jsonResponse({ ok: false, error: { code, message, details: {} } }, statusFor(code))
    }
  })
}

function statusFor(code: string): number {
  if (code === 'session/delete-invalid' || code === 'session/move-invalid') return 400
  if (code === 'session/delete-not-found' || code === 'session/move-not-found' || code === 'session/move-target-missing') return 404
  if (code === 'session/delete-unsupported' || code === 'session/move-unsupported') return 501
  return 409
}
