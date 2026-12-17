/** New Session owns the trigger. Its single workspace slot supplies this view. */
import { useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import {
  Button, IconCheckOutlineRegular, IconChevronLeftOutlineRegular, IconFolderCloseRegular,
  IconPlusOutlineRegular, IconSparkleRegular, Modal,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { translateBridgeText as text } from './locales.js'
import { ADD_WORKSPACE, RETRY, SCRATCH, useScratchPicker } from './scratch-picker-model.js'
import type { ScratchWorkspacePickerProps } from './scratch-picker-model.js'

export type { ScratchPickerInjected, ScratchWorkspacePickerProps } from './scratch-picker-model.js'

type PickerState = ReturnType<typeof useScratchPicker>
type ViewProps = Pick<ScratchWorkspacePickerProps, 'selectedId' | 'onClose' | 't'> & { state: PickerState }

// Arrow navigation supplements native Tab, Enter and Space. The Host modal
// handles IME-aware Escape, outside clicks, focus containment and restoration.
function navigate(event: KeyboardEvent<HTMLElement>): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')]
  const current = rows.indexOf(event.target as HTMLButtonElement)
  if (current < 0) return
  const last = rows.length - 1
  const index = { ArrowDown: current === last ? 0 : current + 1, ArrowUp: current === 0 ? last : current - 1,
    Home: 0, End: last }[event.key]
  if (typeof index !== 'number') return
  event.preventDefault()
  rows[index]?.focus()
}

function WorkspacePage({ selectedId, onClose, t, state }: ViewProps): ReactNode {
  const {
    snapshot, workspaces, scratch, scratchTitle, scratchWorkspaceId, canListWorkspaces,
    busy, lookingUpScratch, lookupFailed, handleSelect,
  } = state
  const list = useRef<HTMLElement>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState<number>()
  const projects = canListWorkspaces ? workspaces.filter(w => w.workspaceId !== scratchWorkspaceId) : []
  const searchable = projects.length > 12
  const term = searchable ? query.trim().toLocaleLowerCase() : ''
  const matches = term ? projects.filter(w => w.title.toLocaleLowerCase().includes(term)) : projects
  const size = 5
  const pages = Math.ceil(matches.length / size)
  const selectedPage = Math.max(0, Math.floor(matches.findIndex(w => w.workspaceId === selectedId) / size))
  const current = Math.max(0, Math.min(page ?? selectedPage, pages - 1))
  const title = text(t, 'picker.choose')

  function row(id: string, label: string, icon: ReactNode, disabled = false) {
    return (
      <button key={id} type="button" className="dsh-sbp-row" data-id={id}
        disabled={busy || disabled} aria-current={selectedId === id ? 'true' : undefined}
        title={label} onClick={() => handleSelect(id)}>
        <span className="dsh-sbp-icon" aria-hidden="true">{icon}</span>
        <span className="dsh-sbp-label">{label}</span>
        {selectedId === id && <span className="dsh-sbp-icon" aria-hidden="true"><IconCheckOutlineRegular size={16} /></span>}
      </button>
    )
  }

  // Keep both creation routes available on every page, including no matches.
  // Closing the view discards its filter and page without resetting the model.
  return (
    <Modal headless backdropBlur={false} open title={title} onClose={onClose} className="dsh-sbp-dialog">
      <div className="dsh-sbp-page">
        <button className="dsh-sbp-back" type="button" data-modal-autofocus onClick={onClose}
          onKeyDown={event => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
            const rows = list.current?.querySelectorAll<HTMLButtonElement>('button:enabled')
            if (!rows?.length) return
            event.preventDefault()
            rows[event.key === 'ArrowUp' ? rows.length - 1 : 0]?.focus()
          }}>
          <IconChevronLeftOutlineRegular size={16} />{text(t, 'picker.back')}
        </button>
        <h2>{title}</h2>
        {searchable && <input className="dsh-sbp-search" type="text" value={query}
          aria-label={text(t, 'picker.search')} placeholder={text(t, 'picker.search')}
          onChange={event => { setQuery(event.currentTarget.value); setPage(0) }} />}
        <nav aria-label={title} ref={list} onKeyDown={navigate} className="dsh-sbp-group">
          {matches.slice(current * size, (current + 1) * size).map(workspace =>
            row(workspace.workspaceId, workspace.title, <IconFolderCloseRegular size={16} />))}
          {term && !matches.length && <div className="dsh-sbp-status" role="status">{text(t, 'picker.noMatches')}</div>}
          {lookupFailed && row(RETRY, text(t, 'picker.retry'), <IconFolderCloseRegular size={16} />, lookingUpScratch)}
          {row(ADD_WORKSPACE, text(t, 'picker.addWorkspace'), <IconPlusOutlineRegular size={16} />)}
          {row(scratch?.workspaceId ?? SCRATCH, scratch?.title ?? (busy ? text(t, 'picker.starting') : scratchTitle),
            <IconSparkleRegular size={16} />, scratch === undefined && (lookingUpScratch || lookupFailed))}
        </nav>
        {pages > 1 && (
          <div className="dsh-sbp-pages">
            <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)}>{text(t, 'picker.previous')}</button>
            <span aria-live="polite">{current + 1} / {pages}</span>
            <button type="button" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>{text(t, 'picker.next')}</button>
          </div>
        )}
        {(snapshot.phase === 'pending' || lookingUpScratch) && (
          <div className="dsh-sbp-status" role="status">{text(t, 'picker.loading')}</div>
        )}
        {!workspaces.length && <div className="dsh-sbp-hint" role="note">{text(t, 'picker.scratchHint')}</div>}
      </div>
    </Modal>
  )
}

export function ScratchWorkspacePicker(props: ScratchWorkspacePickerProps): ReactNode {
  const { open, anchorRef, selectedId, onClose, t } = props
  const state = useScratchPicker(props)
  const { error, closeModal } = state
  // The owner renders its button outside this slot. Announce the replacement
  // dialog only while this instance owns the trigger, including on hot unload.
  useLayoutEffect(() => {
    const trigger = anchorRef?.current
    if (!trigger || trigger.getAttribute('aria-haspopup') !== 'menu') return
    trigger.setAttribute('aria-haspopup', 'dialog')
    return () => {
      if (trigger.getAttribute('aria-haspopup') === 'dialog') trigger.setAttribute('aria-haspopup', 'menu')
    }
  }, [anchorRef])

  return (
    <>
      {open && <WorkspacePage state={state} selectedId={selectedId} onClose={onClose} t={t} />}
      <Modal
        open={error !== null} backdropBlur={false} className="dsh-sbp-notice"
        onClose={closeModal}
        closeLabel={text(t, 'panel.close')}
        title={text(t, 'picker.errorTitle')}
        footer={<Button variant="outline" onClick={closeModal}>{text(t, 'picker.cancel')}</Button>}
      >
        <div role="alert">{error}</div>
      </Modal>
    </>
  )
}
