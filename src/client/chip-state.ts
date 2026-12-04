import { useCallback, useSyncExternalStore } from 'react'
import { createActionState } from './action-state.js'

/**
 * Everything the header chip and its overlay panel share.
 *
 * The two render in different slots, so neither can hold the other's props:
 * the chip publishes where it is, what id it is showing, and whether its panel
 * is open, and the overlay reads that. Keeping it in one store also means the
 * panel survives a hot reload of either cell.
 */
export interface ChipPanelState {
  /** The chip's root element; `null` until it mounts. */
  readonly anchor: HTMLElement | null
  /** Inline size the header row leaves for the chip, in CSS pixels. */
  readonly available: number | null
  /** The id the chip is currently showing. */
  readonly sessionId: string
  /** The session's working directory, when the client knows it. */
  readonly cwd?: string
  readonly open: boolean
}

/** Store behind the chip and its overlay cell. */
export interface ChipPanelActions {
  getSnapshot(): ChipPanelState
  subscribe(listener: () => void): () => void
  /** Publish a new measurement from the header chip. */
  measure(next: { readonly anchor: HTMLElement | null; readonly available: number | null; readonly sessionId: string; readonly cwd?: string }): void
  /**
   * Retract this chip's identity on unmount.
   *
   * Scoped to the element that published it: a chip that unmounts while a new
   * one has already taken over must not clear the successor's id, cwd, or
   * anchor. A different element is left exactly as it is.
   */
  release(anchor: HTMLElement | null): void
  setOpen(open: boolean): void
  dispose(): void
}

/** The initial, not-yet-measured state. */
const IDLE: ChipPanelState = { anchor: null, available: null, sessionId: '', open: false }

/**
 * Create the shared chip store.
 *
 * @returns the store the header cell and the overlay cell both read.
 */
export function createChipPanelActions(): ChipPanelActions {
  const { getSnapshot, subscribe, publish, dispose, isDisposed } = createActionState(IDLE)
  return {
    getSnapshot,
    subscribe,
    measure(next) {
      if (isDisposed()) return
      const state = getSnapshot()
      const anchorChanged = next.anchor !== state.anchor
      const cwd = next.cwd
      const same = !anchorChanged && next.available === state.available
        && next.sessionId === state.sessionId && cwd === state.cwd
      if (same) return
      publish({
        anchor: next.anchor, available: next.available, sessionId: next.sessionId,
        ...cwd === undefined ? {} : { cwd }, open: state.open,
      })
    },
    setOpen(open) { publish({ ...getSnapshot(), open }) },
    release(anchor) {
      const state = getSnapshot()
      if (isDisposed() || state.anchor === null || state.anchor !== anchor) return
      // Only this chip's own registration is retracted, and the panel closes
      // with it: there is nothing left to anchor an open panel to.
      publish({ ...IDLE })
    },
    dispose,
  }
}

/** Subscribe one component to the shared panel state. */
export function usePanelState(chip: ChipPanelActions | undefined): ChipPanelState | null {
  const subscribe = useCallback((listener: () => void) => chip?.subscribe(listener) ?? (() => {}), [chip])
  const getSnapshot = useCallback(() => chip?.getSnapshot() ?? null, [chip])
  return useSyncExternalStore(subscribe, getSnapshot)
}
