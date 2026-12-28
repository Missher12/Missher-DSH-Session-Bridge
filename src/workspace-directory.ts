import { isAbsolute } from 'node:path'

/** Since 0.4 a Workspace holds an Environment id, not a path. Never guess a missing directory. */
export interface WorkspaceLocation {
  readonly path?: string
  readonly defaultEnvironmentId?: string
}
export interface WorkspaceDirectories {
  readonly environments?: { mainDirectory(id: string): string }
}

export function workspaceDirectory(registry: WorkspaceDirectories, workspace: WorkspaceLocation): string {
  const id = workspace.defaultEnvironmentId
  const path = id === undefined ? workspace.path : registry.environments?.mainDirectory(id)
  if (typeof path !== 'string' || !isAbsolute(path)) throw new Error('Workspace directory unavailable')
  return path
}
