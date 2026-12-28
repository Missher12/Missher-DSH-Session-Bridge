/** Admit only the lifecycle service implementations covered by the compatibility checks. */
import type { WorkspaceDirectories, WorkspaceLocation } from './workspace-directory.ts';
import type { HostContext } from './dsh.ts';
export declare const REVIEWED_RESERVATION = "b830ead43fbbcd61d23c3169e1ffcbd4fbf37c0c14cc1c7cc0c6892aac687a8f";
/** The first generation is unnumbered. Reject mixed encodings and unknown generations. */
export declare function isRc2SessionFile(name: string, compression?: string): boolean;
export declare const REVIEWED_PLACEMENT: {
    readonly environmentOwner: "782dbbc656e1960058d2de2e45ea21c30a583d53b853e2ac3c078677493aa8be";
    readonly environmentDirectory: "8f3c9e1aa686e57ef3810b4479a156020da2406bdad338d88beca910b2d36ae1";
    readonly profileOwner: "48839d32ccab5e3f96f6ea474e0fb6a119e98d24e1aaf313347e11c99139bfb1";
    readonly workingDirectory: "fa1f32c3a197be743b381febe6cbbaff12b2247fa417d640f4fd74e72f8f1ef3";
    readonly controllerOwner: "7c5074f7b7c455ec7c0903f43cbb37381190b7bd554bccbff74296a3e329a6e7";
    readonly candidateMatches: "b5d795301ea6097279d6823691924c40bb491efc042237708199a60da268a375";
    readonly readSessionHeader: "041207d502053392281e4e21775f42b1458acec9cfe2df00667576b92abd53d3";
};
export declare const LEGACY: {
    readonly sessionPersistence: "26d5c499ca2781c8f02604a727cb0f2b376a48a8fd56e5de939f8194592a1063";
    readonly workspaceRegistry: "924f5bcc2e7fe8e71eddf306781a7797aac9b96c4dd4dd59f514548765e6b59c";
    readonly lease: "4299bd33a2590fe367b40e9b0129ce89a402464b2764d14633c59ba88e9acc0c";
    readonly owner: "c5339e44a6d5930d8d46afb70490c9d842b6de99440ee25131fac4c65ca52126";
    readonly registry: "c91556bb3126a811df40e319ccb98ffba75a119c79d8c97c33999f4c478da0f2";
    readonly deleteSession: "703ae11c5b1f96b83f379b5c70325a4d7be7a90af627aed8116358fb33de57d5";
    readonly deleteArchivedSession: "1c887f0de84ecab08d155d7a220da542a812ff9b329af3c7f84111307ff271ed";
};
export interface Header {
    id: string;
    cwd?: string;
    parentSession?: string;
    origin?: string;
}
export interface Lease {
    release(): Promise<void>;
}
export interface LeaseClass {
    acquire(directory: string, id: string, filename: string): Promise<Lease>;
}
export interface Handle {
    flush(): Promise<void>;
    close(): Promise<void>;
}
export type DirectoryEvent = 'working-directory/change' | 'workspace-root/change';
interface WorkingDirectoryChange {
    type: DirectoryEvent;
    seq: number;
    time: number;
    data: {
        cwd: string;
        host?: {
            id: string;
            cwd: string;
        };
    };
}
export interface MoveHandle extends Handle {
    header: Header;
    read(): Promise<{
        events: readonly {
            type: string;
            data?: {
                cwd?: string;
                host?: {
                    id: string;
                    cwd: string;
                };
            };
        }[];
    }>;
    append(events: readonly WorkingDirectoryChange[]): Promise<void>;
}
export interface Persistence {
    readonly compression?: string;
    root: string;
    tracker: {
        claimWrite(id: string): void;
        releaseClaim(id: string): void;
    };
    coldLogMemo: Map<string, unknown>;
    migrationPreparations: Map<string, unknown>;
    acquireLease(id: string, cwd: undefined, dir: string): Promise<Lease>;
    findLog(id: string, signal?: AbortSignal): Promise<{
        currentPath: string;
    } | undefined>;
    list(): Promise<{
        header: Header;
    }[]>;
    stat(id: string): Promise<{
        header: Header;
    } | undefined>;
    open(id: string, access: 'read' | 'write'): Promise<MoveHandle>;
    writeDeletionTombstone?(directory: string, id: string): Promise<void>;
}
export interface WorkspaceEntity extends WorkspaceLocation {
    id: string;
    sessionIds: readonly string[];
    attachSession(id: string): Promise<void>;
    detachSession(id: string): Promise<void>;
}
export interface Workspace extends WorkspaceDirectories {
    headers: Map<string, Header>;
    sessionPaths: Map<string, string>;
    missingSessionPaths: Set<string>;
    invalidSessionPaths: Map<string, string>;
    list(): WorkspaceEntity[];
    get(id: string): WorkspaceEntity | undefined;
    requireTable(): {
        get(id: string): {
            sessionIds: readonly string[];
        } | undefined;
    };
    host: {
        candidateMatches(id: string, path: string): boolean;
        readSessionHeader(id: string): Promise<Header>;
    };
    enqueueOperation<T>(operation: () => Promise<T>): Promise<T>;
    requireState(): {
        archivedSessionIds: string[];
        pinnedSessionIds: string[];
    };
    setState(state: ReturnType<Workspace['requireState']>): Promise<void>;
    detachSession?(id: string): Promise<void>;
}
export interface Query {
    config: {
        path: string;
    };
    observeSession(id: string): Promise<{
        events: readonly {
            type: string;
        }[];
        projections?: {
            values: {
                inbox?: {
                    'next-turn': readonly unknown[];
                    'next-step': readonly unknown[];
                };
            };
        };
        [Symbol.dispose](): void;
    }>;
    _db?: unknown;
    _observations: {
        cache: Map<string, unknown>;
    };
    _serialized<T>(signal: undefined, operation: () => Promise<T>): Promise<T>;
    _ensureReady(signal?: AbortSignal): Promise<void>;
    _reconcile(signal?: AbortSignal): Promise<void>;
}
export interface Cache {
    requireTable(): {
        delete(id: string): Promise<unknown>;
    };
}
export interface Agent {
    id: string;
    status: string;
    inbox: {
        nextTurn: readonly unknown[];
        nextStep: readonly unknown[];
    };
    session: {
        header: Header;
    };
}
export interface AgentHandle {
    agent: Agent;
    dispose(): Promise<void>;
}
export interface Agents {
    get(id: string): Agent | undefined;
    list(): Agent[];
}
/** Refusals are stable across HTTP and the native adapter verification. */
export declare function refuse(reason: string): never;
export declare function missing(error: unknown): boolean;
export declare const digest: (value: string) => string;
/** Resolve an existing idle API owner without detaching a foreign Agent or disposing the controller. */
export declare function controllerHandle(ctx: HostContext, agent: Agent, nativeReservation?: boolean): AgentHandle | undefined;
/** Do not advertise the known 0.1.0 controller while the safe adapter is absent. */
export declare function hasLegacyDeletion(controller: object): boolean;
export declare function admitLifecycleHost(ctx: HostContext): {
    legacy: boolean;
    rc2: boolean;
    nativeReservation: boolean;
    persistence: Persistence;
    workspace: Workspace;
    query: Query;
    cache: Cache | undefined;
    agents: Agents;
};
export declare function supportsBundledMovement(ctx: HostContext, rc2?: boolean, nativeReservation?: boolean): Promise<boolean>;
/** Preserve the caller's traced `this`; never bind registry methods to our scope. */
export declare function patchLifecycleMethod<T extends object, K extends keyof T>(target: T, key: K, wrap: (original: (...args: never[]) => unknown) => (...args: never[]) => unknown, reviewedWrapper?: string): () => void;
export {};
