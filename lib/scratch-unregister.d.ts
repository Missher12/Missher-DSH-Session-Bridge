import type { WorkspaceLike, WorkspaceRegistryLike } from './dsh.ts';
export declare function captureMembership(registry: WorkspaceRegistryLike): {
    unchanged: (workspace: WorkspaceLike) => boolean;
    unregister: (id: string, signal: AbortSignal) => Promise<boolean>;
};
