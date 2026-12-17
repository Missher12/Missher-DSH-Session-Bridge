/** Style element id, so a hot reload replaces its own sheet instead of stacking copies. */
const STYLE_ID = 'dsh-session-bridge-styles'

/** All tokens and overrides are local to Bridge surfaces, including portals. */
const STYLES = `
:where(button[role=menuitem]:has(.dsh-sb-actionIcon), .dsh-sbp-dialog, .dsh-sbp-notice, .dsh-sb-menuSeparator, .dsh-sb-deleteHint,
       .dsh-sb-deleteSessionId, .dsh-sbc-root, .dsh-sbc-panel, .dsh-sb-drop-target) {
  --sz-16: 16px; --sz-24: 24px; --sz-32: 32px; --sz-40: 40px;
  --sp-0: 0px; --sp-4: 4px; --sp-8: 8px; --sp-12: 12px;
  --sp-16: 16px; --sp-24: 24px; --sp-32: 32px;
  --r-dialog: 24px; --r-nav: max(0px, calc(var(--r-dialog) - var(--sp-12)));
  --r-group: 16px; --r-group-row: max(0px, calc(var(--r-group) - var(--sp-4)));
  --r-ctl: 8px; --lh-label: 24px;
  --ico-first-label: calc((var(--lh-label) - var(--sz-16)) / 2);
}
.dsh-sbp-dialog[role=dialog], .dsh-sbp-notice[role=dialog] {
  --dsw-elevation-prominent: none;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--r-dialog);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
}
.dsh-sbp-notice[role=dialog] button { height: var(--sz-32); border-radius: var(--r-ctl); }
.dsh-sbp-notice [role=alert] { overflow-wrap: anywhere; }
.dsh-sbp-dialog[role=dialog] {
  padding: var(--sp-24); width: min(440px, 100%); min-width: 0;
}
.dsh-sbp-page {
  display: flex; flex-direction: column; gap: var(--sp-12);
  text-align: start; min-inline-size: 0; font: inherit;
}
.dsh-sbp-page h2 { margin: 0; color: inherit; font-size: 20px; font-weight: 600; line-height: 32px; }
.dsh-sbp-page button, .dsh-sbp-search, .dsh-sbc-chip, .dsh-sbc-caret, .dsh-sbc-rowCopy {
  display: inline-flex; align-items: center; justify-content: center;
  box-sizing: border-box; min-width: 0; height: var(--sz-32); gap: var(--sp-8);
  margin: 0; padding: 0 var(--sp-12); border: 0; border-radius: var(--r-ctl);
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 13px; line-height: 20px; text-align: center; cursor: pointer;
}
.dsh-sbp-page button:hover:enabled, .dsh-sbc-chip:hover, .dsh-sbc-caret:hover, .dsh-sbc-rowCopy:hover {
  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary);
}
.dsh-sbp-page button:active:enabled { background: var(--dsw-alias-interactive-bg-active); }
.dsh-sbp-page button:disabled { color: var(--dsw-alias-label-tertiary); cursor: default; }
.dsh-sbp-page :is(button, input):focus-visible, .dsh-sbc-root :focus-visible, .dsh-sbc-rowCopy:focus-visible {
  outline: 2px solid var(--dsw-alias-link); outline-offset: 0;
}
.dsh-sbp-page .dsh-sbp-back { align-self: flex-start; padding: 0; gap: var(--sp-4); }
.dsh-sbp-search { cursor: text; width: 100%; background: var(--dsw-alias-bg-module-platform); color: inherit; }
.dsh-sbp-search::placeholder { color: var(--dsw-alias-label-tertiary); }
.dsh-sbp-group {
  display: flex; flex-direction: column; padding: var(--sp-4);
  background: var(--dsw-alias-bg-module-platform);
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--r-group);
}
.dsh-sbp-page .dsh-sbp-row {
  position: relative; align-items: flex-start; justify-content: flex-start; text-align: start;
  border-radius: var(--r-group-row); height: var(--sz-40); padding: var(--sp-8) var(--sp-12);
  color: var(--dsw-alias-label-primary); font-size: 14px; line-height: var(--lh-label); font-weight: 500;
}
.dsh-sbp-row + .dsh-sbp-row::before {
  content: ""; position: absolute; top: 0; inset-inline: var(--sp-12);
  height: 1px; background: var(--dsw-alias-border-l2);
}
.dsh-sbp-row[aria-current=true] { background: var(--dsw-alias-bg-layer-1); }
.dsh-sbp-row[aria-current=true]::before, .dsh-sbp-row[aria-current=true] + .dsh-sbp-row::before { display: none; }
.dsh-sbp-icon {
  display: inline-flex; flex: none; width: var(--sz-16); height: var(--sz-16);
  margin-block-start: var(--ico-first-label); color: var(--dsw-alias-label-secondary);
}
.dsh-sbp-row:disabled .dsh-sbp-icon, .dsh-sbp-row[aria-current=true] .dsh-sbp-icon { color: inherit; }
.dsh-sbp-label { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsh-sbp-pages {
  display: flex; justify-content: space-between; align-items: center; gap: var(--sp-8);
  color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; font-variant-numeric: tabular-nums;
}
.dsh-sbp-pages button { border: 1px solid var(--dsw-alias-border-l1); }
.dsh-sbp-status, .dsh-sbp-hint, .dsh-sb-deleteHint, .dsh-sbc-rowHint {
  margin: 0; font-size: 12px; line-height: 16px; white-space: normal; overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary);
}
.dsh-sbp-group .dsh-sbp-status { padding: var(--sp-12); text-align: center; }
@media (max-height: 620px) {
  .dsh-sbp-dialog[role=dialog] { padding: var(--sp-12); }
  .dsh-sbp-page { gap: var(--sp-8); }
  .dsh-sbp-page .dsh-sbp-row { height: var(--sz-32); padding-block: var(--sp-4); }
}

/* Only our own actions inside the Host's shared menu. */
button[role=menuitem]:has(.dsh-sb-actionIcon) {
  min-height: var(--sz-32); padding: var(--sp-4) var(--sp-8); gap: var(--sp-8);
  border-radius: var(--r-ctl); line-height: var(--lh-label);
}
button[role=menuitem] > span:has(.dsh-sb-actionIcon),
button[role=menuitem] svg.dsh-sb-actionIcon {
  width: var(--sz-16); height: var(--sz-16); min-width: var(--sz-16); min-height: var(--sz-16);
}
.dsh-sb-menuSeparator { height: 1px; margin: var(--sp-4) var(--sp-8); background: var(--dsw-alias-border-l2); }
.dsh-sb-deleteHint {
  box-sizing: border-box; max-inline-size: min(280px, 100%); padding: var(--sp-8) var(--sp-12);
}
.dsh-sb-deleteSessionId, .dsh-sbc-rowValue {
  display: block; min-inline-size: 0; color: var(--dsw-alias-label-primary);
  font: 13px/20px ui-monospace, SFMono-Regular, monospace; white-space: normal; overflow-wrap: anywhere;
}
.dsh-sb-deleteSessionId { padding: var(--sp-8) var(--sp-12); border-radius: var(--r-ctl); background: var(--dsw-alias-bg-module-platform); }
.dsh-sb-drop-target { outline: 2px solid var(--dsw-alias-label-primary); outline-offset: -2px; border-radius: var(--r-ctl); }

/* Exported compatibility chip. Key navigation pans only the full ID string. */
.dsh-sbc-root { position: relative; display: inline-flex; align-items: stretch; inline-size: max-content; min-inline-size: 0; flex-shrink: 0; }
.dsh-sbc-chip, .dsh-sbc-caret, .dsh-sbc-rowCopy { border: 1px solid var(--dsw-alias-border-l1); }
.dsh-sbc-chip { border-radius: var(--r-ctl) 0 0 var(--r-ctl); border-right: 0; padding-inline: var(--sp-8); }
.dsh-sbc-caret { border-radius: 0 var(--r-ctl) var(--r-ctl) 0; flex: none; width: var(--sz-32); padding: 0; }
.dsh-sbc-chipId {
  font-family: ui-monospace, SFMono-Regular, monospace; white-space: nowrap; text-align: start;
  flex: 1 1 auto; min-inline-size: 0; overflow: hidden;
}
.dsh-sbc-chipIcon { display: inline-flex; flex: none; }
:is(.dsh-sbc-chip, .dsh-sbc-rowCopy)[data-copy-state=copied] { color: var(--dsw-alias-label-primary); }
:is(.dsh-sbc-chip, .dsh-sbc-rowCopy)[data-copy-state=failed] { color: var(--dsw-alias-state-error-primary); }
.dsh-sbc-caretOpen { transform: rotate(180deg); }
@media (prefers-reduced-motion: no-preference) { .dsh-sbc-caretGlyph { transition: transform .14s ease; } }
.dsh-sbc-panel {
  box-sizing: border-box; z-index: 60; padding: var(--sp-16);
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--r-dialog);
  background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary);
  display: flex; flex-direction: column; gap: var(--sp-12); white-space: normal; text-align: start;
}
.dsh-sbc-panelTitle { font-size: 14px; line-height: var(--lh-label); font-weight: 600; }
.dsh-sbc-row { display: flex; flex-direction: column; gap: var(--sp-4); min-inline-size: 0; }
.dsh-sbc-rowHead { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-8); }
.dsh-sbc-rowLabel { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.dsh-sbc-rowCopy { width: var(--sz-24); height: var(--sz-24); padding: 0; flex: none; }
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
