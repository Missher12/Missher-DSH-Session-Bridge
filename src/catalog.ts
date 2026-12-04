/**
 * Resolve Session references against the Host's grouped Session listing.
 *
 * @module dsh-session-bridge/catalog
 */

import type {
  AgentLike,
  HostContext,
  SessionHeaderLike,
  SessionSummaryLike,
} from './dsh.ts'
import { sessionControllerOf, sessionQueryOf } from './dsh.ts'

export type { Transcript, TranscriptTurn } from './session-read.ts'

/** One Session as the bridge presents it to a model or a human. */
export interface SessionRow {
  readonly sessionId: string
  /** Latest title, when one has been generated or set. */
  readonly title?: string
  /** Working directory the Session owns. */
  readonly cwd?: string
  /** Whether a live Agent currently holds the Session in this process. */
  readonly live: boolean
  /** Whether that Agent is inside a turn right now. */
  readonly running: boolean
  /** Last activity timestamp in epoch milliseconds, when known. */
  readonly updatedAt?: number
  /** `subagent` for a delegated child Session; absent for an ordinary one. */
  readonly origin?: string
  /** Parent Session id for a delegated child. */
  readonly parentSessionId?: string
  /** Whether this row is the Session asking. */
  readonly self: boolean
}

/** Read the username-visible title out of one summary's projection hints. */
function summaryTitle(summary: SessionSummaryLike): string | undefined {
  const value = summary.projections?.values?.['title']
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

/**
 * Whether one service exposes `name` as a callable method.
 *
 * A service can be mounted while a particular method is absent — an older or
 * narrower composition, or a Host that never carried the upstream extension.
 * The bridge must then take its honest degraded path instead of treating the
 * missing method as an empty result.
 *
 * @param service - the mounted service, or `undefined`.
 * @param name - the method to look for.
 * @returns `true` only when the member is a function.
 */
function callable(service: unknown, name: string): boolean {
  return typeof (service as Record<string, unknown> | undefined)?.[name] === 'function'
}

/**
 * Build the diagnostic for a Host that can neither list Sessions nor read them.
 *
 * Reports the exact required method for each seam, and only states that a
 * service is absent when it really is: a service that is mounted but lacks the
 * method must not be described as missing, and a mounted service must not be
 * described as absent. Cases are mutually exclusive.
 *
 * @param controller - the mounted Session Controller, if any.
 * @param query - the mounted Session Query engine, if any.
 * @returns the message for the thrown error.
 */
function noSessionListingReason(controller: unknown, query: unknown): string {
  const parts: string[] = []
  if (controller === undefined) parts.push('the session-controller service is not mounted')
  else if (!callable(controller, 'list')) parts.push('the mounted session-controller service has no list() method')
  if (query === undefined) parts.push('the session-query service is not mounted')
  else if (!callable(query, 'listSessions')) parts.push('the mounted session-query service has no listSessions() method')
  return 'session bridge cannot list sessions: ' + parts.join('; ')
    + '; this Host must provide sessionController.list() or sessionQuery.listSessions()'
}

/**
 * List every Session the Host knows about, newest activity first.
 *
 * Prefers the Session Controller listing because it is the sidebar's own
 * projection and carries cached titles; falls back to the query engine's
 * live-preferred corpus, which yields every identity but no titles.
 *
 * @param ctx - Host context.
 * @param selfId - the asking Session's id, marked `self` and sorted first.
 * @param signal - cancellation for the Host listing.
 * @returns all rows; callers apply display limits after filtering or resolving.
 * @throws when this Host provides neither listing seam, rather than reporting
 * an empty Host: "no Sessions" and "cannot see Sessions" must stay distinct.
 */
export async function listSessionRows(
  ctx: HostContext,
  selfId: string,
  signal?: AbortSignal,
): Promise<SessionRow[]> {
  signal?.throwIfAborted()
  const controller = sessionControllerOf(ctx)
  const query = sessionQueryOf(ctx)
  const canList = callable(controller, 'list')
  const canQuery = callable(query, 'listSessions')
  if (!canList && !canQuery) throw new Error(noSessionListingReason(controller, query))

  const rows: SessionRow[] = []
  if (canList) {
    const listed = await (controller as NonNullable<typeof controller>).list({}, signal)
    signal?.throwIfAborted()
    for (const summary of listed.items) {
      const title = summaryTitle(summary)
      const projectedCwd = summary.projections?.values?.['workingDirectory']
      const cwd = typeof projectedCwd === 'string' && projectedCwd.length > 0 ? projectedCwd : summary.cwd
      rows.push({
        sessionId: summary.sessionId,
        ...(title === undefined ? {} : { title }),
        ...(cwd === undefined ? {} : { cwd }),
        live: summary.agentAvailable,
        running: summary.running,
        updatedAt: summary.updatedAt,
        ...(summary.origin === undefined ? {} : { origin: summary.origin }),
        ...(summary.parentSessionId === undefined ? {} : { parentSessionId: summary.parentSessionId }),
        self: summary.sessionId === selfId,
      })
    }
  } else {
    const records = await (query as NonNullable<typeof query>).listSessions(signal)
    signal?.throwIfAborted()
    for (const record of records) {
      rows.push({
        sessionId: record.header.id,
        ...(record.header.cwd === undefined ? {} : { cwd: record.header.cwd }),
        live: record.live || ctx.agents?.get(record.header.id) !== undefined,
        running: false,
        ...(record.header.createdAt === undefined ? {} : { updatedAt: record.header.createdAt }),
        ...(record.header.origin === undefined ? {} : { origin: record.header.origin }),
        ...(record.header.parentSession === undefined ? {} : { parentSessionId: record.header.parentSession }),
        self: record.header.id === selfId,
      })
    }
  }

  const known = new Set(rows.map(row => row.sessionId))
  // A live root Session created outside the listing (a scratch session that has
  // not been persisted yet, for instance) must still be addressable.
  for (const agent of ctx.agents?.list() ?? []) {
    if (known.has(agent.id)) continue
    const header = agent.session?.header
    rows.push({
      sessionId: agent.id,
      ...(header?.cwd === undefined ? {} : { cwd: header.cwd }),
      live: true,
      running: true,
      ...(header?.origin === undefined ? {} : { origin: header.origin }),
      self: agent.id === selfId,
    })
  }

  rows.sort((left, right) =>
    Number(right.self) - Number(left.self)
    || (right.updatedAt ?? 0) - (left.updatedAt ?? 0)
    || left.sessionId.localeCompare(right.sessionId))
  return rows
}

/** One resolved Session reference. */
export type SessionRefResolution =
  | { readonly ok: true; readonly session: SessionRow; readonly how: 'id' | 'title' | 'prefix' }
  | { readonly ok: false; readonly reason: string }

/**
 * Resolve what a human or a peer model wrote into an exact Session id.
 *
 * Codex resolves `codex resume`/`codex queue --thread` against "a UUID or a
 * session name, UUIDs taking precedence". DSH session ids are long, so the
 * same affordance matters here: an exact id wins, then an exact
 * case-insensitive title, then a unique id prefix. An ambiguous title or
 * prefix is refused with the candidates rather than guessed at.
 *
 * @param rows - the complete listing already read for this operation.
 * @param reference - an id, a title, or an id prefix.
 * @returns the matched Session row, or the reason no single one was meant.
 */
export function resolveSessionRef(
  rows: readonly SessionRow[],
  reference: string,
): SessionRefResolution {
  const wanted = reference.trim()
  if (wanted.length === 0) return { ok: false, reason: 'no session reference was given' }

  const folded = wanted.toLowerCase()
  const byTitle: SessionRow[] = []
  const byPrefix: SessionRow[] = []
  for (const row of rows) {
    if (row.sessionId === wanted) return { ok: true, session: row, how: 'id' }
    if (row.title?.toLowerCase() === folded) byTitle.push(row)
    if (row.sessionId.startsWith(wanted)) byPrefix.push(row)
  }
  const [title] = byTitle
  if (byTitle.length === 1 && title !== undefined) return { ok: true, session: title, how: 'title' }
  if (byTitle.length > 1) {
    return { ok: false, reason: `"${wanted}" names ${byTitle.length} sessions. Use a full session ID: ${byTitle.map(row => row.sessionId).join(', ')}` }
  }

  const [prefix] = byPrefix
  if (byPrefix.length === 1 && prefix !== undefined) return { ok: true, session: prefix, how: 'prefix' }
  if (byPrefix.length > 1) {
    return { ok: false, reason: `"${wanted}" is an ambiguous id prefix matching ${byPrefix.length} sessions. Use a full session ID: ${byPrefix.slice(0, 5).map(row => row.sessionId).join(', ')}` }
  }
  return { ok: false, reason: `no session id, title, or id prefix matches "${wanted}"` }
}

/** Read one live Agent's own header for the asking Session. */
export function selfHeader(agent: AgentLike | undefined): SessionHeaderLike | undefined {
  return agent?.session?.header
}
