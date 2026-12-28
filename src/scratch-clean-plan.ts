import { workspaceDirectory } from './workspace-directory.ts'
import { lstat, realpath } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { sessionControllerOf } from './dsh.ts'
import type { CommandInvocationLike, HostContext, SessionSummaryLike, WorkspaceLike, WorkspaceRegistryLike } from './dsh.ts'
import { FIXED_SCRATCH_NAME } from './scratch-paths.ts'

function inside(parent: string, path: string): boolean {
  const suffix = relative(parent, path)
  return suffix === '' || (!isAbsolute(suffix) && suffix !== '..' && !suffix.startsWith('..' + sep))
}

export async function identity(path: string): Promise<string | undefined> {
  try {
    const info = await lstat(path, { bigint: true })
    if (!info.isDirectory() || !info.ino || relative(path, await realpath(path)) !== '') return undefined
    return [info.dev, info.ino, info.birthtimeNs].join(':')
  } catch {
    return undefined
  }
}

export interface CleanupTarget {
  readonly id: string
  readonly path: string
  readonly title: string
  readonly members: string[]
  readonly sessions: string[]
  readonly directory?: string
}

export function scope(target: CleanupTarget): string {
  return JSON.stringify([target.id, target.path, target.members, target.sessions, target.directory])
}

export function inspectScratch(
  ctx: HostContext, registry: WorkspaceRegistryLike, root: string, files: boolean, invocation: CommandInvocationLike,
) {
  const { signal } = invocation
  const fixed = join(root, FIXED_SCRATCH_NAME)
  const eligiblePath = (path: string) => path !== root && inside(root, path)
    && basename(path).startsWith('dsh-') && basename(path) !== FIXED_SCRATCH_NAME && !inside(fixed, path)

  const controller = sessionControllerOf(ctx)
  const readSessions = async (): Promise<readonly SessionSummaryLike[]> => {
    try {
      const result = await controller?.list({}, signal)
      if (!result && files) throw new Error('Cannot verify session activity for file deletion')
      return result?.items ?? []
    } catch (error) {
      signal.throwIfAborted()
      if (files) throw error
      return [] // Without the listing only empty registrations qualify for sidebar cleanup.
    }
  }

  // Resolve each distinct path once per snapshot. The Session header can use
  // the configured alias (e.g. /tmp) while the registry uses its real path.
  const snapshot = async () => {
    const rows = await readSessions()
    const owners = registry.list()
    const locations = new Map<string, string>()
    const sessionPaths = new Map<string, string>()
    if (files) {
      for (const row of rows) {
        const cwd = row.projections?.values?.workingDirectory ?? row.cwd
        if (typeof cwd === 'string' && isAbsolute(cwd)) sessionPaths.set(row.sessionId, cwd)
      }
      const paths = new Set([...owners.map(owner => workspaceDirectory(registry, owner)), ...sessionPaths.values()])
      await Promise.all([...paths].map(async path => {
        locations.set(path, await realpath(path).catch(() => resolve(path)))
      }))
    }
    return { owners, locations, sessionPaths, blanks: new Set(rows.filter(row => row.blank && !row.running).map(row => row.sessionId)) }
  }

  const inspect = async (workspace: Pick<WorkspaceLike, 'id' | 'title' | 'path' | 'defaultEnvironmentId' | 'sessionIds'>,
    state: Awaited<ReturnType<typeof snapshot>>): Promise<CleanupTarget | undefined> => {
    const { id, title } = workspace
    const path = resolve(workspaceDirectory(registry, workspace))
    if (!eligiblePath(path)) return
    // Directory users and registered members can overlap. A new attachment
    // must invalidate file confirmation even when the directory user was known.
    const members = [...workspace.sessionIds].sort()
    const sessions = new Set(members)
    let directory: string | undefined
    if (files) {
      directory = await identity(path)
      if (!directory) return
      for (const other of state.owners) {
        const otherPath = workspaceDirectory(registry, other)
        if (other.id !== id && (inside(path, otherPath) || inside(path, state.locations.get(otherPath)!))) return
      }
      for (const [sessionId, cwd] of state.sessionPaths) {
        if (inside(path, cwd) || inside(path, state.locations.get(cwd)!)) sessions.add(sessionId)
      }
    }
    for (const sessionId of sessions) {
      if (!state.blanks.has(sessionId) || sessionId === invocation.agent?.id) return
      if ((await ctx.waterfall?.('workspace/session-activity', { sessionId }, async () => []))?.length) return
      const agent = ctx.agents?.get(sessionId)
      if (agent?.status === 'running' || agent?.inbox?.nextTurn.length || agent?.inbox?.nextStep.length) return
      if (!agent && controller?.projections) {
        const projections = await controller.projections({ sessionId }, signal)
        if (!projections) return
        const metadata = projections.values?.sessionListMetadata as { blank?: boolean } | undefined
        const inbox = projections.values?.inbox as Record<string, unknown> | undefined
        if (metadata?.blank === false || ['next-turn', 'next-step'].some(key => {
          const queue = inbox?.[key]
          return Array.isArray(queue) && queue.length > 0
        })) return
      }
    }
    return { id, title, path, members, sessions: [...sessions].sort(), ...(directory ? { directory } : {}) }
  }

  return { snapshot, inspect }
}
