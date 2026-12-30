/**
 * Session lifecycle coordinator. Admission, durable records and Workspace
 * movement have their own owners; this service coordinates their transactions.
 */
import { workspaceDirectory } from './workspace-directory.ts'
import { AsyncLocalStorage } from 'node:async_hooks'
import { lstat, readdir, unlink } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import type { HostContext } from './dsh.ts'
import { warn } from './dsh.ts'
import { admitLifecycleHost, controllerHandle, digest, hasLegacyDeletion, isRc2SessionFile, LEGACY, missing, patchLifecycleMethod, refuse, REVIEWED_RESERVATION, supportsBundledMovement } from './session-lifecycle-host.ts'
import type { Agent, AgentHandle, Agents, Cache, Handle, Header, Lease, LeaseClass, MoveHandle, Persistence, Query, ReservationHost, Workspace } from './session-lifecycle-host.ts'
import { LifecycleJournal, syncDirectory } from './session-lifecycle-journal.ts'
import type { DeletionRecord } from './session-lifecycle-journal.ts'
import { SessionWorkspaceMoves } from './session-workspace-moves.ts'

export { hasLegacyDeletion } from './session-lifecycle-host.ts'
export interface SessionDeletion { deleteSession(id: string): Promise<void> }

interface Ownership { active: boolean; movedClaim?: { original: string; target: string } }

// Retry only a failed startup check, after its hooks have been removed.
// Filesystem errors can clear without a host restart. Unknown service
// implementations and invalid metadata must remain blocked.
const retryableStorageErrors = new Set([
  'EACCES', 'EPERM', 'EBUSY', 'EAGAIN', 'EMFILE', 'ENFILE', 'ENOENT',
  'ENOSPC', 'EDQUOT', 'EROFS', 'EINTR', 'ETIMEDOUT',
])

function startupFailure(error: unknown): 'busy' | 'unavailable' | 'unsupported' | 'failed' {
  if (!(error instanceof Error)) return 'failed'
  if (error.name === 'SessionAlreadyOwnedError') return 'busy'
  if (error.message === 'session/delete-unsupported') return 'unsupported'
  const code = (error as NodeJS.ErrnoException).code
  return code && retryableStorageErrors.has(code) ? 'unavailable' : 'failed'
}

/** Install for a reviewed composition, including the old lifecycle decorator. */
export function registerSessionDeletion(ctx: HostContext) {
  let prepare: ((kind: 'delete' | 'move') => Promise<void>) | undefined
  let available: JsonlDeletion | undefined
  ctx.inject(['sessionPersistence', 'workspaceRegistry', 'sessionProjectionCache', 'sessionQuery', 'sessionController', 'agents', 'sessions'], scope => {
    const controller = scope.get('sessionController') as { deleteSession?: unknown; deleteArchivedSession?: unknown }
    if (!hasLegacyDeletion(controller)
      && (typeof controller.deleteSession === 'function' || typeof controller.deleteArchivedSession === 'function')) return
    scope.effect(() => {
      let adapter: JsonlDeletion | undefined
      let closing = false
      let retry = false
      const initialize = async () => {
        try {
          adapter = new JsonlDeletion(scope)
          await adapter.initialize()
          if (!closing) available = adapter
          return 'ready' as const
        } catch (error) {
          await adapter?.dispose()
          adapter = undefined
          const failure = startupFailure(error)
          retry = failure === 'busy' || failure === 'unavailable'
          warn(scope, `session-bridge: deletion companion unavailable: ${String(error)}`)
          return failure
        }
      }
      let pending = initialize()
      const ensure = async (kind: 'delete' | 'move') => {
        if (retry && !closing) {
          retry = false
          pending = initialize()
        }
        // Concurrent probes share this attempt. Never replay a deletion request.
        const state = await pending
        if (state !== 'ready' && state !== 'unsupported') throw new Error(`session/${kind}-${state}`)
      }
      prepare = ensure
      return async () => {
        closing = true
        if (prepare === ensure) {
          prepare = undefined
          available = undefined
        }
        await pending
        await adapter?.dispose()
      }
    }, 'session-bridge: deletion companion')
  })
  return Object.assign(() => available, { ready: (kind: 'delete' | 'move' = 'delete') => prepare?.(kind) })
}

