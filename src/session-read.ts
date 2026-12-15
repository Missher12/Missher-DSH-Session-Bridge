/** Passive model-facing history reads for one resolved Session. */
import { listSessionRows, resolveSessionRef } from './catalog.ts'
import type {
  HostContext,
  InspectableSessionLike,
  SessionEventLike,
  SessionHeaderLike,
  SessionMessageLike,
} from './dsh.ts'
import { service, sessionControllerOf, sessionQueryOf } from './dsh.ts'

/** One projected conversation turn. */
export interface TranscriptTurn {
  readonly role: 'user' | 'assistant' | 'context'
  readonly text: string
  /** Logged source kind for a user turn, when present. */
  readonly source?: string
}

/** A bounded read of one Session's current conversation. */
export interface Transcript {
  readonly sessionId: string
  readonly header: SessionHeaderLike
  readonly title?: string
  readonly cwd?: string
  readonly live: boolean
  readonly running: boolean
  /** Oldest-first retained turns. */
  readonly turns: readonly TranscriptTurn[]
  /** Number of visible turns before the requested limit was applied. */
  readonly totalTurns: number
  readonly truncated: boolean
}

interface TextMessage extends SessionMessageLike {
  readonly role: TranscriptTurn['role']
  readonly content: readonly unknown[]
}

interface HistoryWindow {
  readonly headerCwd?: string
  readonly projectedCwd?: string
  readonly total: number
  readonly turns: readonly TranscriptTurn[]
}

interface ProjectionSnapshot {
  readonly values?: Readonly<Record<string, unknown>>
}

interface ProjectionRegistry {
  snapshot(session: InspectableSessionLike, keys: readonly string[]): ProjectionSnapshot
}

function isTextBlock(block: unknown): block is { readonly text: string } {
  if (block === null || typeof block !== 'object') return false
  const content = block as { readonly type?: unknown; readonly text?: unknown }
  return content.type === 'text' && typeof content.text === 'string'
}

// Older surfaces can omit form or use the original plugin identity. Filter
// metadata, never the text: people can quote a reminder verbatim.
const hostPrompts = new Set([
  'runtime-context', 'system-prompt', 'working-directory', 'time-context', 'tmux-context',
  'agent-instructions', 'skill-catalog', 'skill-invocation', 'session-reference', 'plugin-reference',
  'model-selection', 'user-approval', 'plan-mode', 'ptc-mode', 'tools-code-mode', 'tools-ptc',
  'session-auto-resume', 'cordis-host-runner', 'goal', 'schedule', 'tool-jobs', 'tool-goal', 'tool-registry',
  'hooks-codex', 'hooks-claude-code', 'subagent-settled', 'action-cards', 'dsh-session-title-llm',
  'repeat-tool-reminder', 'todo-reminder', 'latest-reminder',
])

function isHostPrompt({ role, source }: SessionMessageLike): boolean {
  if ((role !== 'user' && role !== 'context') || !source || source.form === 'relay') return false
  const producer = source.kind === 'plugin' ? source.plugin : source.kind
  const kind = typeof producer === 'string' ? producer.replace(/^@deepseek-ai\/dsh-/u, '') : ''
  if (kind === 'user' || kind === 'retry' || kind === 'session-bridge' || kind === 'compact-checkpoint') return false
  return hostPrompts.has(kind)
    || source.form === 'snapshot' || source.form === 'catalog' || source.form === 'instructions' || source.form === 'notice' || source.form === 'recall'
}

function hasVisibleText(message: SessionMessageLike): message is TextMessage {
  const { role, content } = message
  return (role === 'user' || role === 'assistant' || role === 'context')
    && Array.isArray(content)
    && content.some(block => isTextBlock(block) && block.text.trim().length > 0)
}

function toTurn({ role, content, source }: TextMessage): TranscriptTurn {
  const text = content.filter(isTextBlock).map(block => block.text).join('\n')
  const kind = role === 'user' ? source?.kind : undefined
  return { role, text, ...(typeof kind === 'string' ? { source: kind } : {}) }
}

/** Count in conversation order, keeping at most the requested window of borrowed messages. */
class RecentTurns {
  private readonly tail: TextMessage[] = []
  private readonly capacity: number
  private total = 0

  constructor(limit: number) {
    this.capacity = Math.ceil(limit)
  }

