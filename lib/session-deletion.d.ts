import type { HostContext } from './dsh.ts';
export { hasLegacyDeletion } from './session-lifecycle-host.ts';
export interface SessionDeletion {
    deleteSession(id: string): Promise<void>;
}
/** Install for a reviewed composition, including the old lifecycle decorator. */
export declare function registerSessionDeletion(ctx: HostContext): (() => JsonlDeletion | undefined) & {
    ready: () => Promise<void> | undefined;
};
/** One reviewed service instance; exported for genuine Host integration checks. */
export declare class JsonlDeletion implements SessionDeletion {
    private readonly ctx;
    private readonly persistence;
    private readonly workspace;
    private readonly query;
    private readonly cache;
    private readonly agents;
    private readonly legacy;
    private readonly rc2;
    private leaseClass?;
    private journal;
    private movement?;
    private openWriter?;
    private closing;
    private tail;
    private readonly pending;
    private readonly mutating;
    private readonly handles;
    private readonly ownership;
    private readonly restore;
    constructor(ctx: HostContext);
    initialize(): Promise<void>;
    deleteSession(id: string): Promise<void>;
    get canMove(): boolean;
    moveSession(id: string, target: string): Promise<void>;
    private mutate;
    private assertNoActivity;
    /** Refuse queued or background work before releasing the API controller's writer. */
    private releaseIdle;
    dispose(): Promise<void>;
    private wrap;
    private guardStorage;
    private captureOwnership;
    private inLineage;
    private artifacts;
    private complete;
    private withDeletionWriter;
    private cleanup;
    private assertNoChildren;
    /** The Host can retain a queue after its Agent goes cold. Never wake it here. */
    private assertStoredIdle;
    private forgetHeader;
}
