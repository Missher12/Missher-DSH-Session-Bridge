import type { HostContext } from './dsh.ts';
export type { BridgeConnection as ScratchConnection } from './connection-route.ts';
export { ensureScratchWorkspace, findScratchWorkspace } from './fixed-scratch.ts';
/** Mount the fixed workspace route with one active registration per Host scope. */
export declare function registerScratchRoute(ctx: HostContext, root: string): void;