/** One reviewed service instance; exported for genuine Host integration checks. */
export class JsonlDeletion implements SessionDeletion {
  private readonly persistence: Persistence
  private readonly workspace: Workspace
  private readonly query: Query
  private readonly cache: Cache | undefined
  private readonly agents: Agents
  private readonly legacy: boolean
  // Revision-aware JSONL protocol used by both 0.3 and 0.4.
  private readonly rc2: boolean
  private readonly reservationHost?: ReservationHost
  private readonly reserving = new AsyncLocalStorage<string>()
  private readonly removedHeaders = new Set<string>()
  private leaseClass?: LeaseClass
  private journal!: LifecycleJournal
  private movement?: SessionWorkspaceMoves
  private openWriter?: (id: string) => Promise<MoveHandle>
  private closing = false
  private tail: Promise<unknown> = Promise.resolve()
  private readonly pending = new Set<Promise<unknown>>()
  private readonly mutating = new Set<string>()
  private readonly handles = new Map<string, AgentHandle>()
  private readonly ownership = new AsyncLocalStorage<Ownership>()
  private readonly restore: (() => void)[] = []

  constructor(private readonly ctx: HostContext) {
    const bound = admitLifecycleHost(ctx)
    this.persistence = bound.persistence
    this.workspace = bound.workspace
    this.query = bound.query
    this.cache = bound.cache
    this.agents = bound.agents
    this.legacy = bound.legacy
    this.rc2 = bound.rc2
    this.reservationHost = bound.reservationHost
  }

  async initialize(): Promise<void> {
    const supportsMove = await supportsBundledMovement(this.ctx, this.rc2, this.reservationHost)
    this.journal = await LifecycleJournal.open(this.persistence.root)
    this.guardStorage()
    this.captureOwnership()

    await this.inLineage(async () => {
      if (supportsMove && !this.legacy && this.ctx.get('workingDirectory') !== undefined) {
        this.movement = new SessionWorkspaceMoves({
          workspace: this.workspace,
          explicitMembership: this.reservationHost !== undefined,
          directoryEvent: this.rc2 ? 'workspace-root/change' : 'working-directory/change',
          journal: this.journal,
          openWriter: id => this.openWriter!(id),
          assertIdle: async id => {
            await this.assertStoredIdle(id, 'move')
            if (this.rc2) await this.assertNoActivity(id, 'move')
          },
          restoreWith: dispose => this.restore.push(dispose),
        })
        await this.movement.initialize(this.ctx)
      }
      for await (const record of this.journal.deletions()) {
        if (this.reservationHost) this.removedHeaders.add(record.id)
        if (record.done) continue
        try { await this.complete(record) } catch (error) {
          if (!(error instanceof Error) || error.message !== 'session/delete-cleanup-pending') throw error
          warn(this.ctx, 'session-bridge: cleanup pending for ' + record.id)
        }
      }
      const movement = this.movement
      if (movement === undefined) return
      for (const record of movement.pendingMoves()) {
        if (await this.journal.deletion(record.id)) continue
        try { await movement.complete(record.id, record.target) }
        catch (error) { warn(this.ctx, 'session-bridge: move pending for ' + record.id + ': ' + String(error)) }
      }
    })
  }

  deleteSession(id: string): Promise<void> {
    return this.mutate(id, 'delete', async () => {
      const existing = await this.journal.deletion(id)
      if (existing !== undefined) { if (!existing.done) await this.complete(existing); return }
      await this.releaseIdle(id, 'delete', () => this.assertNoChildren(id))
      if (this.reservationHost) return this.deleteReserved(id)
      await this.withDeletionWriter(id, async () => {
        const found = await this.persistence.findLog(id)
        if (found === undefined) refuse('not-found')
        return this.journal.sessionDirectory(relative(resolve(this.persistence.root), dirname(found.currentPath)))
      }, async directory => {
        await this.assertStoredIdle(id, 'delete')
        await this.artifacts(directory)
        // A background job can start while the controller drains or the
        // writer lease is acquired. Recheck before recording durable intent.
        if (this.rc2) await this.assertNoActivity(id, 'delete')
        const record: DeletionRecord = { version: 1, id, directory: relative(this.journal.root, directory), done: false }
        await this.journal.writeDeletion(record)
        await this.cleanup(record, directory)
      })
    })
  }

