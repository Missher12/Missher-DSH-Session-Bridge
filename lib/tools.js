/**
 * The four model-facing tools the bridge registers.
 *
 * Definitions are written as plain `ToolDefinition` records rather than built
 * through `defineTool`, so the plugin carries no dependency on
 * `@deepseek-ai/dsh-tools`; each `execute` validates its own arguments with
 * the small helpers below and the declared `parameters` schema stays the
 * model's contract.
 *
 * @module dsh-session-bridge/tools
 */
import { listSessionRows } from "./catalog.js";
import { deliverToSession } from "./delivery.js";
import { createScratchDirectory, createScratchSession } from "./scratch.js";
import { executeSessionRead } from "./session-read.js";
import { callerOf, optionalBoolean, optionalCount, optionalEnum, optionalString, requireString, tool } from "./tool-runtime.js";
import { LIST_OUTPUT, LIST_PARAMETERS, READ_OUTPUT, READ_PARAMETERS, SCRATCH_OUTPUT, SCRATCH_PARAMETERS, SEND_OUTPUT, SEND_PARAMETERS, } from "./tool-schemas.js";
/**
 * Register the bridge tool set on the Host tool registry.
 * @param ctx - Host context.
 * @param policy - resolved bridge policy.
 */
export function registerBridgeTools(ctx, policy) {
    ctx.tools?.register(tool({
        name: 'session_list',
        description: 'List the DeepSeek Harness sessions on this Host — their session ids, titles, working directories, '
            + 'and whether each is live and inside a turn. Use it to find the session a human referred to by id, '
            + 'or to see what other work is running. This session\'s own id is reported as "self".',
        parameters: LIST_PARAMETERS,
        output: LIST_OUTPUT,
        async execute(args, exec) {
            const caller = callerOf(exec, 'session_list');
            const includeSubagents = optionalBoolean(args, 'include_subagents', false);
            const limit = optionalCount(args, 'limit', policy.maxListedSessions, 200);
            const rows = await listSessionRows(ctx, caller.id, exec.signal);
            const filtered = includeSubagents ? rows : rows.filter(row => row.origin !== 'subagent');
            const sessions = filtered.slice(0, limit).map(row => ({
                session_id: row.sessionId,
                ...(row.title === undefined ? {} : { title: row.title }),
                ...(row.cwd === undefined ? {} : { cwd: row.cwd }),
                live: row.live,
                running: row.running,
                ...(row.updatedAt === undefined ? {} : { updated_at: row.updatedAt }),
                ...(row.origin === undefined ? {} : { origin: row.origin }),
                ...(row.parentSessionId === undefined ? {} : { parent_session_id: row.parentSessionId }),
                self: row.self,
            }));
            return {
                self: caller.id,
                ...(caller.session?.header?.cwd === undefined ? {} : { cwd: caller.session.header.cwd }),
                sessions,
                truncated: filtered.length > limit,
            };
        },
    }));
    ctx.tools?.register(tool({
        name: 'session_read',
        description: 'Read the recent conversation of another DeepSeek Harness session by its session id. Returns user and '
            + 'assistant turns only — tool results and reasoning are excluded. This is a read-only peek: the other '
            + 'session is not resumed, interrupted, or notified.',
        parameters: READ_PARAMETERS,
        output: READ_OUTPUT,
        async execute(args, exec) {
            const caller = callerOf(exec, 'session_read');
            const reference = requireString(args, 'session_id');
            const maxTurns = optionalCount(args, 'max_turns', policy.maxTranscriptTurns, 200);
            return executeSessionRead(ctx, caller.id, reference, maxTurns, exec.signal);
        },
    }));
    ctx.tools?.register(tool({
        name: 'session_send',
        description: 'Send a message to another DeepSeek Harness session by its session id. The message lands in that '
            + 'session\'s conversation as a real user-role message attributed to this session, so it can answer '
            + 'and answer back. A cold session is resumed to receive it. Use mode "turn" to queue a distinct next '
            + 'turn instead of interleaving at the receiver\'s next step.',
        parameters: SEND_PARAMETERS,
        output: SEND_OUTPUT,
        async execute(args, exec) {
            const caller = callerOf(exec, 'session_send');
            const sessionId = requireString(args, 'session_id');
            const message = requireString(args, 'message');
            if (message.length > policy.maxMessageChars) {
                throw new Error(`invalid arguments: "message" exceeds ${policy.maxMessageChars} characters`);
            }
            const mode = optionalEnum(args, 'mode', ['steer', 'turn'], 'steer');
            const result = await deliverToSession(ctx, caller, sessionId, message, mode, {
                wakeColdSessions: policy.wakeColdSessions,
                signal: exec.signal,
            });
            return {
                session_id: result.sessionId,
                reference: result.reference,
                delivered: result.delivered,
                mode: result.mode,
                woke: result.woke,
                running: result.running,
                ...(result.reason === undefined ? {} : { reason: result.reason }),
            };
        },
    }));
    ctx.tools?.register(tool({
        name: 'session_scratch',
        description: 'Work somewhere other than the default workspace. Creates a fresh throwaway directory under the '
            + `configured scratch root (${policy.scratchRoot}) and either mints a new session whose working `
            + 'directory it becomes, or hands the directory back for this session to use. Use it for experiments, '
            + 'generated artifacts, and anything that should not land in the user\'s project.',
        parameters: SCRATCH_PARAMETERS,
        output: SCRATCH_OUTPUT,
        async execute(args, exec) {
            const mode = optionalEnum(args, 'mode', ['session', 'directory'], 'session');
            const label = optionalString(args, 'label');
            const options = {
                root: policy.scratchRoot,
                prefix: policy.scratchPrefix,
                registerWorkspace: policy.registerScratchWorkspace,
                ...(label === undefined ? {} : { label }),
            };
            if (mode === 'directory') {
                const directory = await createScratchDirectory(ctx, options, exec.signal);
                return {
                    mode,
                    path: directory.path,
                    ...(directory.workspaceId === undefined ? {} : { workspace_id: directory.workspaceId }),
                    ...(directory.workspaceTitle === undefined ? {} : { workspace_title: directory.workspaceTitle }),
                };
            }
            const created = await createScratchSession(ctx, options, exec.signal);
            return {
                mode,
                path: created.path,
                session_id: created.sessionId,
                ...(created.workspaceId === undefined ? {} : { workspace_id: created.workspaceId }),
                ...(created.workspaceTitle === undefined ? {} : { workspace_title: created.workspaceTitle }),
                grouped: created.grouped,
            };
        },
    }));
}
