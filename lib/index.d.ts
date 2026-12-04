/**
 * Session Bridge — a DeepSeek Harness session plugin.
 *
 * Two capabilities, one plugin:
 *
 * 1. **Scratch sessions.** A session does not have to work in the user's
 *    default workspace. `session_scratch` mints a throwaway directory under a
 *    configured root (`/tmp/dsh-session-XXXXXX` by default) and either starts
 *    a new session rooted there — registered as its own Workspace, so it
 *    appears in the sidebar like any project — or hands the path to the
 *    session already running.
 *
 * 2. **Cross-session messaging by session id.** `session_list` /
 *    `session_read` / `session_send` let one session find, read, and talk to
 *    another by the id a human copied out of the UI. A sent message becomes a
 *    real user-role turn in the receiving session, attributed to the sender,
 *    so the two can hold a conversation. A cold receiver is woken through the
 *    Host's own Session-resume path.
 *
 * The plugin imports no `@deepseek-ai/dsh-*` package at runtime: every
 * capability is reached through the Cordis `ctx` it is handed and typed
 * structurally in `dsh.ts`. That keeps it installable into any profile with no
 * dependency resolution of its own and no second copy of a Host package.
 *
 * @module dsh-session-bridge
 */
import { type Config } from './config.ts';
import type { HostContext } from './dsh.ts';
export declare const name = "session-bridge";
/**
 * Hard dependencies only.
 *
 * `tools` and `agents` are core rows every profile mounts, and the bridge is
 * meaningless without them. Everything else —
 * `commands`, `sessionQuery`, `sessionController`, `workspaceRegistry`,
 * `systemPrompt` — is looked up optionally at use time, so a profile that
 * lacks one degrades to the capabilities it does have instead of failing to
 * load the plugin at all.
 */
export declare const inject: string[];
export { Config } from './config.ts';
/**
 * Mount the bridge: tools, slash commands, and the per-session prompt section.
 *
 * @param ctx - the Cordis context the loader hands this plugin.
 * @param config - validated configuration; defaults are applied when absent.
 */
export declare function apply(ctx: HostContext, config?: Config): void;
export { defaultScratchRoot } from './scratch.ts';
export { BRIDGE_SOURCE_KIND, frameBridgedText, isBridgeSource } from './message.ts';
export type { DeliveryMode, DeliveryResult } from './delivery.ts';
export type { ScratchDirectory, ScratchSession } from './scratch.ts';
export type { SessionRow, Transcript, TranscriptTurn } from './catalog.ts';
