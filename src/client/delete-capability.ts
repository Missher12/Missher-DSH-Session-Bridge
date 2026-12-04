import { SESSION_DELETE_PATH } from '../session-delete-wire.js'

/** A failed probe is not evidence that the Host lacks the capability. */
export type SessionDeleteCapability = 'supported' | 'unsupported' | 'error'

/**
 * Ask the Host whether it exposes a permanent deletion transaction.
 * @param signal - menu-generation cancellation.
 * @param send - fetch-compatible transport.
 * @returns capability, or `error` when the probe itself failed.
 */
export async function readSessionDeleteCapability(signal: AbortSignal, send = fetch): Promise<SessionDeleteCapability> {
  const response = await send(SESSION_DELETE_PATH.slice(1), {
    credentials: 'same-origin', cache: 'no-store', signal,
  })
  if (response.status === 501) return 'unsupported'
  if (!response.ok) return 'error'
  const result: unknown = await response.json()
  if (result === null || typeof result !== 'object' || !('supported' in result)) return 'error'
  return result.supported === true ? 'supported' : result.supported === false ? 'unsupported' : 'error'
}

export function watchSessionDeleteCapability(publish: (status: SessionDeleteCapability) => void): () => void {
  const controller = new AbortController()
  const deliver = (status: SessionDeleteCapability): void => {
    if (!controller.signal.aborted) publish(status)
  }
  const timeout = setTimeout(() => {
    deliver('error')
    controller.abort()
  }, 10_000)
  void readSessionDeleteCapability(controller.signal).then(deliver, () => { deliver('error') })
    .finally(() => { clearTimeout(timeout) })
  return () => { clearTimeout(timeout); controller.abort() }
}
