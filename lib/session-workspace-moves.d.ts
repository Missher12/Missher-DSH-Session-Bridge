import type { HostContext } from './dsh.ts';
import type { DirectoryEvent, MoveHandle, Workspace, WorkspaceEntity } from './session-lifecycle-host.ts';
import type { LifecycleJournal, MoveRecord } from './session-lifecycle-journal.ts';
interface MovementServices {
    readonly explicitMembership?: boolean;
    readonly directoryEvent: DirectoryEvent;
    readonly workspace: Workspace;
    readonly journal: LifecycleJournal;
    readonly openWriter: (id: string) => Promise<MoveHandle>;
    readonly assertIdle: (id: string) => Promise<void>;
    readonly restoreWith: (dispose: () => void) => void;
}
/** Own the journal and Workspace projections for in-package moves. */
export declare class SessionWorkspaceMoves {
    private readonly deps;
    private readonly records;
    private readonly placements;
    private ready;
    constructor(deps: MovementServices);
    get available(): boolean;
    isPending(id: string): boolean;
    completedWorkspace(id: string): WorkspaceEntity | undefined;
    pendingMoves(): Iterable<MoveRecord>;
    initialize(ctx: HostContext): Promise<void>;
    forget(id: string): Promise<void>;
    complete(id: string, targetId: string): Promise<void>;
}
export {};
