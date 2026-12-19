/**
 * Upgrades a product's existing Font and size menus to the shared drop-downs.
 * Add it to a page with the menus it should look after:
 *
 *   <script type="module" src="vendor/brightdesk-type-preview/ui/font-menu.mjs"
 *           data-font-menus="select[aria-label='Font']"
 *           data-size-menus="select[aria-label='Font size']"></script>
 *
 * The menu itself stays in the page as the source of truth. Choosing a font
 * sets its value and sends the same change event as before, so the product's
 * own undo, saving and document code does not change.
 */
import { mountFontPicker } from './font-picker.mjs';
import { mountFontPreview } from './font-preview.mjs';
import { el } from './shared.mjs';
import { mountSizePicker } from './size-picker.mjs';

const { fontMenus: FONT_MENUS, sizeMenus: SIZE_MENUS } = document.querySelector('script[data-font-menus]')?.dataset ?? {};
const NATIVE_VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');

function createBridge({ call, onProgress }) {
  const listeners = new Set();
  onProgress(progress => listeners.forEach(listener => listener(progress)));
  const run = operation => async (...args) => {
    const { value, error } = await call(operation, ...args);
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return value;
  };
  const operations = ['loadFace', 'remove', 'install', 'uninstall', 'refreshCatalogue', 'openPublisherPage', 'getLicense'];
  const bridge = Object.fromEntries(operations.map(operation => [operation, run(operation)]));
  // Ribbons are redrawn often, so every menu shares one copy of the font list.
  let library;
  bridge.getLibrary = ({ refresh = false } = {}) => {
    if (!library || refresh) {
      library = run('getLibrary')({ refresh });
      library.catch(() => { library = undefined; });
    }
    return library;
  };
  bridge.download = async (id, onProgressFor) => {
    const listener = progress => { if (progress.id === id) onProgressFor?.(progress); };
    listeners.add(listener);
    try { return await run('download')(id); } finally {
      listeners.delete(listener);
      library = undefined;
    }
  };
  // The font rules already name every online font, so asking the page for one loads it.
  bridge.useOnline = async ({ family }) => {
    const failed = () => new Error(`${family} could not be loaded. Check the internet connection and try again.`);
    const load = () => document.fonts.load(`16px "${family.replace(/[\\"]/g, '\\$&')}"`).catch(() => []);
    if ((await load()).length) return;
    await run('retryOnline')();
    if (!(await load()).length) throw failed();
  };
  // Text that could not get its font while offline gets it when the connection returns.
  addEventListener('online', () => { run('retryOnline')().catch(() => {}); });
  return bridge;
}

/** Match the product's light or dark look, whichever the person has chosen in it. */
function themeBehind(node) {
  for (let at = node; at; at = at.parentElement) {
    const [red, green, blue, alpha = 1] = getComputedStyle(at).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [];
    if (alpha > 0.5) return red * 0.299 + green * 0.587 + blue * 0.114 < 110 ? 'dark' : 'light';
  }
  return 'light';
}

function openBrowser(bridge, near, value, use) {
  const body = el('div', { class: 'bd-dialog-body' });
  const dialog = el('dialog', { class: 'bd-type bd-dialog', 'aria-label': 'Fonts', 'data-theme': themeBehind(near) },
    el('form', { class: 'bd-dialog-bar', method: 'dialog' }, el('button', { class: 'bd-button', text: 'Close' })), body);
  let browser;
  dialog.addEventListener('close', () => { browser?.destroy(); dialog.remove(); });
  document.body.append(dialog);
  dialog.showModal();
  mountFontPreview(body, { bridge, value, onUse: family => { dialog.close(); use(family); } })
    .then(mounted => { if (dialog.isConnected) browser = mounted; else mounted.destroy(); })
    .catch(() => { body.textContent = 'The font list could not be opened. Close this window and try again.'; });
}

/** The empty choice: the document's own font, or a readout of the font at the cursor (`data-font-readout`). */
const isDefault = option => option.value === '';

const labelOf = (select, fallback) => select.getAttribute('aria-label') || select.labels?.[0]?.textContent.trim() || fallback;

