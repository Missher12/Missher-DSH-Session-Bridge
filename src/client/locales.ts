/**
 * `sessionBridge` namespace dictionaries.
 *
 * Registered through the client locale service so the chip follows the
 * application's active locale instead of guessing from the browser.
 *
 * @module dsh-session-bridge/client/locales
 */

/** The locale namespace this client half owns. */
export const NS = 'sessionBridge'

/** Simplified Chinese dictionary — the key set is the source of truth. */
export const zh = {
  'delete.action': '删除会话…',
  'delete.checkingAction': '删除会话（检查中…）',
  'delete.runningAction': '删除会话（运行中）',
  'delete.unavailableAction': '删除会话（宿主暂不支持）',
  'delete.failedAction': '删除会话（检查失败，请重开菜单）',
  'delete.title': '删除聊天记录？',
  'delete.description': '此操作将永久删除该会话的聊天记录，无法撤销。工作区里的实际文件会保留。',
  'delete.confirm': '确认删除',
  'delete.pending': '正在删除…',
  'delete.done': '聊天记录已删除',
  'delete.notArchived': '此宿主只支持删除已归档会话；请先归档后再删除。',
  'delete.busy': '会话仍在运行、排队或被其他任务占用，请结束相关活动后重试。',
  'delete.children': '该会话还有派生会话。请先处理派生会话，再删除原会话。',
  'delete.unsupported': '此宿主不支持安全删除聊天记录：缺少统一处理写入锁、派生会话和索引的删除接口。',
  'delete.checking': '正在检查此宿主的删除能力…',
  'delete.checkFailed': '未能确认此宿主的删除能力。请重新打开菜单重试。',
  'delete.failed': '删除未完成，请重试。',
  'delete.unconfirmed': '未收到删除结果。请先检查会话是否还在。',
  'delete.cleanupPending': '删除已开始，关联信息尚未清理完成。请重试；重新加载插件也会继续清理。',
  'delete.notFound': '该会话已不存在。',
  'delete.running': '会话正在运行，停止后再删除。',
  'move.session': '会话',
  'move.pending': '正在移动…',
  'move.done': '会话已移动',
  'move.busy': '会话仍在本应用内打开或运行，请停止活动后重试。',
  'move.active': '会话仍有活动任务，请停止后再移动。',
  'move.unsupported': '此宿主缺少可用的会话移动接口，无法安全移动。',
  'move.failed': '移动未完成，请重试。',
  'move.unconfirmed': '未收到移动结果，请先核对会话所在的工作区。',
  'move.cleanupPending': '会话归属尚未更新完成。请重新拖放以重试。',
  'move.same': '会话已在该工作区。',
  'move.targetMissing': '目标工作区已不存在，请重新打开菜单。',
  'move.archivedNote': '归档与置顶状态会保留。',
  'chip.copy': '复制会话 ID',
  'chip.copied': '已复制',
  'chip.failed': '复制失败',
  'chip.open': '会话标识与位置',
  'chip.idRegion': '完整会话 ID：{id}。使用左右方向键横向查看。',
  'menu.copyCwd': '复制工作目录',
  'menu.copyBridge': '复制 /bridge 引用',
  'menu.cwdUnavailable': '暂时无法读取此会话的工作目录',
  'panel.title': '会话标识',
  'panel.id': '会话 ID',
  'panel.cwd': '工作目录',
  'panel.cwdUnknown': '（未知）',
  'panel.bridge': '在其他会话里引用',
  'panel.bridgeHint': '复制后在另一个会话的输入框里粘贴，即可给它发消息。',
  'panel.copyField': '复制{field}',
  'panel.close': '关闭',
  'picker.choose': '选择工作区',
  'picker.back': '返回',
  'picker.search': '搜索工作区',
  'picker.noMatches': '没有匹配的工作区',
  'picker.previous': '上一页',
  'picker.next': '下一页',
  'picker.addWorkspace': '添加工作区…',
  'picker.scratchTitle': '不在工作区',
  'picker.starting': '正在创建临时目录…',
  'picker.loading': '加载中…',
  'picker.retry': '重新读取工作区',
  'picker.defaultWorkspace': '默认工作区',
  'picker.cancel': '取消',
  'picker.errorTitle': '无法完成',
  'picker.scratchHint': '使用同一个临时目录和名为「不在工作区」的工作区，保留现有项目。',
} as const

/** Key domain of the `sessionBridge` namespace. */
export type SessionBridgeKey = keyof typeof zh

