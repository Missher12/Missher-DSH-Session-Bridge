/** Own the sidebar's current actions and the slots that expose them. */
import type { ClientContextLike } from './context.js'
import { NS } from './locales.js'
import { createSessionCopyActions, SessionCopyMenuItem, SessionCopyMenuSeparator, SessionCopyNotice } from './session-menu.js'
import type { SessionCopyKind } from './session-menu.js'
import { registerSessionContextMenu } from './session-context-menu.js'
import { createSessionDeleteActions, SessionDeleteMenuItem, SessionDeleteDialog } from './session-delete.js'
import { createSessionMoveActions, SessionMoveToast } from './session-move.js'
import { installSessionDrag } from './session-drag.js'

export function createSidebarActions(ctx: ClientContextLike) {
  const copyActions = createSessionCopyActions(ctx.sessions, undefined, () => ctx.get?.('remote.session'))
  const refreshSessions = (): void => {
    try { ctx.sessions.refresh?.() } catch { /* refresh is best-effort */ }
  }
  const deleteActions = createSessionDeleteActions(fetch, sessionId => {
    // rc.2 retains the main view even after a Session disappears from the list.
    // Follow its archive behavior only if both live references still match.
    const navigation = ctx.uiWorkspace as {
      mainReference?: { sessionId: string }
      selection?: { getSnapshot(): { sessionId?: string } }
      clearMain?(): void
    }
    try {
      if (navigation.mainReference?.sessionId === sessionId
        && navigation.selection?.getSnapshot().sessionId === sessionId) navigation.clearMain?.()
    } finally { refreshSessions() }
  })
  const moveActions = createSessionMoveActions(fetch, refreshSessions)
  ctx.effect(() => installSessionDrag(moveActions, ctx.workspaces.list), 'session-bridge: workspace drag move')
  ctx.effect(() => () => { deleteActions.dispose(); moveActions.dispose() }, 'session-bridge: deletion and drag move')
  ctx.effect(() => () => { copyActions.dispose() }, 'session-bridge: sidebar actions')
  return { copyActions, deleteActions, moveActions }
}

export function mountSidebar(ctx: ClientContextLike, actions: ReturnType<typeof createSidebarActions>): void {
  const { copyActions, deleteActions, moveActions } = actions
  if (!registerSessionContextMenu(ctx, copyActions, deleteActions)) {
    const menu = 'sidebar.workspaces.session.menu.item'
    ctx.slots.inject(menu, () => ctx.slots.register({
      name: menu, id: 'dsh-session-bridge.information-separator', order: 440,
    }, SessionCopyMenuSeparator))
    for (const [index, kind] of (['id', 'cwd', 'bridge'] as const).entries()) {
      ctx.slots.inject(menu, () => ctx.slots.register({
        name: menu, order: 500 + index * 10, locale: NS,
        // Share the native cell. Its default priority (0) wins while mounted.
        ...(kind === 'id' ? { id: 'session-id', priority: 1 } : { id: `dsh-session-bridge.copy-${kind}` }),
        inject: (): { kind: SessionCopyKind; copyReference: typeof copyActions.copy } => ({ kind, copyReference: copyActions.copy }),
      }, SessionCopyMenuItem))
    }
    ctx.slots.inject(menu, () => ctx.slots.register({
      name: menu, id: 'dsh-session-bridge.delete', order: 600, locale: NS,
      inject: () => ({ sessions: ctx.sessions, deleteActions }),
    }, SessionDeleteMenuItem))
  }
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'dsh-session-bridge.delete-dialog', locale: NS,
    inject: () => ({ deleteActions }),
  }, SessionDeleteDialog))
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'dsh-session-bridge.move-toast', locale: NS,
    inject: () => ({ moveActions }),
  }, SessionMoveToast))
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'dsh-session-bridge.copy-notice', locale: NS,
    inject: () => ({ copyActions }),
  }, SessionCopyNotice))
}
