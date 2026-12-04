/**
 * The session-identity chip: a header control that shows this session's id in
 * full and puts it — or its working directory, or a ready-to-paste `/bridge`
 * prefix — on the clipboard in one click.
 *
 * This is the human half of the bridge. The model already has `session_send`;
 * a person reading a conversation had no way to obtain the id that call takes,
 * so the feature was unusable from the UI. The affordance deliberately mirrors
 * Codex's status panel, where the session id is a first-class copy target
 * rather than text that happens to be on screen.
 *
 * Three Host layout facts shape everything below, and a plugin cannot change
 * any of them:
 *
 * 1. The header action band is `flex: none` inside a title row whose cluster is
 *    `min-width: 0`, and the active session root has `overflow: hidden`. A
 *    control that claims its content width there is clipped, never shrunk, and
 *    a percentage cap resolves against the band's own content width rather than
 *    the row's remaining space. So the chip measures the width actually left
 *    for it inside the ancestor that would clip it, and caps itself to that.
 * 2. The id is never wrapped, elided, or prefix-stripped: an id you cannot read
 *    back is not an id. When the cap bites, the id scrolls inside its own
 *    region, which is its own tab stop so the glyphs past the edge stay
 *    keyboard-reachable. The copy affordance and the caret are siblings outside
 *    that region, so narrowness cannot take them away.
 * 3. The expanded panel is absolutely positioned chrome. Inside the header it
 *    would still be clipped by that `overflow: hidden`, so it renders through
 *    the plugin's own `shell.overlay` cell and is positioned in viewport
 *    coordinates against the control's rect.
 *
 * @module dsh-session-bridge/client/SessionIdChip
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { copyPayload, writeClipboard } from './clipboard.js'
import type { CopyOutcome, CopyPayload } from './clipboard.js'
import { useAnchoredStyle, useCappedWidth } from './chip-geometry.js'
import { usePanelState } from './chip-state.js'
import type { ChipPanelActions } from './chip-state.js'
import { translateBridgeText as text } from './locales.js'
import type { Translate } from './locales.js'

export { createChipPanelActions } from './chip-state.js'
export type { ChipPanelActions, ChipPanelState } from './chip-state.js'

/** Minimal structural view of the composer's session snapshot. */
interface SessionSnapshotLike {
  readonly byId: Readonly<Record<string, { readonly cwd?: string } | undefined>>
}

/** Props this entry receives from the conversation session header. */
export interface SessionIdChipProps {
  /** Durable id of the session this header belongs to. */
  readonly sessionId: string
  /** Session snapshot selector; used only to surface the working directory. */
  readonly useSessions?: <T>(select: (snapshot: SessionSnapshotLike) => T) => T
  /** Shared panel store, created once by the client entry. */
  readonly chip?: ChipPanelActions
  /** Namespace translator injected by the slot registration's `locale`. */
  readonly t?: Translate
}

/** How long a copy acknowledgement stays before the chip resets. */
const ACK_MS = 1_600

/** Pixels one arrow-key press moves the scrollable id region. */
const ID_SCROLL_STEP = 24

/** One copy target row: label, exact value, and its own press state. */
interface RowProps {
  readonly fieldKey: CopyPayload['key']
  readonly label: string
  readonly value: string
  /** Optional explanatory line under the value. */
  readonly hint?: string
  /** `undefined` renders the row as un-copyable (an unknown cwd). */
  readonly payload?: CopyPayload
  readonly state?: CopyOutcome
  readonly onCopy: (payload: CopyPayload) => void
  readonly t?: Translate
}