/** English dictionary, key-identical to the Chinese source of truth. */
export const en: Record<SessionBridgeKey, string> = {
  'delete.action': 'Delete session…',
  'delete.checkingAction': 'Delete session (checking…)',
  'delete.runningAction': 'Delete session (running)',
  'delete.unavailableAction': 'Delete session (unsupported by Host)',
  'delete.failedAction': 'Delete session (check failed; reopen menu)',
  'delete.title': 'Delete chat history?',
  'delete.description': 'This permanently deletes this session’s chat history and cannot be undone. Files in the workspace are kept.',
  'delete.confirm': 'Delete permanently',
  'delete.pending': 'Deleting…',
  'delete.done': 'Chat history deleted',
  'delete.notArchived': 'This Host can only delete archived sessions. Archive it before deleting.',
  'delete.busy': 'This session is running, has queued work, or is owned by another task. Finish that activity, then retry.',
  'delete.children': 'This session has derived sessions. Handle those before deleting their parent.',
  'delete.unsupported': 'This Host cannot safely delete chat history: it lacks a deletion path coordinating writer locks, derived sessions and indexes.',
  'delete.checking': 'Checking this Host’s deletion capability…',
  'delete.checkFailed': 'Could not check this Host’s deletion capability. Reopen the menu to retry.',
  'delete.failed': 'Deletion did not complete. Please retry.',
  'delete.unconfirmed': 'Deletion could not be confirmed. Check whether the session is still there.',
  'delete.cleanupPending': 'Deletion started, but related records still need cleanup. Retry; reloading the plugin also resumes cleanup.',
  'delete.notFound': 'This session no longer exists.',
  'delete.running': 'This session is running. Stop it before deleting.',
  'move.session': 'Session',
  'move.pending': 'Moving…',
  'move.done': 'Session moved',
  'move.busy': 'This session is open or running in this app. Stop its activity before moving.',
  'move.active': 'This session still has active work. Stop it before moving.',
  'move.unsupported': 'This Host lacks a safe session move interface.',
  'move.failed': 'The move did not complete. Please retry.',
  'move.unconfirmed': 'Move result unavailable. Check the session’s current workspace.',
  'move.cleanupPending': 'Workspace update is incomplete. Drag the session again to retry.',
  'move.same': 'The session is already in that workspace.',
  'move.targetMissing': 'The target workspace no longer exists. Reopen the menu.',
  'move.archivedNote': 'Archive and pin state are kept.',
  'chip.copy': 'Copy session ID',
  'chip.copied': 'Copied',
  'chip.failed': 'Copy failed',
  'chip.open': 'Session identity and location',
  'chip.idRegion': 'Full session ID: {id}. Use the left and right arrow keys to scroll.',
  'menu.copyCwd': 'Copy working directory',
  'menu.copyBridge': 'Copy /bridge reference',
  'menu.cwdUnavailable': 'This session’s working directory is not available yet',
  'panel.title': 'Session identity',
  'panel.id': 'Session ID',
  'panel.cwd': 'Working directory',
  'panel.cwdUnknown': '(unknown)',
  'panel.bridge': 'Reference from another session',
  'panel.bridgeHint': 'Paste this into another session\'s composer to message this one.',
  'panel.copyField': 'Copy {field}',
  'panel.close': 'Close',
  'picker.choose': 'Choose workspace',
  'picker.back': 'Back',
  'picker.search': 'Search workspaces',
  'picker.noMatches': 'No matching workspaces',
  'picker.previous': 'Previous page',
  'picker.next': 'Next page',
  'picker.addWorkspace': 'Add workspace…',
  'picker.scratchTitle': 'Outside a workspace',
  'picker.starting': 'Creating a temp folder…',
  'picker.loading': 'Loading…',
  'picker.retry': 'Reload workspaces',
  'picker.defaultWorkspace': 'Default workspace',
  'picker.cancel': 'Cancel',
  'picker.errorTitle': 'Could not complete',
  'picker.scratchHint': 'Reuse one temporary folder and a workspace named "Outside a workspace", leaving existing projects unchanged.',
}

export type Translate = (key: SessionBridgeKey, params?: Record<string, string | number>) => string

export function translateBridgeText(t: Translate | undefined, key: SessionBridgeKey, params?: Record<string, string | number>): string {
  if (t !== undefined) return t(key, params)
  const pattern = en[key]
  if (params === undefined) return pattern
  return pattern.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] === undefined ? match : String(params[name]))
}
