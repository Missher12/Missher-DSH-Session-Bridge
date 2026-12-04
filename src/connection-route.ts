import type { HostContext } from './dsh.ts'

/** Buffered, authenticated route carrier owned by the Host. */
export interface BridgeConnection {
  readonly fetch: {
    register(route: {
      readonly path: string
      readonly methods: readonly ('GET' | 'POST')[]
      readonly requestBody: 'buffered'
      readonly fetch: (request: Request) => Promise<Response>
    }): () => Promise<void>
  }
}

export function registerBufferedRoute(
  scope: HostContext,
  path: string,
  label: string,
  handle: (request: Request, closing: boolean) => Promise<Response>,
): void {
  const connection = scope.get('connection') as BridgeConnection
  scope.effect(() => {
    let closing = false
    const active = new Set<Promise<Response>>()
    const unregister = connection.fetch.register({
      path, methods: ['GET', 'POST'], requestBody: 'buffered',
      fetch(request) {
        const response = handle(request, closing)
        if (closing) return response
        active.add(response)
        return response.finally(() => active.delete(response))
      },
    })
    return async () => {
      closing = true
      try { await unregister() } finally { await Promise.allSettled(active) }
    }
  }, label)
}

export function jsonResponse(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { 'cache-control': 'no-store' } })
}

export function jsonRequest(request: Request, error: string): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';', 1)[0]?.trim() !== 'application/json') throw new TypeError(error)
  return request.json()
}
