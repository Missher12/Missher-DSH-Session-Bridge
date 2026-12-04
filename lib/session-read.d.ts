import type { HostContext, SessionHeaderLike } from './dsh.ts';
/** One projected conversation turn. */
export interface TranscriptTurn {
    readonly role: 'user' | 'assistant' | 'context';
    readonly text: string;
    /** Logged source kind for a user turn, when present. */
    readonly source?: string;
}
/** A bounded read of one Session's current conversation. */
export interface Transcript {
    readonly sessionId: string;
    readonly header: SessionHeaderLike;
    readonly title?: string;
    readonly cwd?: string;
    readonly live: boolean;
    readonly running: boolean;
    /** Oldest-first retained turns. */
    readonly turns: readonly TranscriptTurn[];
    /** Number of visible turns before the requested limit was applied. */
    readonly totalTurns: number;
    readonly truncated: boolean;
}
export declare function executeSessionRead(ctx: HostContext, callerId: string, reference: string, maxTurns: number, signal: AbortSignal): Promise<{
    live: boolean;
    running: boolean;
    total_turns: number;
    truncated: boolean;
    turns: readonly TranscriptTurn[];
    cwd?: string | undefined;
    title?: string | undefined;
    session_id: string;
    reference: string;
}>;
