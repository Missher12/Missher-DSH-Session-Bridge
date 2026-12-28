import { workspaceDirectory } from './workspace-directory.ts'
import { lstat, mkdir, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { WorkspaceRegistryLike } from './dsh.ts'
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
