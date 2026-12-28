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

import { resolveConfig, type Config } from './config.ts'
import { registerBridgeCommands } from './commands.ts'
import type { HostContext } from './dsh.ts'
import { info } from './dsh.ts'
import { registerBridgePrompt } from './prompt.ts'
import { registerSessionDeleteRoute } from './session-delete-route.ts'
import { registerSessionDeletion } from './session-deletion.ts'
import { registerSessionMoveRoute } from './session-move-route.ts'
import { registerScratchRecovery } from './fixed-scratch.ts'
import { registerScratchRoute } from './scratch-route.ts'
import { registerBridgeTools } from './tools.ts'

export const name = 'session-bridge'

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
export const inject = ['tools', 'agents']

export { Config } from './config.ts'

/**
 * Mount the bridge: tools, slash commands, and the per-session prompt section.
 *
 * @param ctx - the Cordis context the loader hands this plugin.
 * @param config - validated configuration; defaults are applied when absent.
 */
export function apply(ctx: HostContext, config: Config = {}): void {
  const resolved = resolveConfig(config)

  registerBridgeTools(ctx, resolved)
  ctx.inject(['commands'], scope => { registerBridgeCommands(scope, resolved) })
  registerScratchRoute(ctx, resolved.scratchRoot)
  registerScratchRecovery(ctx, resolved.scratchRoot)
  const lifecycle = registerSessionDeletion(ctx)
  registerSessionDeleteRoute(ctx, lifecycle)
  registerSessionMoveRoute(ctx, lifecycle)

  if (!resolved.announceSessionId) {
    info(ctx, `session-bridge: ready · scratch root ${resolved.scratchRoot} · own-session-id prompt section disabled`)
    return
  }

  registerBridgePrompt(ctx, {
    scratchRoot: resolved.scratchRoot,
    announceOwnSessionId: resolved.announceSessionId,
    maxMessageChars: resolved.maxMessageChars,
  })

  info(
    ctx,
    `session-bridge: ready · scratch root ${resolved.scratchRoot} · tools session_list, session_read, session_send, session_scratch`,
  )
}

export { defaultScratchRoot } from './scratch.ts'
export { BRIDGE_SOURCE_KIND, frameBridgedText, isBridgeSource } from './message.ts'
export type { DeliveryMode, DeliveryResult } from './delivery.ts'
export type { ScratchDirectory, ScratchSession } from './scratch.ts'
export type { SessionRow, Transcript, TranscriptTurn } from './catalog.ts'
