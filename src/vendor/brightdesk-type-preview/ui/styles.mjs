/**
 * Styles for the font browser and font picker. They are applied as a
 * constructed style sheet, so applications need no extra file and can keep a
 * strict content security policy. Override the --bd-* variables to theme them.
 */
const STYLES = `
.bd-type {
  --bd-surface: #ffffff; --bd-panel: #f4f6f4; --bd-line: #cfd6d1; --bd-text: #18211d; --bd-muted: #53605a;
  --bd-accent: #0f6652; --bd-accent-soft: #dcefe8; --bd-on-accent: #ffffff; --bd-danger: #a3271c;
  color: var(--bd-text); background: var(--bd-surface); font: 14px/1.45 system-ui, sans-serif; color-scheme: light dark;
}
@media (prefers-color-scheme: dark) {
  .bd-type:not([data-theme="light"]) {
    --bd-surface: #161b19; --bd-panel: #1f2623; --bd-line: #3c4843; --bd-text: #eaf0ed; --bd-muted: #a9b6b0;
    --bd-accent: #6fd3b4; --bd-accent-soft: #21473b; --bd-on-accent: #0a1f18; --bd-danger: #ff9d90;
  }
}
.bd-type[data-theme="dark"] {
  --bd-surface: #161b19; --bd-panel: #1f2623; --bd-line: #3c4843; --bd-text: #eaf0ed; --bd-muted: #a9b6b0;
  --bd-accent: #6fd3b4; --bd-accent-soft: #21473b; --bd-on-accent: #0a1f18; --bd-danger: #ff9d90; color-scheme: dark;
}
.bd-type[data-theme="light"] { color-scheme: light; }
.bd-type *, .bd-type *::before { box-sizing: border-box; }
.bd-type [hidden] { display: none !important; }
.bd-type :focus-visible { outline: 2px solid var(--bd-accent); outline-offset: 2px; }
.bd-visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.bd-browser { display: grid; grid-template-columns: 320px minmax(0, 1fr); height: 100%; min-height: 0; }
.bd-picker { position: relative; width: 220px; background: none; }
.bd-font-menu[data-kind="size"] { margin-inline-start: 4px; }
.bd-font-menu { display: inline-block; flex: none; vertical-align: middle; } /* A crowded toolbar must not squash it. */
.bd-font-menu .bd-picker { width: 100%; }
.bd-font-menu .bd-input { min-height: 28px; padding: 3px 8px; }
/* Products style their own dialogs, so the size and spacing here must win. */
.bd-type.bd-dialog { width: min(1180px, 94vw) !important; height: min(780px, 90vh) !important; max-width: none !important; max-height: none !important; margin: auto !important; padding: 0 !important; color: var(--bd-text); background: var(--bd-surface); border: 1px solid var(--bd-line); border-radius: 6px; overflow: hidden; }
.bd-type.bd-dialog[open] { display: flex; flex-direction: column; }
.bd-type.bd-dialog::backdrop { background: rgb(0 0 0 / 45%); }

/* The unused ID gives these rules enough weight to keep their look inside any product. */
:is(.bd-type, #brightdesk-type) {
  .bd-side { display: flex; flex-direction: column; gap: 10px; padding: 16px; min-height: 0; background: var(--bd-panel); border-inline-end: 1px solid var(--bd-line); }
  .bd-heading { margin: 0; font-size: 20px; }
  .bd-filters { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .bd-filters .bd-wide { grid-column: 1 / -1; }
  .bd-count { margin: 0; color: var(--bd-muted); }
  .bd-connection { margin: 0; color: var(--bd-muted); }
  .bd-connection::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-inline-end: 8px; border: 2px solid var(--bd-muted); border-radius: 50%; }
  .bd-connection[data-online="true"]::before { background: var(--bd-accent); border-color: var(--bd-accent); }
  .bd-input { width: 100%; min-width: 0; max-width: none; margin: 0; min-height: 34px; padding: 6px 10px; color: var(--bd-text); background: var(--bd-surface); border: 1px solid var(--bd-line); border-radius: 4px; font: inherit; }
  .bd-list { position: relative; flex: 1; min-height: 120px; overflow-y: auto; background: var(--bd-surface); border: 1px solid var(--bd-line); border-radius: 4px; }
  .bd-list-space { position: relative; overflow: hidden; }
  .bd-list-row { position: absolute; inset: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 10px; cursor: default; }
  .bd-list-row:hover { background: var(--bd-panel); }
  .bd-list-row[aria-selected="true"] { background: var(--bd-accent-soft); box-shadow: inset 3px 0 var(--bd-accent); }
  .bd-list-name { overflow: hidden; font-size: 17px; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
  .bd-badge { flex: none; color: var(--bd-muted); font-size: 12px; }
  .bd-cloud-box { display: grid; place-items: center; align-self: center; width: 34px; height: 30px; margin-inline-end: -6px; border-radius: 4px; cursor: pointer; }
  .bd-cloud-box:hover { color: var(--bd-accent); background: var(--bd-accent-soft); }
  .bd-cloud-box[data-busy] { opacity: .45; cursor: progress; }
  .bd-cloud { display: block; width: 22px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
  .bd-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 0; padding: 20px 24px; overflow: auto; }
  .bd-header { display: flex; flex-wrap: wrap; align-items: start; justify-content: space-between; gap: 12px; }
  .bd-title { margin: 0; font-size: 24px; line-height: 1.2; overflow-wrap: anywhere; }
  .bd-summary { margin: 4px 0 0; color: var(--bd-muted); }
  .bd-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .bd-button { min-height: 34px; padding: 6px 14px; color: var(--bd-text); background: var(--bd-surface); border: 1px solid var(--bd-line); border-radius: 4px; font: inherit; cursor: pointer; }
  .bd-button:hover:not(:disabled) { background: var(--bd-panel); }
  .bd-button:disabled { opacity: .55; cursor: default; }
  .bd-button.bd-primary { color: var(--bd-on-accent); background: var(--bd-accent); border-color: var(--bd-accent); }
  .bd-button.bd-quiet { background: transparent; }
  .bd-notice { margin: 0; min-height: 1.45em; }
  .bd-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--bd-line); }
  .bd-tab { padding: 8px 14px; color: var(--bd-muted); background: none; border: 0; border-bottom: 3px solid transparent; font: inherit; cursor: pointer; }
  .bd-tab[aria-selected="true"] { color: var(--bd-text); border-bottom-color: var(--bd-accent); font-weight: 600; }
  .bd-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 24px; }
  .bd-axes { display: contents; }
  .bd-field { display: flex; align-items: center; gap: 8px; }
  .bd-field > span { color: var(--bd-muted); white-space: nowrap; }
  .bd-field output { min-width: 48px; font-variant-numeric: tabular-nums; }
  .bd-field input[type="range"] { width: 150px; accent-color: var(--bd-accent); }
  .bd-field select { width: auto; min-width: 150px; }
  .bd-wide { flex: 1 1 100%; }
  .bd-text { resize: vertical; }
  .bd-stage { flex: 1 0 220px; padding: 20px; border: 1px solid var(--bd-line); border-radius: 4px; overflow: auto; }
  .bd-specimen { margin: 0; line-height: 1.3; overflow-wrap: anywhere; white-space: pre-wrap; }
  .bd-empty { max-width: 56ch; margin: 24px auto; color: var(--bd-muted); text-align: center; }
  .bd-error { margin: 0; color: var(--bd-danger); }
  .bd-style-row, .bd-compare-row { padding: 12px 0; border-bottom: 1px solid var(--bd-line); }
  .bd-style-row:last-child, .bd-compare-row:last-child { border-bottom: 0; }
  .bd-style-row h3, .bd-compare-row h3 { margin: 0 0 4px; color: var(--bd-muted); font-size: 13px; font-weight: 500; }
  .bd-page { max-width: 640px; margin: 0 auto; padding: 48px; color: #1b1b1b; background: #ffffff; border: 1px solid #d5d5d5; }
  .bd-page-sub { color: #555555; }
  .bd-page-heading { margin-top: 24px; }
  .bd-page-body { margin: 6px 0 20px; line-height: 1.6; }
  .bd-page table { width: 100%; border-collapse: collapse; }
  .bd-page th, .bd-page td { padding: 6px 8px; border-bottom: 1px solid #cccccc; text-align: start; }
  .bd-details summary { cursor: pointer; color: var(--bd-muted); }
  .bd-details dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 16px; margin: 10px 0 0; }
  .bd-details dt { color: var(--bd-muted); }
  .bd-details dd { margin: 0; overflow-wrap: anywhere; }
  .bd-size-list { max-height: 296px; overflow-y: auto; }
  .bd-size-row { padding: 4px 12px; line-height: 1.5; cursor: default; }
  .bd-size-row:hover { background: var(--bd-panel); }
  .bd-size-row[aria-selected="true"] { background: var(--bd-accent-soft); box-shadow: inset 3px 0 var(--bd-accent); }
  .bd-picker-popup { position: fixed; inset: auto; margin: 0; padding: 0; overflow: hidden; width: 320px; max-width: 90vw; color: var(--bd-text); background: var(--bd-surface); border: 1px solid var(--bd-line); border-radius: 4px; box-shadow: 0 6px 20px rgb(0 0 0 / 18%); }
  .bd-size-popup { width: 84px; }
  .bd-size-popup:has(.bd-picker-message:not(:empty)) { width: 180px; }
  .bd-picker-popup:popover-open { display: flex; flex-direction: column; }
  .bd-picker-popup .bd-list { flex: none; height: 324px; border: 0; }
  .bd-picker-footer { display: flex; justify-content: space-between; gap: 8px; padding: 6px; border-top: 1px solid var(--bd-line); }
  .bd-picker-arrow { position: absolute; inset-block: 1px; inset-inline-end: 1px; width: 24px; min-height: 0; padding: 0; background: transparent; border: 0; border-radius: 3px; cursor: pointer; }
  .bd-picker-arrow::before { content: ""; display: block; width: 7px; height: 7px; margin: -3px auto 0; border: solid var(--bd-text); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
  .bd-picker-arrow:hover:not(:disabled) { background: var(--bd-panel); }
  .bd-picker-arrow:disabled { opacity: .45; cursor: default; }
  &.bd-picker .bd-input { padding-inline-end: 28px; text-overflow: ellipsis; }
  .bd-picker-message { margin: 0; padding: 8px 10px; }
  .bd-picker-message:empty { display: none; }
  .bd-dialog-bar { display: flex; justify-content: flex-end; margin: 0 !important; padding: 8px !important; border-bottom: 1px solid var(--bd-line); }
  .bd-dialog-body { flex: 1; min-height: 0; }
  .bd-dialog-body .bd-type { color-scheme: inherit; }
  @media (max-width: 760px) {
    &.bd-browser { grid-template-columns: minmax(0, 1fr); grid-template-rows: 45% minmax(0, 1fr); }
    .bd-side { border-inline-end: 0; border-block-end: 1px solid var(--bd-line); padding: 12px; gap: 8px; }
    .bd-main { padding: 14px; }
    .bd-page { padding: 20px; }
  }
  @media (forced-colors: active) {
    .bd-list-row[aria-selected="true"] { forced-color-adjust: none; color: HighlightText; background: Highlight; }
    .bd-list-row[aria-selected="true"] .bd-badge { color: HighlightText; }
  }
}`;

let sheet;

export function applyStyles() {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
  }
  if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets.push(sheet);
}