  get canMove(): boolean { return this.movement?.available === true }

  moveSession(id: string, target: string): Promise<void> {
    return this.mutate(id, 'move', async () => {
      const movement = this.movement
      if (!movement?.available) throw new Error('session/move-unsupported')
      if (await this.journal.deletion(id)) throw new Error('session/move-not-found')
      const workspace = this.workspace.get(target)
      if (workspace === undefined) throw new Error('session/move-target-missing')
      if (workspace.sessionIds.includes(id) && !movement.isPending(id)) return
      await this.releaseIdle(id, 'move')
      await movement.complete(id, target)
    })
  }

  private async mutate(id: string, kind: 'delete' | 'move', action: () => Promise<void>): Promise<void> {
    if (this.closing || this.mutating.has(id)) throw new Error(`session/${kind}-busy`)
    this.mutating.add(id)
    const operation = this.inLineage(action)
    this.pending.add(operation)
    try { await operation } finally { this.pending.delete(operation); this.mutating.delete(id) }
  }

  private async assertNoActivity(id: string, kind: 'delete' | 'move'): Promise<void> {
    const ctx = this.ctx as HostContext & {
      waterfall(name: string, request: { sessionId: string }, fallback: () => Promise<unknown[]>): Promise<unknown[]>
    }
    if ((await ctx.waterfall('workspace/session-activity', { sessionId: id }, async () => [])).length) {
      throw new Error(`session/${kind}-active`)
    }
  }

  /** Refuse queued or background work before releasing the API controller's writer. */
  private async releaseIdle(id: string, kind: 'delete' | 'move', beforeRelease?: () => Promise<void>): Promise<void> {
    const active = (agent: Agent): boolean => agent.status === 'running' || !!(agent.inbox.nextTurn.length || agent.inbox.nextStep.length)
    const agent = this.agents.get(id)
    const handle = this.handles.get(id) ?? (this.rc2 && agent ? controllerHandle(this.ctx, agent, this.reservationHost) : undefined)
    const owned = () => new Error(kind === 'delete' ? 'session/delete-owned' : 'session/move-busy')
    if (agent !== undefined) {
      if (active(agent)) throw new Error(`session/${kind}-active`)
      if (handle?.agent !== agent) throw owned()
    }
    await this.assertNoActivity(id, kind)
    await beforeRelease?.()
    if (agent !== undefined && this.agents.get(id) === agent && handle !== undefined) {
      if (this.rc2) {
        // Newly created blank sessions have no log until explicitly flushed.
        // Do this while the controller still owns the original writer.
        const sessions = this.ctx.get('sessions') as { flush(session: Agent['session']): Promise<boolean> }
        if (!await sessions.flush(agent.session)) throw owned()
        await this.assertNoActivity(id, kind)
        if (this.agents.get(id) !== agent) throw owned()
      }
      if (active(agent)) throw new Error(`session/${kind}-active`)
      await handle.dispose()
      this.handles.delete(id)
    }
    const sessions = this.ctx.get('sessions') as { get(id: string): unknown }
    if (this.agents.get(id) !== undefined || sessions.get(id) !== undefined) throw owned()
  }

  async dispose(): Promise<void> {
    this.closing = true
    await Promise.allSettled([...this.pending, this.tail])
    for (const restore of this.restore.reverse()) restore()
    this.restore.length = 0
    this.handles.clear()
  }

  private wrap<T extends object, K extends keyof T>(target: T, key: K,
    wrap: (original: (...args: never[]) => unknown) => (...args: never[]) => unknown, reviewedWrapper?: string): void {
    this.restore.push(patchLifecycleMethod(target, key, wrap, reviewedWrapper))
  }

