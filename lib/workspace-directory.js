import { isAbsolute } from 'node:path';
export function workspaceDirectory(registry, workspace) {
    const id = workspace.defaultEnvironmentId;
    const path = id === undefined ? workspace.path : registry.environments?.mainDirectory(id);
    if (typeof path !== 'string' || !isAbsolute(path))
        throw new Error('Workspace directory unavailable');
    return path;
}