/** Put a drop-down where the menu was, and keep the two in step. */
function connect(select, host, picker, show, minimumWidth) {
  // Products remember the selected text when their menu is pressed. The press now lands on the drop-down, so pass it on.
  for (const type of ['pointerdown', 'mousedown']) {
    host.addEventListener(type, () => { if (!host.contains(document.activeElement)) select.dispatchEvent(new Event(type)); }, true);
  }
  const sync = () => {
    show();
    picker.setDisabled(select.disabled);
    host.firstElementChild.dataset.theme = themeBehind(host);
  };
  // Products set the menu as the cursor moves. Follow it, including choices that were never in the short list.
  Object.defineProperty(select, 'value', {
    configurable: true,
    get: () => NATIVE_VALUE.get.call(select),
    set(value) {
      const name = String(value ?? '');
      if (name && ![...select.options].some(option => option.value === name)) select.add(new Option(name, name));
      NATIVE_VALUE.set.call(select, name);
      sync();
    }
  });
  select.addEventListener('change', sync);
  new MutationObserver(sync).observe(select, { attributes: true, attributeFilter: ['disabled'], childList: true, subtree: true });
  host.style.width = `${Math.max(select.offsetWidth, minimumWidth)}px`;
  select.after(host);
  select.style.setProperty('display', 'none', 'important');
  sync();
}

function pick(select, value) {
  NATIVE_VALUE.set.call(select, value);
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

async function upgradeFont(select, bridge) {
  const host = el('span', { class: 'bd-font-menu', 'data-kind': 'font' });
  const options = () => [...select.options];
  const optionFor = name => options().find(option => option.value === name) ?? options().find(option => !isDefault(option) && option.text === name);
  const shown = () => {
    const option = select.selectedOptions[0];
    return option ? (isDefault(option) ? option.text : option.value) : '';
  };
  function use(name) {
    if (!optionFor(name)) select.add(new Option(name, name));
    pick(select, optionFor(name).value);
  }
  const normal = select.dataset.fontReadout === undefined && options().find(isDefault);
  const picker = await mountFontPicker(host, {
    bridge, value: shown(), label: labelOf(select, 'Font'),
    onChange: family => use(family.family),
    onMore: () => openBrowser(bridge, host, shown(), family => use(family.family)),
    defaultFont: normal && { label: normal.text, choose: () => pick(select, normal.value) }
  });
  if (select.isConnected) connect(select, host, picker, () => picker.setValue(shown()), 150);
  else picker.destroy();
}

function upgradeSize(select) {
  const host = el('span', { class: 'bd-font-menu', 'data-kind': 'size' });
  const choices = () => [...select.options].filter(option => option.value).map(option => ({ value: option.value, text: option.text }))
    .sort((a, b) => Number.parseFloat(a.text) - Number.parseFloat(b.text) || 0);
  const picker = mountSizePicker(host, { choices: choices(), value: NATIVE_VALUE.get.call(select), label: labelOf(select, 'Font size'), onChange: value => pick(select, value) });
  connect(select, host, picker, () => picker.setValue(NATIVE_VALUE.get.call(select), choices(), select.selectedOptions[0]?.text), 62);
}

if (FONT_MENUS && window.brightdeskFonts) {
  const bridge = createBridge(window.brightdeskFonts);
  const each = (selector, upgrade) => {
    for (const select of selector ? document.querySelectorAll(selector) : []) {
      if (!(select instanceof HTMLSelectElement) || select.dataset.brightdeskFonts) continue;
      select.dataset.brightdeskFonts = 'on';
      // If the font list cannot be read, the ordinary menu is still there.
      Promise.resolve().then(() => upgrade(select, bridge)).catch(error => console.warn('Brightdesk fonts:', error.message));
    }
  };
  const find = () => { each(FONT_MENUS, upgradeFont); each(SIZE_MENUS, upgradeSize); };
  let waiting = false;
  new MutationObserver(() => {
    if (waiting) return;
    waiting = true;
    queueMicrotask(() => { waiting = false; find(); });
  }).observe(document.documentElement, { childList: true, subtree: true });
  find();
}
