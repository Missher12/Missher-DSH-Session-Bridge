import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

/** Gap kept between the panel and every viewport edge. */
const PANEL_MARGIN = 12

/** Vertical gap between the control and its panel. */
const PANEL_GAP = 8

/** Design width of the panel; narrowed on a narrow viewport, never widened. */
const PANEL_WIDTH = 384

/** Panel height budget for the anchored compatibility view. */
const PANEL_MAX_HEIGHT = 420

/**
 * The right edge of an element's content box, in viewport coordinates.
 *
 * `getBoundingClientRect` always returns the border box, whatever `boxSizing`
 * says, so the content edge is the rect minus this element's own trailing
 * border and padding.
 *
 * @param element - the element to measure.
 * @returns the content-box right edge in CSS pixels.
 */
function contentRight(element: HTMLElement): number {
  const style = getComputedStyle(element)
  const rect = element.getBoundingClientRect()
  return rect.right
    - (Number.parseFloat(style.borderInlineEndWidth) || 0)
    - (Number.parseFloat(style.paddingInlineEnd) || 0)
}

/**
 * The boxes whose size decides how much room this control has.
 *
 * Both kinds move when the window or the sidebar changes, and neither is
 * guaranteed to fire a window resize: a sidebar toggle only re-lays-out these
 * ancestors. Observing them is what keeps a cap — and a panel's position —
 * honest after such a toggle.
 *
 * @param element - the control to walk up from, or `null`.
 * @returns each budget ancestor, in parent order.
 */
function budgetAncestors(element: HTMLElement | null): readonly HTMLElement[] {
  const found: HTMLElement[] = []
  let ancestor = element?.parentElement ?? null
  let sawFlexGrow = false
  while (ancestor !== null) {
    const style = getComputedStyle(ancestor)
    if (!sawFlexGrow && Number.parseFloat(style.flexGrow) > 0) {
      found.push(ancestor)
      sawFlexGrow = true
    }
    if (style.overflowX === 'hidden' || style.overflowX === 'clip') found.push(ancestor)
    ancestor = ancestor.parentElement
  }
  return found
}

/**
 * The rightmost x this control may occupy.
 *
 * Two different boxes bound it, and the tighter one wins:
 *
 * - the nearest ancestor that hides horizontal overflow, which is where the
 *   control would be clipped;
 * - the nearest ancestor that shares out free space (`flex-grow > 0`, which is
 *   the title cluster in the shipped header). That box is the budget left after
 *   the trailing header utilities have taken their share, so it is the one that
 *   actually predicts where the row runs out — measuring only the clipping
 *   ancestor happily hands the control the space the buttons beside it occupy.
 *
 * The boxes are found by walking `parentElement`, so a `display: contents` slot
 * wrapper — no box, and never in an `offsetParent` chain — cannot hide either
 * one. No Host class name and no assumed sidebar width is involved.
 *
 * @param element - the control to measure for.
 * @returns the effective content-box right edge in CSS pixels.
 */
function usableRight(element: HTMLElement): number {
  const found = budgetAncestors(element).map(contentRight)
  return found.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...found)
}

/**
 * The width the header leaves for this control.
 *
 * Clears the cap, reads where the control actually starts, and reports the room
 * up to {@link usableRight}. Clear-then-measure is what makes a wider window
 * restore the natural width: nothing is derived from the previous cap, so a cap
 * can never become permanent. At a wide viewport the result exceeds the natural
 * width, and a `max-inline-size` larger than the content simply does not bind.
 *
 * @param element - the control's root element.
 * @returns the room in CSS pixels, or `null` when no ancestor bounds it.
 */
function measureRoom(element: HTMLElement): number | null {
  element.style.maxInlineSize = 'none'
  const right = usableRight(element)
  if (!Number.isFinite(right)) return null
  return Math.max(0, right - element.getBoundingClientRect().left - 1)
}

/**
 * Keep the chip inside the room the header actually leaves for it.
 *
 * A single measure writes the cap; a wider window produces a larger cap, which
 * simply does not bind, so the control returns to its natural width without any
 * relearning. The bound is re-derived whenever the control's own size changes
 * or the window does.
 *
 * @returns the ref to attach, and the latest measured room or `null`.
 */