  include(message: SessionMessageLike | undefined): void {
    if (message === undefined || isHostPrompt(message) || !hasVisibleText(message)) return
    if (this.capacity > 0) this.tail[this.total % this.capacity] = message
    this.total++
  }

  read(): Pick<HistoryWindow, 'total' | 'turns'> {
    const start = this.total > this.tail.length && this.tail.length > 0 ? this.total % this.capacity : 0
    const turns = this.tail.slice(start).map(toTurn)
    for (const message of this.tail.slice(0, start)) turns.push(toTurn(message))
    return { total: this.total, turns }
  }
}

const CHECKPOINT: TextMessage = {
  role: 'context',
  content: [{ type: 'text', text: '[compaction checkpoint]' }],
}

function readEventSurface(events: readonly SessionEventLike[], maxTurns: number): Pick<HistoryWindow, 'total' | 'turns'> {
  const recent = new RecentTurns(maxTurns)
  for (const event of events) {
    if (event === undefined) continue
    switch (event.type) {
      case 'user/message': {
        const message = event.data as Omit<SessionMessageLike, 'role'> | undefined
        recent.include({ role: 'user', content: message?.content, source: message?.source })
        break
      }
      case 'assistant/message': {
        const data = event.data as { readonly message?: { readonly content?: unknown } } | undefined
        recent.include({ role: 'assistant', content: data?.message?.content })
        break
      }
      case 'compaction/checkpoint':
      case 'session/checkpoint':
        recent.include(CHECKPOINT)
        break
    }
  }
  return recent.read()
}

function workingDirectory(snapshot: ProjectionSnapshot | null | undefined): string | undefined {
  const cwd = snapshot?.values?.['workingDirectory']
  return typeof cwd === 'string' && cwd.length > 0 ? cwd : undefined
}

function inspectedDirectory(ctx: HostContext, session: InspectableSessionLike): string | undefined {
  const registry = service<ProjectionRegistry>(ctx, 'sessionProjections')
  if (typeof registry?.snapshot !== 'function') return undefined
  try {
    return workingDirectory(registry.snapshot(session, ['workingDirectory']))
  } catch {
    // Let the controller report projection failures using its established diagnostics.
    return undefined
  }
}

async function captureHistory(
  ctx: HostContext,
  sessionId: string,
  maxTurns: number,
  signal: AbortSignal,
): Promise<HistoryWindow> {
  const query = sessionQueryOf(ctx)
  if (typeof query?.inspectSession === 'function') {
    const captured = await query.inspectSession(sessionId, session => {
      if (typeof session.deriveMessages !== 'function') return undefined
      const recent = new RecentTurns(maxTurns)
      for (const message of session.deriveMessages()) recent.include(message)
      const controller = sessionControllerOf(ctx)
      return {
        ...recent.read(),
        headerCwd: session.header.cwd,
        projectedCwd: typeof controller?.projections === 'function' ? inspectedDirectory(ctx, session) : undefined,
      }
    }, signal)
    if (captured !== undefined) return captured
  }
  if (typeof query?.readSurface !== 'function') {
    throw new Error('session bridge cannot read another session: the session-query service is not mounted '
      + 'with readSurface(); a Host providing sessionQuery.readSurface() or inspectSession() is required')
  }
  const surface = await query.readSurface(sessionId)
  return { ...readEventSurface(surface.events, maxTurns), headerCwd: surface.session.cwd }
}

export async function executeSessionRead(
  ctx: HostContext,
  callerId: string,
  reference: string,
  maxTurns: number,
  signal: AbortSignal,
) {
  const target = resolveSessionRef(await listSessionRows(ctx, callerId, signal), reference)
  if (!target.ok) throw new Error(target.reason)

  const { sessionId, title, cwd: listedCwd, running } = target.session
  const history = await captureHistory(ctx, sessionId, maxTurns, signal)
  const live = ctx.agents?.get(sessionId) !== undefined
  const cwd = (signal.aborted ? undefined : history.projectedCwd)
    ?? workingDirectory(await sessionControllerOf(ctx)?.projections?.({ sessionId }, signal))
    ?? listedCwd
    ?? history.headerCwd
  return {
    session_id: sessionId,
    reference,
    ...(title === undefined ? {} : { title }),
    ...(cwd === undefined ? {} : { cwd }),
    live,
    running,
    total_turns: history.total,
    truncated: history.turns.length < history.total,
    turns: history.turns,
  }
}
