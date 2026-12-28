import type { HostContext, WorkspaceRegistryLike } from './dsh.ts';
import type { ScratchWorkspace } from './scratch-wire.ts';
/** Read the configured scratch identity without creating or renaming anything. */
export declare function findScratchWorkspace(registry: WorkspaceRegistryLike, root: string, signal: AbortSignal): Promise<ScratchWorkspace | null>;
/**
 * Ensure one canonical directory and workspace. Existing titles are retained.
 * Cancellation can leave a directory or committed registration for the next retry.
 */
export declare function ensureScratchWorkspace(registry: WorkspaceRegistryLike, root: string, title: string, signal: AbortSignal): Promise<ScratchWorkspace>;
/** The OS can purge a registered scratch while the app is closed or between two turns. */
export declare function registerScratchRecovery(ctx: HostContext, root: string): void;
