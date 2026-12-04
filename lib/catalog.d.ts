/**
 * Resolve Session references against the Host's grouped Session listing.
 *
 * @module dsh-session-bridge/catalog
 */
import type { AgentLike, HostContext, SessionHeaderLike } from './dsh.ts';
export type { Transcript, TranscriptTurn } from './session-read.ts';
/** One Session as the bridge presents it to a model or a human. */
export interface SessionRow {
    readonly sessionId: string;
    /** Latest title, when one has been generated or set. */
    readonly title?: string;
    /** Working directory the Session owns. */
    readonly cwd?: string;
    /** Whether a live Agent currently holds the Session in this process. */
    readonly live: boolean;
    /** Whether that Agent is inside a turn right now. */
    readonly running: boolean;
    /** Last activity timestamp in epoch milliseconds, when known. */
    readonly updatedAt?: number;
    /** `subagent` for a delegated child Session; absent for an ordinary one. */
    readonly origin?: string;
    /** Parent Session id for a delegated child. */
    readonly parentSessionId?: string;
    /** Whether this row is the Session asking. */
    readonly self: boolean;
}
/**
 * List every Session the Host knows about, newest activity first.
 *
 * Prefers the Session Controller listing because it is the sidebar's own
 * projection and carries cached titles; falls back to the query engine's
 * live-preferred corpus, which yields every identity but no titles.
 *
 * @param ctx - Host context.
 * @param selfId - the asking Session's id, marked `self` and sorted first.
 * @param signal - cancellation for the Host listing.
 * @returns all rows; callers apply display limits after filtering or resolving.
 * @throws when this Host provides neither listing seam, rather than reporting
 * an empty Host: "no Sessions" and "cannot see Sessions" must stay distinct.
 */
export declare function listSessionRows(ctx: HostContext, selfId: string, signal?: AbortSignal): Promise<SessionRow[]>;
/** One resolved Session reference. */
export type SessionRefResolution = {
    readonly ok: true;
    readonly session: SessionRow;
    readonly how: 'id' | 'title' | 'prefix';
} | {
    readonly ok: false;
    readonly reason: string;
};
/**
 * Resolve what a human or a peer model wrote into an exact Session id.
 *
 * Codex resolves `codex resume`/`codex queue --thread` against "a UUID or a
 * session name, UUIDs taking precedence". DSH session ids are long, so the
 * same affordance matters here: an exact id wins, then an exact
 * case-insensitive title, then a unique id prefix. An ambiguous title or
 * prefix is refused with the candidates rather than guessed at.
 *
 * @param rows - the complete listing already read for this operation.
 * @param reference - an id, a title, or an id prefix.
 * @returns the matched Session row, or the reason no single one was meant.
 */
export declare function resolveSessionRef(rows: readonly SessionRow[], reference: string): SessionRefResolution;
/** Read one live Agent's own header for the asking Session. */
export declare function selfHeader(agent: AgentLike | undefined): SessionHeaderLike | undefined;
