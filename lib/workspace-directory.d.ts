/** Since 0.4 a Workspace holds an Environment id, not a path. Never guess a missing directory. */
export interface WorkspaceLocation {
    readonly path?: string;
    readonly defaultEnvironmentId?: string;
}
export interface WorkspaceDirectories {
    readonly environments?: {
        mainDirectory(id: string): string;
    };
}
export declare function workspaceDirectory(registry: WorkspaceDirectories, workspace: WorkspaceLocation): string;
