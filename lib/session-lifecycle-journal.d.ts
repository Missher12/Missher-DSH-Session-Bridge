export interface DeletionRecord {
    version: 1;
    id: string;
    directory: string;
    done: boolean;
}
export interface MoveRecord {
    version: 1;
    id: string;
    target: string;
    previous?: string;
    done: boolean;
}
export declare function syncDirectory(path: string): Promise<void>;
/** Keeps the existing directory layout and version-1 journal files. */
export declare class LifecycleJournal {
    readonly root: string;
    private readonly directory;
    private readonly records;
    private readonly moves;
    readonly lockDirectory: string;
    private constructor();
    static open(root: string): Promise<LifecycleJournal>;
    private readDeletion;
    deletion(id: string): Promise<DeletionRecord | undefined>;
    deletionFilter(): Promise<((id: string) => boolean) | undefined>;
    deletions(): AsyncIterable<DeletionRecord>;
    writeDeletion(record: DeletionRecord): Promise<void>;
    openMoves(): AsyncIterable<MoveRecord>;
    writeMove(record: MoveRecord): Promise<void>;
    forgetMove(id: string): Promise<void>;
    sessionDirectory(path: string): Promise<string>;
}
