import { workspaceDirectory } from './workspace-directory.ts'
import { lstat, mkdir, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { AgentLike, HostContext, WorkspaceLike, WorkspaceRegistryLike } from './dsh.ts'
import { FIXED_SCRATCH_NAME, fixedScratchPath } from './scratch-paths.ts'
import type { ScratchWorkspace } from './scratch-wire.ts'

/** Resolve the owned fixed leaf; reading it never creates a directory. */
async function canonicalScratchDirectory(directory: string): Promise<string> {
  const entry = await lstat(directory)
  if (!entry.isDirectory() || entry.isSymbolicLink()
    || (typeof process.getuid === 'function' && entry.uid !== process.getuid())
    || (process.platform !== 'win32' && (entry.mode & 0o022) !== 0)) {
    throw new Error(`scratch directory must be an owned directory without group/other write access: ${directory}`)
  }
  return await realpath(directory)
}

/** Read the configured scratch identity without creating or renaming anything. */
export async function findScratchWorkspace(
  registry: WorkspaceRegistryLike, root: string, signal: AbortSignal,
): Promise<ScratchWorkspace | null> {
  signal.throwIfAborted()
  let path: string
  try {
    path = await canonicalScratchDirectory(fixedScratchPath(root))
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      // The OS may remove the temporary directory while its registration and
      // sessions remain. Identify that exact saved path without recreating it.
      let parent: string
      try { parent = await realpath(resolve(root)) }
      catch (parentError) {
        if (parentError instanceof Error && 'code' in parentError && parentError.code === 'ENOENT') return null
        throw parentError
      }
      signal.throwIfAborted()
      const workspace = registry.list().find(item => workspaceDirectory(registry, item) === join(parent, FIXED_SCRATCH_NAME))
      return workspace === undefined ? null : { workspaceId: workspace.id, path: workspaceDirectory(registry, workspace), title: workspace.title }
    }
    throw error
  }
  signal.throwIfAborted()
  const workspace = await registry.resolveByPath(path)
  return workspace === undefined ? null : { workspaceId: workspace.id, path: workspaceDirectory(registry, workspace), title: workspace.title }
}

/**
 * Ensure one canonical directory and workspace. Existing titles are retained.
 * Cancellation can leave a directory or committed registration for the next retry.
 */
export async function ensureScratchWorkspace(
  registry: WorkspaceRegistryLike, root: string, title: string, signal: AbortSignal,
): Promise<ScratchWorkspace> {
  signal.throwIfAborted()
  const directory = fixedScratchPath(root)
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const path = await canonicalScratchDirectory(directory)
  signal.throwIfAborted()
  const workspace = await registry.create(path, title)
  return { workspaceId: workspace.id, path: workspaceDirectory(registry, workspace), title: workspace.title }
}

interface DirectoryAccess {
  agent: AgentLike
  path: string | null
  host?: unknown
  signal: AbortSignal
}

/** Repair only a vanished leaf. Never create a registration, replace an entry or change permissions. */
async function restoreMissingLeaf(path: string, parent: string, eligible: () => boolean): Promise<void> {
  if (typeof process.getuid !== 'function' || !eligible()) return
  try {
    await lstat(path)
    return
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const info = await lstat(parent)
  if (!info.isDirectory() || await realpath(parent) !== parent) return
  const systemTemp = info.uid === 0 && (info.mode & 0o7777) === 0o1777
    && parent === (process.platform === 'darwin' ? '/private/tmp' : '/tmp')
  if (!systemTemp && (info.uid !== process.getuid() || (info.mode & 0o722) !== 0o700)) return
  if (!eligible()) return
  try {
    await mkdir(path, { mode: 0o700 })
  } catch (error) {
    // A simultaneous validation or another owner may have created the leaf.
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
}

/** The OS can purge a registered scratch while the app is closed or between two turns. */
export function registerScratchRecovery(ctx: HostContext, root: string): void {
  if (!root.trim()) return
  const configured = resolve(root)
  // macOS ships /tmp and /var as aliases. Other symlinks are not automatic repair targets.
  const parent = process.platform === 'darwin' && /^\/(tmp|var)(\/|$)/u.test(configured)
    ? '/private' + configured : configured
  const path = fixedScratchPath(parent)
  const alias = fixedScratchPath(configured)
  ctx.inject(['workspaceRegistry', 'workingDirectory'], async scope => {
    const registry = scope.get('workspaceRegistry') as WorkspaceRegistryLike & {
      resolveBySession?(id: string): WorkspaceLike | undefined
    }
    const working = scope.get('workingDirectory') as { get(session: NonNullable<AgentLike['session']>): string }
    let closed = false
    scope.effect(() => () => { closed = true }, 'session-bridge: scratch recovery')
    const matches = (item: WorkspaceLike) => {
      try { return workspaceDirectory(registry, item) === path } catch { return false }
    }
    const repair = async (access?: DirectoryAccess) => {
      try {
        await restoreMissingLeaf(path, parent, () => {
          if (closed) return false
          if (!access) return registry.list().some(matches)
          const { agent, signal } = access
          if (signal.aborted || !agent.session || agent.session.header?.id !== agent.id) return false
          const current = working.get(agent.session)
          if (current !== path && current !== alias) return false
          const owner = registry.resolveBySession ? registry.resolveBySession(agent.id)
            : registry.list().find(item => item.sessionIds.includes(agent.id))
          return owner !== undefined && matches(owner)
        })
      } catch {
        // Recovery is optional. DSH owns normal validation, diagnostics and cancellation.
      }
    }
    scope.on('working-directory/access', async (request: DirectoryAccess, next: () => Promise<string>) => {
      if (request.path === null && !('host' in request)) await repair(request)
      return next()
    })
    await repair()
  })
}
