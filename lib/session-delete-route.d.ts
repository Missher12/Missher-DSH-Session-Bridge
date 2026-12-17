import type { HostContext } from './dsh.ts';
import type { SessionDeletion } from './session-deletion.ts';
type DeletionProvider = (() => SessionDeletion | undefined) & {
    ready?: () => Promise<void> | undefined;
};
/** Use an admitted transaction to permanently delete the addressed session. */
export declare function registerSessionDeleteRoute(ctx: HostContext, fallback?: DeletionProvider): void;
export {};