  private guardStorage(): void {
    const adapter = this
    // The journal hides every historical/compressed generation during recovery.
    this.wrap(this.persistence, 'findLog', original => async function (this: Persistence, id: string, ...args: never[]) {
      if (adapter.reserving.getStore() !== id && await adapter.journal.deletion(id)) return undefined
      return Reflect.apply(original, this, [id, ...args])
    })
    type Artifact = { header: Header }
    type Catalog = Artifact[] | { artifacts: Artifact[]; revisions: readonly unknown[] }
    const backend = this.persistence as Persistence & {
      create(header: Header, options?: unknown): Promise<Handle>
      listArtifacts(signal?: AbortSignal): Promise<Catalog>
    }
    this.wrap(backend, 'listArtifacts', original => async function (this: Persistence, ...args: never[]) {
      const catalog = await Reflect.apply(original, this, args) as Catalog
      const rows = Array.isArray(catalog) ? catalog : catalog.artifacts
      const hidden = await adapter.journal.deletionFilter()
      if (!hidden) return catalog
      const artifacts = rows.filter(row => !hidden(row.header.id))
      return Array.isArray(catalog) ? artifacts : { ...catalog, artifacts }
    })
    this.wrap(backend, 'open', original => {
      this.openWriter = id => Reflect.apply(original, backend, [id, 'write']) as Promise<MoveHandle>
      return async function (this: Persistence, id: string, ...args: never[]) {
        // Cold queue validation uses the Host's ordinary read-only observation
        // under the acquired writer lease. Once intent is recorded, hide it.
        if ((args[0] === 'write' && adapter.mutating.has(id)) || await adapter.journal.deletion(id)) refuse('busy')
        if (args[0] === 'write' && adapter.movement?.isPending(id)) throw new Error('session/move-cleanup-pending')
        return Reflect.apply(original, this, [id, ...args])
      }
    })
    this.wrap(backend, 'create', original => function (this: Persistence, header: Header, ...args: never[]) {
      const receiver = this
      return adapter.inLineage(async () => {
        if (adapter.closing || adapter.mutating.has(header.id) || await adapter.journal.deletion(header.id)) refuse('busy')
        if (header.parentSession !== undefined && (await adapter.journal.deletion(header.parentSession)
          || await adapter.persistence.stat(header.parentSession) === undefined)) refuse('not-found')
        const handle = await Reflect.apply(original, receiver, [header, ...args]) as Handle
        // A child must be visible to another process before releasing the lineage lock.
        if (header.parentSession !== undefined) {
          try { await handle.flush() } catch (error) { await handle.close(); throw error }
        }
        return handle
      })
    })
    if (this.reservationHost) {
      // 0.4 indexes headers synchronously. Do not turn a registry write into
      // an unobserved promise or reinsert a stale batch after deletion.
      const workspace = this.workspace as Workspace & { indexHeaders(headers: readonly Header[]): void }
      this.wrap(workspace, 'indexHeaders', original => function (this: Workspace, headers: readonly Header[]) {
        return Reflect.apply(original, this, [headers.filter(header => !adapter.removedHeaders.has(header.id))])
      })
    } else if (this.rc2) {
      // In 0.3 the single-header insertion is synchronous and requires the
      // resolved cwd. Keep that operation intact and guard the batch instead.
      const workspace = this.workspace as Workspace & { indexHeaders(headers: readonly Header[]): Promise<void> }
      this.wrap(workspace, 'indexHeaders', original => async function (this: Workspace, headers: readonly Header[]) {
        await Reflect.apply(original, this, [headers])
        const hidden = await adapter.journal.deletionFilter()
        if (hidden) {
          for (const header of headers) {
            if (hidden(header.id)) adapter.forgetHeader(header.id)
          }
        }
      })
    } else {
      const workspace = this.workspace as Workspace & { indexHeader(header: Header): Promise<void> }
      this.wrap(workspace, 'indexHeader', original => async function (this: Workspace, header: Header) {
        if (!await adapter.journal.deletion(header.id)) await Reflect.apply(original, this, [header])
        // indexHeader has an async realpath: do not reinsert a concurrently deleted header.
        if (await adapter.journal.deletion(header.id)) adapter.forgetHeader(header.id)
      })
    }
    if (this.cache !== undefined) {
      const cache = this.cache as Cache & { put(id: string, ...args: never[]): Promise<void> }
      this.wrap(cache, 'put', original => async function (this: Cache, id: string, ...args: never[]) {
        if (!await adapter.journal.deletion(id)) return Reflect.apply(original, this, [id, ...args])
      })
    }
  }

