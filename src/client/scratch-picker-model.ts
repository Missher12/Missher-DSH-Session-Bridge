import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import { translateBridgeText as text } from './locales.js'
import type { Translate } from './locales.js'

/** Menu row id of the shipped "adopt a host directory" action. */
export const ADD_WORKSPACE = '::add-workspace'

/** Menu row id of this plugin's "not in a workspace" action. */
export const SCRATCH = '::scratch-session'
export const RETRY = '::scratch-retry'

/** One Workspace as the picker lists it. */
interface WorkspaceRow {
  readonly workspaceId: string
  readonly title: string
}

/** Minimal structural view of the client workspace snapshot. */
interface WorkspaceSnapshotLike {
  readonly items: readonly WorkspaceRow[]
  readonly phase?: string
}

/** The business face this entry injects. */
export interface ScratchPickerInjected {
  /** Adopt a host directory as a real Workspace (the shipped `添加工作区…` path). */
  readonly createWorkspace: (input: { readonly path: string }) => Promise<{ readonly workspaceId: string }>
  /** Run the host's own directory chooser; resolves the chosen absolute path. */
  readonly pickDirectory: () => Promise<string | null>
  /** Read the configured scratch identity; opening the menu must not create a workspace. */
  readonly findScratchWorkspace: (signal: AbortSignal) => Promise<string | null>
  /**
   * Point the New Session flow at the one stable scratch Workspace, creating
   * it on first use.
   *
   * It has to be a Workspace: DSH leaves a blank Session with no owning
   * Workspace inert, so the New Session screen would ask for a workspace
   * instead of accepting a first message. There is exactly one, named by the
   * caller, so repeated use never grows the sidebar.
   *
   * @param title - human-readable name for the scratch Workspace.
   * @returns the Workspace the caller should hand to the owner's `onPick`.
   */
  readonly startScratchSession: (title: string) => Promise<{ readonly workspaceId: string }>
}

/** Props this entry receives as the occupant of the blank-session picker. */
export interface ScratchWorkspacePickerProps extends ScratchPickerInjected {
  readonly open: boolean
  readonly anchorRef?: RefObject<HTMLElement | null> | undefined
  readonly selectedId?: string | undefined
  readonly onPick: (workspaceId: string) => void
  readonly onClose: () => void
  readonly useWorkspaces: <S>(select: (snapshot: WorkspaceSnapshotLike) => S) => S
  readonly t?: Translate
}

/** Render one thrown value as a single diagnostic line. */
function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason)
}

export function useScratchPicker({
  open, onPick, onClose, useWorkspaces, createWorkspace, pickDirectory, findScratchWorkspace, startScratchSession, t,
}: ScratchWorkspacePickerProps) {
  const snapshot = useWorkspaces(state => state)
  const workspaces = snapshot.items
  const scratchTitle = text(t, 'picker.scratchTitle')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scratchWorkspaceId, setScratchWorkspaceId] = useState<string | null>(null)
  const [lookingUpScratch, setLookingUpScratch] = useState(true)
  const [lookupFailed, setLookupFailed] = useState(false)
  const [lookupRevision, setLookupRevision] = useState(0)
  const workspaceIds = workspaces.map(workspace => workspace.workspaceId).join('\0')

  // The normal list already contains a registered scratch workspace. Resolve
  // its identity from the Host, so a rename or a same-named real project does
  // not cause a second entry or hide the wrong action.
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    setLookingUpScratch(true)
    setLookupFailed(false)
    void findScratchWorkspace(controller.signal).then((id) => {
      if (!controller.signal.aborted) setScratchWorkspaceId(id)
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) {
        setScratchWorkspaceId(previous => workspaces.some(workspace => workspace.workspaceId === previous) ? previous : null)
        setLookupFailed(true)
        setError(messageOf(reason))
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLookingUpScratch(false)
    })
    return () => { controller.abort() }
  }, [open, workspaceIds, findScratchWorkspace, lookupRevision])

  const selectWorkspace = (choose: () => Promise<void>): void => {
    onClose()
    setBusy(true)
    void (async () => {
      try { await choose() }
      catch (reason: unknown) { setError(messageOf(reason)) }
      finally { setBusy(false) }
    })()
  }

  const chooseDirectory = (): void => selectWorkspace(async () => {
    const path = await pickDirectory()
    if (path === null || path.length === 0) return
    const workspace = await createWorkspace({ path })
    onPick(workspace.workspaceId)
  })
  const startScratch = (): void => selectWorkspace(async () => {
    const { workspaceId } = await startScratchSession(scratchTitle)
    setScratchWorkspaceId(workspaceId)
    onPick(workspaceId)
  })

  const handleSelect = (id: string): void => {
    if (id === RETRY) {
      setError(null)
      setLookupRevision(previous => previous + 1)
      return
    }
    if (id === ADD_WORKSPACE) {
      chooseDirectory()
      return
    }
    if (id === SCRATCH || id === scratchWorkspaceId) {
      startScratch()
      return
    }
    onPick(id)
  }

  const scratch = workspaces.find(workspace => workspace.workspaceId === scratchWorkspaceId)
  // Until the first identity is known, showing the ordinary list would flash
  // scratch at its saved position and then move it below Add workspace.
  const canListWorkspaces = (!lookingUpScratch && !lookupFailed) || scratch !== undefined
  return {
    snapshot, workspaces, scratch, scratchTitle, scratchWorkspaceId, canListWorkspaces,
    busy, error, lookingUpScratch, lookupFailed, handleSelect,
    closeModal: () => { setError(null) },
  }
}
