/**
 * A drop-in replacement for the blank-session workspace picker that adds one
 * row: **not in a workspace**.
 *
 * DSH's New Session screen offers exactly one route — pick a registered
 * Workspace, or adopt a host directory *as* a Workspace (`添加工作区…`). There
 * is no way to say "put me somewhere throwaway and don't make it a project",
 * which is why scratch folders created by the host half's `session_scratch`
 * end up littering that very list.
 *
 * ## Why this is a replacement and not a contribution
 *
 * `conversation.hero.workspace` is a `single` slot: occupancy is per priority,
 * and a different priority *shadows* rather than composes. There is no list
 * seat anywhere in the hero — `conversation.hero.workspace`,
 * `.directoryFlow`, `.agentPreset`, and `.brand.mark` are all `single`, and the
 * only free one is the whale logo. So the row cannot be added beside the
 * shipped one; the only way in is to take the cell.
 *
 * The shipped implementation could not be wrapped either: its `renderSlot` for
 * the `conversation.hero.workspace.directoryFlow` child is synthesized by the
 * render machinery from the entry's own `children` declaration, and
 * re-declaring that slot name throws (`slot "…" is already declared`) because
 * shadowing does not unregister the shadowed entry.
 *
 * So this component reproduces the shipped picker — same primitives, same
 * states, same error surface — from
 * `@deepseek-ai/dsh-client-ui-workspace/src/client/WorkspacePicker.tsx`, and
 * replaces only the directory-flow indirection with a direct call to the same
 * host chooser the native occupant used (`uiWorkspace.pickDirectory()`). Every
 * host interaction sits behind a `try`/`catch` that reports through this
 * component's own error dialog, so a changed Host contract degrades into a
 * visible message instead of taking the New Session screen down.
 *
 * @module dsh-session-bridge/client/ScratchWorkspacePicker
 */

import { useCallback } from 'react'
import type { ReactNode } from 'react'
import { Button, IconFolderCloseRegular, IconPlusOutlineRegular, IconSparkleRegular, Menu, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import { translateBridgeText as text } from './locales.js'
import { ADD_WORKSPACE, RETRY, SCRATCH, useScratchPicker } from './scratch-picker-model.js'
import type { ScratchWorkspacePickerProps } from './scratch-picker-model.js'

export type { ScratchPickerInjected, ScratchWorkspacePickerProps } from './scratch-picker-model.js'

/**
 * Render the blank-session picker with the extra "not in a workspace" row.
 * @param props - owner share, the injected host callbacks, and the translator.
 * @returns the menu and its error dialog.
 */
export function ScratchWorkspacePicker(props: ScratchWorkspacePickerProps): ReactNode {
  const { open, anchorRef, selectedId, onClose, t } = props
  const {
    snapshot, workspaces, scratch, scratchTitle, scratchWorkspaceId, canListWorkspaces,
    busy, error, lookingUpScratch, lookupFailed, handleSelect, closeModal,
  } = useScratchPicker(props)

  const getAnchorRect = useCallback(
    () => anchorRef?.current?.getBoundingClientRect() ?? null,
    [anchorRef],
  )

  const workspaceItems: MenuEntry[] = (canListWorkspaces ? workspaces : []).filter(workspace => workspace.workspaceId !== scratchWorkspaceId).map(workspace => ({
    id: workspace.workspaceId,
    label: workspace.title,
    icon: <IconFolderCloseRegular size={16} />,
    disabled: busy,
  }))

  // The fixed-directory identity is last in the same scrolling list. Reuse
  // its real id and saved title; a same-named project stays in the main list.
  const addEntries: MenuEntry[] = [
    {
      id: ADD_WORKSPACE,
      label: text(t, 'picker.addWorkspace'),
      icon: <IconPlusOutlineRegular size={16} />,
      disabled: busy,
    },
  ]
  const retryEntries: MenuEntry[] = lookupFailed ? [{
    id: RETRY, label: text(t, 'picker.retry'), disabled: busy || lookingUpScratch,
  }] : []
  const scratchEntries: MenuEntry[] = [{
      id: scratch?.workspaceId ?? SCRATCH,
      label: scratch?.title ?? (busy ? text(t, 'picker.starting') : scratchTitle),
      icon: <IconSparkleRegular size={16} />,
      disabled: busy || (scratch === undefined && (lookingUpScratch || lookupFailed)),
    }]
  const items: MenuEntry[] = [...workspaceItems, ...retryEntries, ...addEntries, ...scratchEntries]

  return (
    <>
      <Menu
        open={open}
        anchor={null}
        items={items}
        selectedId={selectedId}
        onSelect={handleSelect}
        onClose={onClose}
        side="bottom"
        portal
        getAnchorRect={getAnchorRect}
      />
      {open && (snapshot.phase === 'pending' || lookingUpScratch) && (
        <div className="dsh-sbp-status" role="status">{text(t, 'picker.loading')}</div>
      )}
      <Modal
        open={error !== null}
        onClose={closeModal}
        closeLabel={text(t, 'panel.close')}
        title={text(t, 'picker.errorTitle')}
        footer={<Button variant="outline" onClick={closeModal}>{text(t, 'picker.cancel')}</Button>}
      >
        <div role="alert">{error}</div>
      </Modal>
      {/* The scratch row's own explanation, surfaced while it is the only entry
          (no Workspaces yet) so the choice is legible before it is made. */}
      {open && workspaces.length === 0 && (
        <div className="dsh-sbp-hint" role="note">
          {text(t, 'picker.scratchHint')}
        </div>
      )}
    </>
  )
}
