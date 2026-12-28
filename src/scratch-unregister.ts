import { workspaceDirectory } from './workspace-directory.ts'
import type { WorkspaceLike, WorkspaceRegistryLike } from './dsh.ts'

// DSH 0.2.2-rc.5 and 0.3.0-rc.1 serialize registry order separately from
// Workspace.attachSession. The public delete(id) has no conditional variant.
interface WorkspaceTable {
  readonly host: { enqueue<T>(job: () => Promise<T>): Promise<T> }
  get(id: string): Pick<WorkspaceLike, 'path' | 'defaultEnvironmentId' | 'sessionIds'> | undefined
  delete(id: string): Promise<boolean>
}

interface QueuedRegistry extends WorkspaceRegistryLike {
  enqueueOperation<T>(job: () => Promise<T>): Promise<T>
  deleteKnown(id: string): Promise<boolean>
  requireTable(): WorkspaceTable
  setState(state: unknown): Promise<void>
}

export function captureMembership(registry: WorkspaceRegistryLike) {
  // Entities are mutable. Copy their membership before the first asynchronous
  // lookup, including blank sessions that would otherwise qualify for cleanup.
  const initial = new Map(registry.list().map(workspace => [workspace.id, {
    workspace, path: workspaceDirectory(registry, workspace), environment: workspace.defaultEnvironmentId, members: new Set(workspace.sessionIds),
  }]))

  function matches(id: string, record: ReturnType<WorkspaceTable['get']>): boolean {
    const before = initial.get(id)
    if (!before || !record || record.defaultEnvironmentId !== before.environment
      || workspaceDirectory(registry, record) !== before.path) return false
    const ids = record.sessionIds
    return ids.length === before.members.size && ids.every(member => before.members.has(member))
  }

  function unchanged(workspace: WorkspaceLike): boolean {
    return initial.get(workspace.id)?.workspace === workspace && matches(workspace.id, workspace)
  }

  async function unregister(id: string, signal: AbortSignal): Promise<boolean> {
    const owner = registry as QueuedRegistry
    const before = initial.get(id)
    const unavailable = 'Cannot safely verify workspace membership on this Host. Workspace kept.'
    if (typeof owner.enqueueOperation !== 'function' || typeof owner.deleteKnown !== 'function'
      || typeof owner.requireTable !== 'function' || typeof owner.setState !== 'function') throw new Error(unavailable)

    return owner.enqueueOperation(async () => {
      const table = owner.requireTable()
      if (typeof table?.host?.enqueue !== 'function' || typeof table.get !== 'function'
        || typeof table.delete !== 'function') throw new Error(unavailable)
      const check = () => {
        signal.throwIfAborted()
        if (!matches(id, table.get(id))) throw new Error('Workspace membership changed')
      }
      if (!before || owner.get(id) !== before.workspace) throw new Error('Workspace changed')
      check()

      // Use per-call receivers only. No Host method is replaced. The native
      // delete keeps its own ordering, rollback and notifications. Recheck in
      // the actual table write slot, after any earlier queued attachment and
      // before the delete can commit. Throwing here invokes native rollback.
      const guardedHost = Object.create(table.host, {
        enqueue: { value: (job: () => Promise<boolean>) => table.host.enqueue(() => {
          check()
          return job()
        }) },
      })
      const guardedTable = Object.create(table, { host: { value: guardedHost } })
      const receiver = Object.create(owner, {
        requireTable: { value: () => guardedTable },
        setState: { value: owner.setState.bind(owner) },
      })
      return owner.deleteKnown.call(receiver, id)
    })
  }
  return { unchanged, unregister }
}
