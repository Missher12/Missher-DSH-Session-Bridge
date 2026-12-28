import type { CommandInvocationLike, HostContext, WorkspaceLike, WorkspaceRegistryLike } from './dsh.ts';
export declare function identity(path: string): Promise<string | undefined>;
export interface CleanupTarget {
    readonly id: string;
    readonly path: string;
    readonly title: string;
    readonly members: string[];
    readonly sessions: string[];
    readonly directory?: string;
}
export declare function scope(target: CleanupTarget): string;
export declare function inspectScratch(ctx: HostContext, registry: WorkspaceRegistryLike, root: string, files: boolean, invocation: CommandInvocationLike): {
    snapshot: () => Promise<{
        owners: readonly WorkspaceLike[];
        locations: Map<string, string>;
        sessionPaths: Map<string, string>;
        blanks: Set<string>;
    }>;
    inspect: (workspace: Pick<WorkspaceLike, "id" | "title" | "path" | "defaultEnvironmentId" | "sessionIds">, state: Awaited<ReturnType<() => Promise<{
        owners: readonly WorkspaceLike[];
        locations: Map<string, string>;
        sessionPaths: Map<string, string>;
        blanks: Set<string>;
    }>>>) => Promise<CleanupTarget | undefined>;
};