  private captureOwnership(): void {
    const adapter = this
    const controller = this.ctx.get('sessionController') as { agents?: object; commands?: object }
    // Minimal non-Agent compositions can delete only cold Sessions. Real API
    // controllers expose these exact owners; other owners remain non-disposable.
    if (controller.agents === undefined) return
    const owners: [object, string][] = ['resolve', 'claim', 'createMinted'].map(key => [controller.agents!, key])
    // In 0.4 both normal forks and side conversations publish through forkSession.
    if (controller.commands !== undefined) owners.push([controller.commands, this.reservationHost ? 'forkSession' : 'fork'])
    for (const [owner, key] of owners) {
      this.wrap(owner as Record<string, unknown>, key, original => function (this: object, ...args: never[]) {
        if ((key === 'resolve' || key === 'claim') && adapter.mutating.has(args[0]!)) refuse('busy')
        const claim = adapter.ownership.getStore()
        const movedClaim = claim?.active ? claim.movedClaim : undefined
        if (key === 'createMinted' && movedClaim && movedClaim.original === args[0]) {
          // The native claim may decline reuse. Its fresh Session must still
          // be created in the requested target, not at the old header path.
          return Reflect.apply(original, this, [movedClaim.target, ...args.slice(1)])
        }
        const token: Ownership = { active: true }
        return adapter.ownership.run(token, async () => {
          try {
            if (key === 'claim' && adapter.canMove) {
              const id: string = args[0]!
              const request = args[1]! as { cwd: string }
              const workspace = adapter.movement?.completedWorkspace(id)
              if (workspace && workspaceDirectory(adapter.workspace, workspace) === request.cwd && workspace.sessionIds.includes(id)) {
                const header = adapter.agents.get(id)?.session.header ?? (await adapter.persistence.stat(id))?.header
                if (header?.cwd !== undefined && header.cwd !== request.cwd) {
                  // Restoring an existing blank Session checks immutable cwd.
                  // Only a matching, durable target membership authorizes reuse.
                  token.movedClaim = { original: header.cwd, target: request.cwd }
                  return await Reflect.apply(original, this, [id, { ...request, cwd: header.cwd }])
                }
              }
            }
            return await Reflect.apply(original, this, args)
          } finally { token.active = false }
        })
      }, this.legacy && key !== 'fork' ? LEGACY.owner : undefined)
    }
    const factories = this.rc2 ? ['create', 'resume', 'createFromData'] : ['create', 'resume']
    for (const key of factories) {
      this.wrap(this.agents as Agents & Record<typeof key, unknown>, key, original => async function (this: object, ...args: never[]) {
        const handle = await Reflect.apply(original, this, args) as AgentHandle
        if (adapter.ownership.getStore()?.active) adapter.handles.set(handle.agent.id, handle)
        return handle
      }, this.legacy ? LEGACY.registry : undefined)
    }
    this.restore.push(this.ctx.on('agent/disposed', ((event: { agent: Agent }) => {
      if (this.handles.get(event.agent.id)?.agent === event.agent) this.handles.delete(event.agent.id)
    }) as never))
  }