export function useCappedWidth(): {
  readonly ref: RefObject<HTMLDivElement>
  readonly available: number | null
} {
  const ref = useRef<HTMLDivElement>(null)
  const [available, setAvailable] = useState<number | null>(null)
  const last = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    let frame: number | undefined
    const measure = (): void => {
      const element = ref.current
      if (cancelled || element === null) return
      const next = measureRoom(element)
      if (next === null) return
      element.style.maxInlineSize = `${next}px`
      if (next === last.current) return
      last.current = next
      setAvailable(next)
    }
    const schedule = (): void => {
      if (cancelled || frame !== undefined) return
      frame = requestAnimationFrame(() => { frame = undefined; measure() })
    }

    measure()
    // A second pass after layout: the first cap can change how much room the row
    // gives the band, and the row is still settling on first paint.
    schedule()

    // Observe the control itself, plus every budget ancestor: a sidebar toggle
    // resizes those boxes without firing a window resize, so listening to the
    // window alone would leave a stale cap. `window.resize` stays for the
    // browser's own size changes.
    const observer = new ResizeObserver(schedule)
    if (ref.current !== null) observer.observe(ref.current)
    for (const ancestor of budgetAncestors(ref.current)) observer.observe(ancestor)
    window.addEventListener('resize', schedule)
    return () => {
      cancelled = true
      if (frame !== undefined) cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [])

  return { ref, available }
}

/**
 * The fixed-position geometry for a panel anchored to one control.
 *
 * @param anchor - the chip element the panel belongs to.
 * @param panel - the mounted panel, so its own height can be bounded.
 * @returns the inline style to apply.
 */
function anchoredStyle(anchor: HTMLElement, panel: HTMLElement | null): {
  readonly position: 'fixed'
  readonly top: number
  readonly left: number
  readonly width: number
  readonly maxHeight: number
  readonly pointerEvents: 'auto'
} {
  const rect = anchor.getBoundingClientRect()
  const width = Math.max(0, Math.min(PANEL_WIDTH, window.innerWidth - PANEL_MARGIN * 2))
  const left = Math.max(PANEL_MARGIN, Math.min(rect.right - width, window.innerWidth - PANEL_MARGIN - width))
  const below = window.innerHeight - rect.bottom - PANEL_GAP - PANEL_MARGIN
  // No forced minimum: a viewport too short for the panel simply gets a short
  // panel, and the panel's own rows scroll. A floor here would push the panel
  // past the bottom edge on exactly the windows that have least room.
  const maxHeight = Math.min(PANEL_MAX_HEIGHT, Math.max(0, below))
  const top = below >= 0 ? rect.bottom + PANEL_GAP : Math.max(PANEL_MARGIN, rect.top - PANEL_GAP - maxHeight)
  return { position: 'fixed', top, left, width, maxHeight, pointerEvents: 'auto' }
}

/**
 * Track an anchor's viewport rect and hand back the panel's fixed geometry.
 *
 * The panel is portaled, so nothing about it follows the control by itself.
 * This observes the events that can move the control — window resize, any
 * scroll in the page (capture, so nested scrollers count), and the anchor's own
 * size changes — and re-derives the placement from a fresh rect each time. It
 * deliberately does not depend on the chip's measured width: a control can move
 * without its width changing, and a panel that only re-anchored on width would
 * be left behind.
 *
 * @param anchor - the control to anchor to, or `null` while unknown.
 * @param panel - the mounted panel, or `null` before its first render.
 * @param active - whether the panel is open at all.
 * @returns the style to apply, or `null` when there is nothing to anchor to.
 */
export function useAnchoredStyle(anchor: HTMLElement | null, panel: HTMLElement | null, active: boolean): ReturnType<typeof anchoredStyle> | null {
  const [style, setStyle] = useState<ReturnType<typeof anchoredStyle> | null>(null)

  useEffect(() => {
    if (!active || anchor === null) {
      setStyle(null)
      return
    }
    const update = (): void => {
      if (!anchor.isConnected) return
      const next = anchoredStyle(anchor, panel)
      setStyle(current => current !== null && current.top === next.top && current.left === next.left
        && current.width === next.width && current.maxHeight === next.maxHeight ? current : next)
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    const observer = new ResizeObserver(update)
    observer.observe(anchor)
    if (panel !== null) observer.observe(panel)
    // A sidebar toggle moves the anchor by resizing a budget ancestor without
    // scrolling or resizing the window, so those boxes are watched directly.
    for (const ancestor of budgetAncestors(anchor)) observer.observe(ancestor)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
      observer.disconnect()
    }
  }, [anchor, panel, active])

  return style
}
