/**
 * Cross-session delivery.
 *
 * A message from session A to session B becomes a durable `user/message` in
 * B's log, tagged with a `session-bridge` source naming A. Delivery goes
 * through B's own Agent inbox, so it obeys B's turn machinery instead of
 * writing history behind its back: a running B receives it at its next step
 * boundary, an idle B starts a fresh turn, and a cold B is woken through the
 * Host's ordinary Session-resume path first.
 *
 * @module dsh-session-bridge/delivery
 */

import { listSessionRows, resolveSessionRef, type SessionRow } from './catalog.ts'
import type { AgentLike, HostContext, SessionControllerLike } from './dsh.ts'
import { info, sessionControllerOf } from './dsh.ts'
import { createBridgeMessage, frameBridgedText } from './message.ts'

/** How a bridged message enters the target Session's turn machinery. */
export type DeliveryMode = 'steer' | 'turn'

/** The observation one delivery reports back to its sender. */
export interface DeliveryResult {
  /** The target Session id actually addressed. */
  readonly sessionId: string
  /** The exact reference the caller supplied. */
  readonly reference: string
  /** Whether the message reached the target Agent's durable inbox. */
  readonly delivered: boolean
  /** The mode actually used. */
  readonly mode: DeliveryMode
  /** Whether the target was cold and had to be resumed before delivery. */
  readonly woke: boolean
  /** Whether the target is in a turn after delivery. */
  readonly running: boolean
  /** A human-readable refusal, when delivery did not happen. */
  readonly reason?: string
}

/** Delivery policy the caller resolves once. */
export interface DeliveryPolicy {
  /** Resume a cold receiving Session so it can take the message. */
  readonly wakeColdSessions: boolean
  /** Cancellation before submitting a message to its owner. */
  readonly signal?: AbortSignal
}

/** Bring one cold Session back to life through the Host's own resume path. */
async function ensureLive(
  ctx: HostContext,
  sessionId: string,
): Promise<{ readonly agent?: AgentLike; readonly woke: boolean; readonly reason?: string }> {
  const existing = ctx.agents?.get(sessionId)
  if (existing !== undefined) return { agent: existing, woke: false }

  if (ctx.agents === undefined) {
    return { woke: false, reason: 'this Host composition has no Agent registry, so a cold session cannot be woken' }
  }
  try {
    const handle = await ctx.agents.resume({ resumeSessionId: sessionId })
    return { agent: handle.agent, woke: true }
  } catch (error) {
    return { woke: false, reason: `could not resume session "${sessionId}": ${stringifyError(error)}` }
  }
}

/** Render one thrown value as a single diagnostic line. */
function stringifyError(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

/** Use the Host command when mounted so a cold Agent keeps its existing session identity. */
async function enqueueWithController(
  commands: NonNullable<SessionControllerLike['commands']>,
  id: string, mode: DeliveryMode, message: ReturnType<typeof createBridgeMessage>,
): Promise<void> {
  const receipt = await commands.prompt({
    requestId: message.id,
    sessionId: id,
    mode: mode === 'turn' ? 'queue' : 'steer',
    content: message.content,
  }, message.source)
  if (receipt.accepted !== true) throw new Error('the Host did not accept the message')
}

/**
 * Deliver one text body from the sending Agent into another Session.
 *
 * @param ctx - Host context.
 * @param sender - the exact live Agent sending, used to record sender identity and to refuse self-delivery.
 * @param reference - the receiving Session's id, exact title, or unique id prefix.
 * @param body - the exact text to deliver.
 * @param mode - `steer` interleaves at the nearest step boundary and wakes an
 *   idle target; `turn` always queues a distinct next turn.
 * @param policy - whether a cold receiver may be resumed.
 * @param rows - optional listing already read by this command; never cached across operations.
 * @returns what actually happened, never throwing for an ordinary refusal.
 */
export async function deliverToSession(
  ctx: HostContext,
  sender: AgentLike,
  reference: string,
  body: string,
  mode: DeliveryMode,
  policy: DeliveryPolicy,
  rows?: readonly SessionRow[],
): Promise<DeliveryResult> {
  const { signal } = policy
  signal?.throwIfAborted()
  const refused = (reason: string, sessionId = reference): DeliveryResult =>
    ({ sessionId, reference, delivered: false, mode, woke: false, running: false, reason })

  if (body.trim().length === 0) return refused('the message body is empty')

  const catalog = rows ?? await listSessionRows(ctx, sender.id, signal)
  signal?.throwIfAborted()
  const resolved = resolveSessionRef(catalog, reference)
  if (!resolved.ok) return refused(resolved.reason)
  const targetId = resolved.session.sessionId
  if (targetId === sender.id) return refused('a session cannot bridge a message to itself', targetId)

  const wasLive = ctx.agents?.get(targetId) !== undefined
  if (!wasLive && !policy.wakeColdSessions) {
    return refused(
      `session "${targetId}" is cold and this deployment does not wake cold sessions to deliver `
      + '(set wakeColdSessions to allow it)',
      targetId,
    )
  }

  const senderTitle = catalog.find(row => row.sessionId === sender.id)?.title
  const text = frameBridgedText(body, sender.id, senderTitle)
  const message = createBridgeMessage(text, sender.id, senderTitle)
  const commands = sessionControllerOf(ctx)?.commands
  let woke = false
  try {
    if (typeof commands?.prompt === 'function') {
      signal?.throwIfAborted()
      await enqueueWithController(commands, targetId, mode, message)
      woke = !wasLive
    } else {
      const live = await ensureLive(ctx, targetId)
      signal?.throwIfAborted()
      if (live.agent === undefined) return refused(live.reason ?? `session "${targetId}" could not be activated`, targetId)
      woke = live.woke
      if (mode === 'turn') live.agent.followup(message)
      else live.agent.steer(message)
    }
  } catch (error) {
    signal?.throwIfAborted()
    return {
      sessionId: targetId,
      reference,
      delivered: false,
      mode,
      woke: woke || (!wasLive && ctx.agents?.get(targetId) !== undefined),
      running: false,
      reason: `session "${targetId}" rejected the message: ${stringifyError(error)}`,
    }
  }
  info(
    ctx,
    `session-bridge: delivered a ${mode} message from "${sender.id}" to "${targetId}"${woke ? ' (resumed a cold session)' : ''}`,
  )
  return { sessionId: targetId, reference, delivered: true, mode, woke, running: true }
}
