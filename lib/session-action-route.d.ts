import type { HostContext } from './dsh.ts';
interface SessionAction<Payload> {
    readonly kind: 'delete' | 'move';
    readonly path: string;
    readonly ownedReason: 'owned' | 'busy';
    readonly ready?: () => Promise<void> | undefined;
    readonly capability: () => string | undefined;
    readonly parse: (payload: unknown) => Payload;
    readonly operation: (payload: Payload) => (() => Promise<void>) | undefined;
}
export declare function registerSessionActionRoute<Payload>(scope: HostContext, action: SessionAction<Payload>): void;
export {};