  private inLineage<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.tail.then(async () => {
      let lease: Lease | undefined
      for (let attempt = 0; lease === undefined; attempt++) {
        try { lease = await this.persistence.acquireLease('session-bridge-lineage', undefined, this.journal.lockDirectory) }
        catch (error) {
          if (!(error instanceof Error) || error.name !== 'SessionAlreadyOwnedError' || attempt >= 99) throw error
          await delay(50)
        }
      }
      try {
        if (this.legacy && this.leaseClass === undefined) {
          const constructor = Object.getPrototypeOf(lease).constructor as LeaseClass
          if (digest(constructor.toString()) !== LEGACY.lease) refuse('unsupported')
          this.leaseClass = constructor
        }
        return await operation()
      } finally { await lease.release() }
    })
    this.tail = result.catch(() => {})
    return result
  }

  private async artifacts(directory: string): Promise<string[]> {
    const files = []
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.name === 'session.lock' && entry.isFile()) continue
      if (this.legacy && entry.isFile() && ['session.lifecycle.lock', 'session.deleted'].includes(entry.name)) continue
      const recognized = this.rc2
        ? isRc2SessionFile(entry.name, this.persistence.compression)
        : /^session\.(?:v\d+\.jsonl(?:\.zstd)?|migration\.[\w-]+\.jsonl(?:\.zstd)?\.tmp)$/u.test(entry.name)
          || (this.legacy && /^session\.deleted\.\d+\.[a-f0-9]{12}$/u.test(entry.name))
      if (!entry.isFile() || !recognized) refuse('unsafe')
      files.push(join(directory, entry.name))
    }
    return files
  }

  /**
   * DSH 0.4's registry deletion expands to descendants and stops tasks.
   * Reserve exactly one JSONL writer instead. Even during recovery the
   * reservation must identify the same canonical directory as our journal.
   */
  private async deleteReserved(id: string, previous?: DeletionRecord): Promise<void> {
    const storage = this.persistence as Persistence & {
      locate(header: Header): { path: string }
      reserveDeletion(id: string): Promise<Lease & { id: string; dir?: string; delete(): Promise<void> }>
    }
    // The host looks up the log internally. Let only its reservation read a
    // pending log while ordinary readers continue to see the tombstone.
    const reservation = await this.reserving.run(id, () => storage.reserveDeletion(id))
    try {
      if (reservation.id !== id || digest(Object.getPrototypeOf(reservation).constructor.toString()) !== REVIEWED_RESERVATION
        || Object.hasOwn(reservation, 'delete')) refuse('unsupported')
      const dir = reservation.dir
      if (dir === undefined) {
        if (!previous) refuse('not-found')
        // The host atomically renamed the directory before a crash. Only
        // finish the references if the original directory really is absent.
        const remaining = await this.journal.sessionDirectory(previous.directory).catch(error => {
          if (!missing(error)) throw error
        })
        if (remaining && (await this.artifacts(remaining)).length) refuse('unsafe')
        return await this.finishReserved(previous)
      }
      const path = relative(this.journal.root, dir)
      if (previous && path !== previous.directory) refuse('unsafe')
      if (await this.journal.sessionDirectory(path) !== dir
        || basename(dir) !== basename(dirname(storage.locate({ id }).path))) refuse('unsafe')
      if (!previous) {
        const header = (await storage.stat(id))?.header
        if (header?.id !== id) refuse('unsafe')
        await this.assertStoredIdle(id, 'delete')
        await this.assertNoChildren(id)
        await this.assertNoActivity(id, 'delete')
      }
      // A reservation removes the entire directory. Reject extra entries,
      // symlinks and unsupported generations before making intent durable.
      if (!(await this.artifacts(dir)).length) refuse('unsafe')
      const record = previous ?? { version: 1, id, directory: path, done: false }
      if (!previous) await this.journal.writeDeletion(record)
      this.removedHeaders.add(id)
      await this.finishReserved(record, async () => {
        await this.artifacts(dir)
        await reservation.delete()
        await syncDirectory(dirname(dir))
      })
    } finally { await reservation.release() }
  }

  private async finishReserved(record: DeletionRecord, remove?: () => Promise<void>): Promise<void> {
    const workspace = this.workspace as Workspace & {
      forgetDeletedSessions(ids: readonly string[]): Promise<{ gone: string[]; remaining: string[] }>
      announceDeletion(ids: readonly string[]): void
    }
    try {
      await remove?.()
      const { gone, remaining } = await workspace.enqueueOperation(() => workspace.forgetDeletedSessions([record.id]))
      if (remaining.length || gone.length !== 1 || gone[0] !== record.id) refuse('busy')
      await this.clearIndexes(record)
      workspace.announceDeletion(gone)
    } catch (error) {
      throw new Error('session/delete-cleanup-pending', { cause: error })
    }
  }

  private async complete(record: DeletionRecord): Promise<void> {
    if (this.reservationHost) return this.deleteReserved(record.id, record)
    const directory = await this.journal.sessionDirectory(record.directory)
    await this.withDeletionWriter(record.id, () => directory, path => this.cleanup(record, path))
  }

  private async withDeletionWriter(
    id: string, locateDirectory: () => string | Promise<string>, run: (directory: string) => Promise<void>,
  ): Promise<void> {
    this.persistence.tracker.claimWrite(id)
    let lease: Lease | undefined
    let lifecycle: Lease | undefined
    try {
      const directory = await locateDirectory()
      if (this.rc2) {
        // Replays must match the native encoded session ID even when the
        // current generation has already been removed by an interrupted run.
        const storage = this.persistence as Persistence & { locate(header: Header): { path: string } }
        if (basename(directory) !== basename(dirname(storage.locate({ id }).path))) refuse('unsafe')
      }
      if (this.legacy) {
        lifecycle = await this.leaseClass!.acquire(directory, id, 'session.lifecycle.lock')
        await this.assertNoChildren(id)
      }
      lease = await this.persistence.acquireLease(id, undefined, directory)
      await run(directory)
    } finally {
      try { await lease?.release() } finally {
        try { await lifecycle?.release() } finally { this.persistence.tracker.releaseClaim(id) }
      }
    }
  }

  private async cleanup(record: DeletionRecord, directory: string): Promise<void> {
    try {
      if (this.legacy) await this.persistence.writeDeletionTombstone!(directory, record.id)
      for (const path of await this.artifacts(directory)) await unlink(path)
      await syncDirectory(directory)
      this.persistence.coldLogMemo.delete(record.id)
      this.persistence.migrationPreparations.delete(record.id)
      if (this.legacy) {
        this.forgetHeader(record.id)
        // The legacy owner also clears durable move overrides and its journal.
        await this.workspace.detachSession!(record.id)
      } else await this.workspace.enqueueOperation(async () => {
        this.forgetHeader(record.id)
        for (const workspace of this.workspace.list()) await workspace.detachSession(record.id)
        const state = this.workspace.requireState()
        if (state.archivedSessionIds.includes(record.id) || state.pinnedSessionIds.includes(record.id)) {
          await this.workspace.setState({ ...state,
            archivedSessionIds: state.archivedSessionIds.filter(id => id !== record.id),
            pinnedSessionIds: state.pinnedSessionIds.filter(id => id !== record.id) })
        }
      })
      await this.clearIndexes(record)
    } catch (error) {
      throw new Error('session/delete-cleanup-pending', { cause: error })
    }
  }

  private async clearIndexes(record: DeletionRecord): Promise<void> {
    await this.cache?.requireTable().delete(record.id)
    this.query._observations.cache.delete(record.id)
    // An unopened in-memory/disabled search index contains nothing to erase.
    const storedIndex = this.query.config.path !== ':memory:'
      && await lstat(this.query.config.path).then(() => true, error => { if (missing(error)) return false; throw error })
    if (this.query._db !== undefined || storedIndex) await this.query._serialized(undefined, async () => {
      await this.query._ensureReady()
      await this.query._reconcile()
    })
    await this.movement?.forget(record.id)
    await this.journal.writeDeletion({ ...record, done: true })
  }

  private async assertNoChildren(id: string): Promise<void> {
    if (this.reservationHost) {
      const live = this.ctx.get('sessions') as { list(): { header: Header }[] }
      const headers = live.list().map(item => item.header)
      if (headers.some(header => header.parentSession === id)) refuse('has-children')
      const header = headers.find(header => header.id === id) ?? (await this.persistence.stat(id))?.header
      if (header?.origin === 'subagent' && header.parentSession && (headers.some(h => h.id === header.parentSession)
        || await this.persistence.stat(header.parentSession))) refuse('owned')
    }
    if ((await this.persistence.list()).some(row => row.header.parentSession === id)
      || this.agents.list().some(item => item.session.header.parentSession === id)) refuse('has-children')
  }

  /** The Host can retain a queue after its Agent goes cold. Never wake it here. */
  private async assertStoredIdle(id: string, kind: 'delete' | 'move'): Promise<void> {
    const observation = await this.query.observeSession(id)
    try {
      const values = observation.projections?.values
      const inbox = values?.inbox
      // 0.4.1 can remove input from the queue before committing its user/message.
      const admitting = this.reservationHost === '0.4.1-alpha.1' ? values?.admitting?.admitting : []
      if (inbox?.['next-turn'].length || inbox?.['next-step'].length || admitting?.length) {
        throw new Error(`session/${kind}-active`)
      }
      if ((!inbox || !Array.isArray(admitting)) && observation.events.some(event => event.type === 'agent/inbox/spliced')) {
        throw new Error(kind === 'delete' ? 'session/delete-unsafe' : 'session/move-unsupported')
      }
    } finally { observation[Symbol.dispose]() }
  }

  private forgetHeader(id: string): void {
    this.workspace.headers.delete(id)
    this.workspace.sessionPaths.delete(id)
    this.workspace.missingSessionPaths.delete(id)
    this.workspace.invalidSessionPaths.delete(id)
  }
}
