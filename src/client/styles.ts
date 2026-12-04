/** Style element id, so a hot reload replaces its own sheet instead of stacking copies. */
const STYLE_ID = 'dsh-session-bridge-styles'

/**
 * The chip's stylesheet.
 *
 * Every color comes from a DSH theme token, so the control inherits the active
 * light/dark theme instead of hardcoding a palette. Class names are prefixed
 * `dsh-sbc-` to keep them out of the app's own namespace.
 */
const STYLES = `
.dsh-sb-menuSeparator { height: .5px; margin: 3px 2px; background: var(--dsw-alias-border-l2); }
.dsh-sb-deleteHint {
  box-sizing: border-box; max-inline-size: min(280px, calc(100% - 16px)); margin: 4px 8px; padding: 8px 12px;
  border-radius: 6px; background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.5;
  white-space: normal; overflow-wrap: anywhere;
}
.dsh-sb-deleteSessionId { display: block; padding: 10px 12px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: 13px/1.6 ui-monospace, SFMono-Regular, monospace; overflow-wrap: anywhere; }
.dsh-sb-drop-target { outline: 2px solid var(--dsw-alias-brand-primary, #4f7cff); outline-offset: -2px; border-radius: 6px; }
/*
 * One line, never shortened, always reachable.
 *
 * The header band is display flex with flex none on the actions band, the
 * surrounding title cluster is min-width 0, and the active session root clips
 * overflow. A percentage cap would resolve against the band's own content
 * width, not the row's remaining space, so the chip measures the width left for
 * it inside the clipping ancestor and writes that as an inline cap. The rules
 * here are the part of the layout that can be expressed statically:
 *
 * - the id lives in its own scroll region (.dsh-sbc-chipId), so the complete
 *   string stays on one line at every width and is read by scrolling that
 *   region sideways. Only the glyphs move; nothing is wrapped, ellipsised, or
 *   dropped, and no session- prefix is ever removed.
 * - the copy icon and the caret are flex none siblings outside that region, so
 *   a narrow window cannot scroll or shrink the buttons out of reach.
 * - white-space: nowrap stops at the id line. The expanded panel is a separate
 *   subtree with its own wrapping rules, so a long working directory or bridge
 *   reference is readable rather than cut off.
 */
.dsh-sbc-root {
  position: relative; display: inline-flex; align-items: stretch; gap: 0;
  inline-size: max-content; min-inline-size: 0; flex-shrink: 0;
}
.dsh-sbc-chip, .dsh-sbc-caret {
  display: inline-flex; align-items: center; gap: 5px;
  min-height: 22px; padding: 3px 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: transparent; color: var(--dsw-alias-label-secondary);
  font-size: 11px; line-height: 1.35; cursor: pointer;
  transition: color .12s ease, border-color .12s ease, background-color .12s ease;
}
.dsh-sbc-chip { border-radius: 6px 0 0 6px; border-right-width: 0; min-inline-size: 0; }
.dsh-sbc-caret { border-radius: 0 6px 6px 0; padding: 0 4px; flex: none; }
.dsh-sbc-chip:hover, .dsh-sbc-caret:hover {
  color: var(--dsw-alias-label-primary);
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-sbc-chip:focus-visible, .dsh-sbc-caret:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px;
}
/*
 * The id's own scroll region. It may shrink to nothing so the buttons beside it
 * stay put, and it scrolls sideways rather than wrapping, ellipsising, or
 * cutting the string out of the document. Vertical overflow is hidden on
 * purpose: horizontal scrolling must not create a vertical scrollbar that
 * would change the control's height in the header. The tab stop is set in the
 * component, so the glyphs past the right edge stay reachable by keyboard.
 */
.dsh-sbc-chipId {
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, monospace;
  letter-spacing: -.02em; overflow-wrap: normal; white-space: nowrap;
  text-align: left; flex: 1 1 auto; min-inline-size: 0; inline-size: auto;
  overflow-x: auto; overflow-y: hidden; scrollbar-width: none;
  overscroll-behavior-x: contain;
}
.dsh-sbc-chipId:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dsh-sbc-chipId::-webkit-scrollbar { inline-size: 0; block-size: 0; }
.dsh-sbc-chipIcon { display: inline-flex; opacity: .55; flex: none; }
.dsh-sbc-chip:hover .dsh-sbc-chipIcon { opacity: 1; }
.dsh-sbc-chip[data-copy-state="copied"] { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
.dsh-sbc-chip[data-copy-state="failed"] { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.dsh-sbc-caretGlyph { transition: transform .14s ease; }
.dsh-sbc-caretOpen { transform: rotate(180deg); }
/*
 * The panel renders in shell.overlay, above the frame, so it is positioned in
 * viewport coordinates from the control's rect — see anchoredStyle in
 * SessionIdChip. Only the placement is inline; everything structural is here.
 * The white-space rule below re-establishes ordinary wrapping for the panel's
 * own content, which inherits nothing from the header's id line.
 */
.dsh-sbc-panel {
  box-sizing: border-box; z-index: 60;
  padding: 14px 16px;
  border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--dsw-elevation-soft, 0 8px 24px rgb(0 0 0 / 10%));
  display: flex; flex-direction: column; gap: 10px;
  overflow-y: auto; overflow-x: hidden;
  white-space: normal; text-align: start;
}
.dsh-sbc-panelTitle {
  font-size: 15px; line-height: 22px; font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dsh-sbc-row { display: flex; flex-direction: column; gap: 4px; min-inline-size: 0; }
.dsh-sbc-rowHead { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dsh-sbc-rowLabel { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-sbc-rowCopy {
  display: inline-flex; align-items: center; justify-content: center;
  width: 20px; height: 20px; padding: 0; cursor: pointer; flex: none;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 5px;
  background: transparent; color: var(--dsw-alias-label-secondary);
}
.dsh-sbc-rowCopy:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.dsh-sbc-rowCopy[data-copy-state="copied"] { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
.dsh-sbc-rowCopy[data-copy-state="failed"] { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
/*
 * Panel values wrap. A working directory or a /bridge reference is long and has
 * no natural break opportunity, so the anywhere rule is what keeps it inside the
 * panel instead of widening it or getting cut off.
 */
.dsh-sbc-rowValue {
  display: block; padding: 5px 7px; border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2);
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, monospace;
  font-size: 11px; color: var(--dsw-alias-label-primary);
  white-space: normal; overflow-wrap: anywhere; word-break: break-word;
}
.dsh-sbc-rowHint { margin: 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
.dsh-sbp-status {
  position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%);
  padding: 6px 12px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-secondary);
  font-size: 12px; z-index: 60;
}
.dsh-sbp-hint {
  max-width: 420px; margin: 8px auto 0; padding: 0 12px;
  font-size: 12px; line-height: 1.5; text-align: center;
  color: var(--dsw-alias-label-secondary);
}
`

/** Install the chip's stylesheet, replacing any sheet a previous generation left. */
export function installStyles(): () => void {
  const existing = document.getElementById(STYLE_ID)
  if (existing !== null) existing.remove()
  const style = document.createElement('style')
  style.id = STYLE_ID
  // Effects run after factory materialization; declare ownership before a
  // later plugin can claim this sheet and delete it during its own unload.
  style.dataset.plugin = '@missher/dsh-session-bridge'
  style.dataset.pluginCss = STYLE_ID
  style.textContent = STYLES
  document.head.appendChild(style)
  return () => { style.remove() }
}