/** Icon: the two-sheet copy glyph used by the copy affordances. */
function CopyIcon(): ReactNode {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.75" y="5.75" width="8.5" height="8.5" rx="2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.25 3.75A2 2 0 0 0 8.25 1.75h-4.5a2 2 0 0 0-2 2v4.5a2 2 0 0 0 2 2"
        stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

/** Icon: the confirmation check shown in place of the copy glyph. */
function CheckIcon(): ReactNode {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 8.5 6.5 11.5 12.5 5" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Icon: the caret that opens the identity panel. */
function CaretIcon({ open }: { readonly open: boolean }): ReactNode {
  return (
    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden="true"
      className={open ? 'dsh-sbc-caretGlyph dsh-sbc-caretOpen' : 'dsh-sbc-caretGlyph'}>
      <path d="M4 6.5 8 10.5 12 6.5" stroke="currentColor" strokeWidth="1.6"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** What one key press does to the id region, or `null` when the key is not ours. */
function scrollTarget(key: string, scrollLeft: number): number | null {
  switch (key) {
    case 'ArrowRight': return scrollLeft + ID_SCROLL_STEP
    case 'ArrowLeft': return scrollLeft - ID_SCROLL_STEP
    // Absolute bounds rather than deltas: the browser clamps these to the
    // scrollable range, so they land on the true ends from any position.
    case 'End': return Number.MAX_SAFE_INTEGER
    case 'Home': return 0
    // Enter and Space are deliberately absent: they belong to the enclosing
    // copy button, and the id region must not swallow them.
    default: return null
  }
}

/**
 * The scrollable id region.
 *
 * The complete id is rendered, always: nothing here truncates, elides, or hides
 * part of the string from assistive technology. The region is its own tab stop
 * because a horizontally scrolled line is otherwise reachable by pointer only;
 * the arrow keys and Home/End scroll it. Enter and Space are deliberately not
 * handled, so the enclosing copy button keeps them.
 *
 * @param props - the exact id and the translator for its accessible name.
 * @returns the id region.
 */
function ChipId({ sessionId, t }: { readonly sessionId: string; readonly t?: Translate }): ReactNode {
  const regionRef = useRef<HTMLSpanElement>(null)
  const onKeyDown = (event: { key: string; preventDefault(): void; stopPropagation(): void }): void => {
    const region = regionRef.current
    if (region === null) return
    const target = scrollTarget(event.key, region.scrollLeft)
    if (target === null) return
    event.preventDefault()
    event.stopPropagation()
    region.scrollLeft = target
  }
  return (
    <span
      ref={regionRef}
      className="dsh-sbc-chipId"
      role="group"
      tabIndex={0}
      aria-label={text(t, 'chip.idRegion', { id: sessionId })}
      title={sessionId}
      onKeyDown={onKeyDown}
    >{sessionId}</span>
  )
}

/** One copyable row inside the identity panel. */
function Row({ fieldKey, label, value, hint, payload, state, onCopy, t }: RowProps): ReactNode {
  const copyable = payload !== undefined
  return (
    <div className="dsh-sbc-row" data-field={fieldKey}>
      <div className="dsh-sbc-rowHead">
        <span className="dsh-sbc-rowLabel">{label}</span>
        {copyable
          ? (
            <button
              type="button"
              className="dsh-sbc-rowCopy"
              data-copy-state={state ?? 'idle'}
              aria-label={text(t, 'panel.copyField', { field: label })}
              title={state === 'copied' ? text(t, 'chip.copied') : text(t, 'panel.copyField', { field: label })}
              onClick={() => { onCopy(payload) }}
            >
              {state === 'copied' ? <CheckIcon /> : <CopyIcon />}
            </button>
          )
          : null}
      </div>
      <code className="dsh-sbc-rowValue" title={value}>{value}</code>
      {hint !== undefined ? <p className="dsh-sbc-rowHint">{hint}</p> : null}
    </div>
  )
}

/**
 * Render the identity chip for one session.
 *
 * The collapsed chip copies the full id on a single press — the common case —
 * and its caret opens the panel holding the id, the working directory, and the
 * `/bridge` prefix. Every field acknowledges its own outcome, so a clipboard
 * refusal is visible instead of silent.
 *
 * @param props - the session id, the session snapshot selector, the shared
 * panel store, and the translator.
 * @returns the chip. Its panel renders from the overlay cell.
 */
export function SessionIdChip({ sessionId, useSessions, chip, t }: SessionIdChipProps): ReactNode {
  const cwd = useSessions === undefined
    ? undefined
    : useSessions(snapshot => snapshot?.byId?.[sessionId]?.cwd)
  const [ack, setAck] = useState<{ key: CopyPayload['key']; outcome: CopyOutcome } | undefined>(undefined)
  const { ref, available } = useCappedWidth()
  const state = usePanelState(chip)
  const open = state?.open ?? false

  // The chip is the only writer of its own geometry, so the overlay never has
  // to guess where the control is or how wide it may be.
  useEffect(() => {
    chip?.measure({
      anchor: ref.current, available, sessionId,
      ...cwd === undefined ? {} : { cwd },
    })
  }, [chip, ref, available, sessionId, cwd])

  // Retract exactly this element's registration. The anchor is captured when the
  // effect runs because React clears the ref before running cleanup. Scoped by
  // identity, so a chip that unmounts after a replacement mounted cannot clear
  // the successor's id, cwd, or anchor.
  useEffect(() => {
    const anchor = ref.current
    return () => { chip?.release(anchor) }
  }, [chip, ref])

  // One acknowledgement at a time, cleared on a timer so the chip returns to
  // its resting state without any further interaction.
  useEffect(() => {
    if (ack === undefined) return
    const timer = setTimeout(() => { setAck(undefined) }, ACK_MS)
    return () => { clearTimeout(timer) }
  }, [ack])

  const copy = async (payload: CopyPayload | undefined): Promise<void> => {
    if (payload === undefined) return
    const outcome = await writeClipboard(payload.text)
    setAck({ key: payload.key, outcome })
  }

  const idPayload = copyPayload('id', sessionId, cwd)
  const chipAck = ack?.key === 'id' ? ack.outcome : undefined
  const chipLabel = chipAck === 'copied'
    ? text(t, 'chip.copied')
    : chipAck === 'failed' ? text(t, 'chip.failed') : text(t, 'chip.copy')

  return (
    <div ref={ref} className="dsh-sbc-root" data-session-id={sessionId}>
      <button
        type="button"
        className="dsh-sbc-chip"
        data-copy-state={chipAck ?? 'idle'}
        aria-label={chipLabel}
        title={`${text(t, 'chip.copy')} · ${sessionId}`}
        onClick={() => { void copy(idPayload) }}
      >
        <ChipId sessionId={sessionId} {...t === undefined ? {} : { t }} />
        <span className="dsh-sbc-chipIcon">{chipAck === 'copied' ? <CheckIcon /> : <CopyIcon />}</span>
      </button>
      <button
        type="button"
        className="dsh-sbc-caret"
        aria-expanded={open}
        aria-label={text(t, 'chip.open')}
        title={text(t, 'chip.open')}
        onClick={() => { chip?.setOpen(!open) }}
      >
        <CaretIcon open={open} />
      </button>
    </div>
  )
}

/**
 * Render the chip's identity panel into the shell's overlay layer.
 *
 * The panel is a fixed overlay clamped against the viewport, so it is never
 * clipped by the header's `overflow: hidden`. Only the id line stays on one
 * line; the working directory and `/bridge` rows wrap normally, so a long path
 * is readable instead of cut off. Escape closes the panel and returns focus to
 * the control that opened it, and an outside pointer press dismisses it.
 *
 * @param props - the shared panel store and the translator.
 * @returns the panel, or `null` while it is closed.
 */
export function ChipPanelOverlay({ chip, t }: { readonly chip: ChipPanelActions; readonly t?: Translate }): ReactNode {
  const state = usePanelState(chip)
  // A callback ref, not a ref object: the dismissal effect has to re-run when
  // the panel element actually arrives, and a ref object does not re-render.
  const [panel, setPanel] = useState<HTMLDivElement | null>(null)
  const [ack, setAck] = useState<{ key: CopyPayload['key']; outcome: CopyOutcome } | undefined>(undefined)
  const anchor = state?.anchor ?? null
  // A detached anchor is not an anchor: the panel stays closed rather than
  // floating at the last coordinates of an element that no longer exists.
  const open = state?.open === true && anchor !== null && anchor.isConnected
  const style = useAnchoredStyle(anchor, panel, open)

  const dismiss = useCallback(() => { chip.setOpen(false) }, [chip])
  // The panel is portaled, so it is named alongside the trigger; a press inside
  // either one is not an outside press.
  useCloseOnOutsidePointer(anchor, panel, open, dismiss)

  // Escape is handled here rather than by a modal layer: this is a non-modal
  // popover, so the page behind it keeps working while it is open.
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      chip.setOpen(false)
      // Return focus to the control that opened the panel, so the keyboard path
      // is not stranded on a dismissed surface.
      const caret = anchor?.querySelector<HTMLElement>('.dsh-sbc-caret')
      caret?.focus()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => { document.removeEventListener('keydown', onKeyDown, true) }
  }, [open, chip, anchor])

  useEffect(() => {
    if (ack === undefined) return
    const timer = setTimeout(() => { setAck(undefined) }, ACK_MS)
    return () => { clearTimeout(timer) }
  }, [ack])

  const copy = async (payload: CopyPayload | undefined): Promise<void> => {
    if (payload === undefined) return
    const outcome = await writeClipboard(payload.text)
    setAck({ key: payload.key, outcome })
  }

  if (!open || state === null || style === null) return null
  const sessionId = state.sessionId
  const cwd = state.cwd
  const idPayload = copyPayload('id', sessionId, cwd)
  const cwdPayload = copyPayload('cwd', sessionId, cwd)
  const bridgePayload = copyPayload('bridge', sessionId, cwd)

  return (
    <div ref={setPanel} className="dsh-sbc-panel" style={style} role="dialog" aria-label={text(t, 'panel.title')}>
      <div className="dsh-sbc-panelTitle">{text(t, 'panel.title')}</div>
      <Row
        fieldKey="id"
        label={text(t, 'panel.id')}
        value={sessionId}
        {...idPayload === undefined ? {} : { payload: idPayload }}
        {...ack?.key === 'id' ? { state: ack.outcome } : {}}
        onCopy={payload => { void copy(payload) }}
        {...t === undefined ? {} : { t }}
      />
      <Row
        fieldKey="cwd"
        label={text(t, 'panel.cwd')}
        value={cwd === undefined || cwd.length === 0 ? text(t, 'panel.cwdUnknown') : cwd}
        {...cwdPayload === undefined ? {} : { payload: cwdPayload }}
        {...ack?.key === 'cwd' ? { state: ack.outcome } : {}}
        onCopy={payload => { void copy(payload) }}
        {...t === undefined ? {} : { t }}
      />
      <Row
        fieldKey="bridge"
        label={text(t, 'panel.bridge')}
        value={bridgePayload?.text.trimEnd() ?? ''}
        hint={text(t, 'panel.bridgeHint')}
        {...bridgePayload === undefined ? {} : { payload: bridgePayload }}
        {...ack?.key === 'bridge' ? { state: ack.outcome } : {}}
        onCopy={payload => { void copy(payload) }}
        {...t === undefined ? {} : { t }}
      />
    </div>
  )
}

/**
 * Close a popover when a pointerdown lands outside the elements that own it.
 *
 * Written here rather than taken from the primitives package: this plugin's
 * browser half links against exactly three module ids, and the runtime import
 * surface is part of its compatibility contract with the Host. The behaviour is
 * the same one the shell's own popovers use — a capture-free document listener
 * that detaches as soon as the surface closes.
 *
 * @param root - the trigger's element; `null` while the trigger is unmounted.
 * @param surface - the portaled panel's element; `null` while it is closed.
 * @param open - whether the surface is showing.
 * @param close - invoked when the press landed outside both elements.
 */
function useCloseOnOutsidePointer(
  root: HTMLElement | null,
  surface: HTMLElement | null,
  open: boolean,
  close: () => void,
): void {
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (root?.contains(target) === true || surface?.contains(target) === true) return
      close()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => { document.removeEventListener('pointerdown', onPointerDown, true) }
  }, [root, surface, open, close])
}
