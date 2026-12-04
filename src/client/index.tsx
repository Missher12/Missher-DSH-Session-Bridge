/** Browser half: sidebar session actions and the shared scratch workspace picker. */

import type { ClientContextLike } from './context.js'
import { ScratchWorkspacePicker } from './ScratchWorkspacePicker.js'
import { en, NS, zh } from './locales.js'
import { scratchPickerInjected } from './scratch-picker-injection.js'
import { trackScratchPlacement } from './scratch-placement.js'
import { createSidebarActions, mountSidebar } from './sidebar.js'
import { installStyles } from './styles.js'

export type { ClientContextLike } from './context.js'
export { scratchPickerInjected } from './scratch-picker-injection.js'
export { createSessionDeleteActions, readSessionDeleteCapability } from './session-delete.js'
export { createSessionMoveActions } from './session-move.js'
export type { MoveWorkspace, WorkspaceMoveSource } from './session-move.js'
export { createSessionCopyActions } from './session-menu.js'

export { copyPayload, shortenSessionId, writeClipboard } from './clipboard.js'
export { ChipPanelOverlay, createChipPanelActions, SessionIdChip } from './SessionIdChip.js'
export type { ChipPanelActions, ChipPanelState, SessionIdChipProps } from './SessionIdChip.js'
export { ScratchWorkspacePicker } from './ScratchWorkspacePicker.js'
export type { ScratchWorkspacePickerProps, ScratchPickerInjected } from './ScratchWorkspacePicker.js'

/**
 * Required client services.
 *
 * `slots` is the registry this half contributes to, `locale` owns the
 * dictionaries, and `uiWorkspace` is the client-side workspace service whose
 * native chooser the New-Session row uses. `workspaces` adopts the returned registry record.
 */
export const inject = ['slots', 'locale', 'uiWorkspace', 'workspaces', 'sessions']

/** The blank-session picker cell this half replaces, to add the scratch row. */
const HERO_PICKER_SLOT = 'conversation.hero.workspace'

/** This entry's identity inside that cell. */
const HERO_PICKER_ID = 'session-bridge-picker'

/**
 * Priority for the picker replacement.
 *
 * A `single` cell's winner is its first entry after an ascending priority
 * sort, so the *lowest* priority number renders. The shipped picker sits at
 * the default 0, so anything below zero shadows it.
 */
const HERO_PICKER_PRIORITY = -1

/**
 * Client plugin body: register the dictionaries, sidebar session actions,
 * and the extra New-Session row.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContextLike): void {
  const picker = scratchPickerInjected(ctx)
  const registerTrailing = typeof ctx.uiWorkspace.registerTrailingWorkspace === 'function'
    ? ctx.uiWorkspace.registerTrailingWorkspace.bind(ctx.uiWorkspace) : undefined
  if (registerTrailing !== undefined) {
    ctx.effect(() => trackScratchPlacement(ctx.workspaces.list, picker.findScratchWorkspace, registerTrailing), 'session-bridge: trailing workspace placement')
  }
  const sidebar = createSidebarActions(ctx)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-bridge: dictionaries')
  ctx.effect(installStyles, 'session-bridge: styles')
  // Replaces the blank-session picker so its menu can carry the one row DSH
  // has no seam for. See ScratchWorkspacePicker's module doc for why this is a
  // replacement rather than a contribution.
  ctx.slots.inject(HERO_PICKER_SLOT, () => ctx.slots.register({
    name: HERO_PICKER_SLOT,
    id: HERO_PICKER_ID,
    priority: HERO_PICKER_PRIORITY,
    locale: NS,
    inject: () => picker,
  }, ScratchWorkspacePicker))
  mountSidebar(ctx, sidebar)
}
