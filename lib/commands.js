/**
 * Human-facing slash commands.
 *
 * These are the same three verbs the model gets as tools, exposed at the
 * composer so a person can drive cross-session work without a model in the
 * loop: see the other sessions, mint a scratch session, and push a message
 * into a session by id.
 *
 * @module dsh-session-bridge/commands
 */
import { listSessionRows } from "./catalog.js";
import { deliverToSession } from "./delivery.js";
import { commandsOf } from "./dsh.js";
import { createScratchSession } from "./scratch.js";
import { cleanScratch } from "./scratch-clean.js";
/** Render one relative age for the session listing. */
function age(timestamp) {
    if (timestamp === undefined)
        return '—';
    const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
    if (seconds < 60)
        return `${seconds}s`;
    if (seconds < 3600)
        return `${Math.round(seconds / 60)}m`;
    if (seconds < 86_400)
        return `${Math.round(seconds / 3600)}h`;
    return `${Math.round(seconds / 86_400)}d`;
}
/** Render one session listing row for a human. */
function rowLine(row) {
    const state = row.self ? 'you' : row.running ? 'running' : row.live ? 'live' : 'cold';
    const title = row.title === undefined ? '(untitled)' : row.title;
    const where = row.cwd === undefined ? '' : `  ${row.cwd}`;
    const child = row.origin === 'subagent' ? ' [subagent]' : '';
    return `• ${title}${child}\n  ${row.sessionId}\n  ${state} · ${age(row.updatedAt)}${where}`;
}
/** Interpret the exact id or longest named span while preserving the message bytes. */
function splitBridgeMessage(raw, first, words, rows) {
    let target = first;
    let end = target.length;
    // An explicit ID wins. Otherwise choose the longest named span BEFORE
    // resolving it, so ambiguity or self-delivery never selects a shorter title.
    if (!rows.some(row => row.sessionId === target)) {
        const titles = new Set(rows.flatMap(row => row.title ? [row.title.toLowerCase()] : []));
        const longest = rows.reduce((n, row) => Math.max(n, row.title?.length ?? 0), 0);
        let joined = target;
        for (const word of words) {
            joined += ' ' + word[0];
            if (joined.length > longest)
                break;
            const offset = word.index + word[0].length;
            const literal = raw.slice(0, offset);
            const candidate = titles.has(literal.toLowerCase()) ? literal : joined;
            if (titles.has(candidate.toLowerCase())) {
                target = candidate;
                end = offset;
            }
        }
    }
    // Consume just the argument separator, keeping the message byte-for-byte.
    const body = raw.slice(end).replace(/^(?:\r\n|\s)/u, '');
    return { target, body };
}
/**
 * Register the bridge slash commands.
 * @param ctx - Host context.
 * @param policy - resolved bridge policy.
 */
export function registerBridgeCommands(ctx, policy) {
    const commands = commandsOf(ctx);
    if (commands === undefined)
        return;
    commands.register({
        name: 'sessions',
        description: 'List DeepSeek Harness sessions with their session ids',
        input: { hint: '[filter text]' },
        handler: async (invocation) => {
            const filter = invocation.rawInput.trim().toLowerCase();
            const selfId = invocation.agent?.id ?? '';
            let rows;
            try {
                rows = await listSessionRows(ctx, selfId, invocation.signal);
            }
            catch (error) {
                invocation.signal?.throwIfAborted();
                // A Host that cannot list sessions at all is a different answer from a
                // Host with no sessions, and the human reading the command result is the
                // one who can act on the difference.
                return { kind: 'error', text: `Cannot list sessions: ${String(error instanceof Error ? error.message : error)}` };
            }
            const matched = filter.length === 0 ? rows : rows.filter(row => row.sessionId.toLowerCase().includes(filter)
                || (row.title ?? '').toLowerCase().includes(filter)
                || (row.cwd ?? '').toLowerCase().includes(filter));
            if (matched.length === 0) {
                return { kind: 'success', text: filter.length === 0 ? 'No sessions.' : `No session matches "${filter}".` };
            }
            const shown = matched.slice(0, 30);
            const more = matched.length > shown.length ? `\n… and ${matched.length - shown.length} more.` : '';
            return { kind: 'success', text: `${shown.map(rowLine).join('\n')}${more}` };
        },
    });
    commands.register({
        name: 'scratch',
        description: 'Create a new session working in a throwaway scratch directory',
        input: { hint: '[label]' },
        handler: async (invocation) => {
            const label = invocation.rawInput.trim();
            const created = await createScratchSession(ctx, {
                root: policy.scratchRoot,
                prefix: policy.scratchPrefix,
                registerWorkspace: policy.registerScratchWorkspace,
                ...(label.length === 0 ? {} : { label }),
            }, invocation.signal);
            return {
                kind: 'success',
                text: [
                    'Scratch session created.',
                    `  session  ${created.sessionId}`,
                    `  folder   ${created.path}`,
                    created.workspaceTitle === undefined ? '  grouped  no' : `  project  ${created.workspaceTitle}`,
                    '',
                    'Open it from the sidebar to continue there.',
                ].join('\n'),
            };
        },
    });
    commands.register({
        name: 'bridge',
        description: 'Send a message to another session by its id or title',
        input: { hint: '<session-id | title> <message>' },
        handler: async (invocation) => {
            const agent = invocation.agent;
            if (agent === undefined)
                return { kind: 'error', text: 'The /bridge command needs a live session.' };
            const raw = invocation.rawInput.trimStart();
            const words = raw.matchAll(/\S+/gu);
            const first = words.next().value;
            const usage = { kind: 'error', text: 'Usage: /bridge <session-id | title> <message>' };
            if (!first || !raw.slice(first[0].length).trim())
                return usage;
            const rows = await listSessionRows(ctx, agent.id, invocation.signal);
            const { target, body } = splitBridgeMessage(raw, first[0], words, rows);
            if (!body.trim())
                return usage;
            if (body.length > policy.maxMessageChars) {
                return { kind: 'error', text: `Message exceeds ${policy.maxMessageChars} characters.` };
            }
            const mode = 'steer';
            const result = await deliverToSession(ctx, agent, target, body, mode, {
                wakeColdSessions: policy.wakeColdSessions,
                signal: invocation.signal,
            }, rows);
            if (!result.delivered) {
                return { kind: 'error', text: `Not delivered to ${result.sessionId}: ${result.reason ?? 'unknown reason'}` };
            }
            return {
                kind: 'success',
                text: `Delivered to ${result.sessionId}${result.woke ? ' (woke a cold session)' : ''} · mode ${result.mode}.`,
            };
        },
    });
    commands.register({
        name: 'scratch-clean',
        description: 'Preview unused scratch workspaces, remove them from the sidebar, or explicitly delete their files',
        input: { hint: '[yes | files [confirmation]]' },
        handler: invocation => cleanScratch(ctx, policy.scratchRoot, invocation),
    });
}
