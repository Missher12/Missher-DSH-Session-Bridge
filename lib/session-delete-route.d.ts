import type { HostContext } from './dsh.ts';
import type { SessionDeletion } from './session-deletion.ts';
/** Use an admitted transaction to permanently delete the addressed session. */
export declare function registerSessionDeleteRoute(ctx: HostContext, fallback?: () => SessionDeletion | undefined): void;
