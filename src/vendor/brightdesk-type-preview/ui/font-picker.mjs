import { readFontLibrary, searchFamilies } from '../src/library.mjs';
import { createDropDown } from './popup.mjs';
import { createFontList, createFontLoader, el, friendlyError } from './shared.mjs';
import { applyStyles } from './styles.mjs';

let nextPickerId = 0;

/**
 * The compact font box for application toolbars. `onChange` only fires for
 * usable fonts. Clicking a font's cloud downloads it, so it works offline.
 * Choosing its name uses it online when the bridge has `useOnline(family)`,
 * which resolves once the font can be drawn. Otherwise it is downloaded first.
 *
 * `onMore` adds a button for the full font browser. `defaultFont` is
 * { label, choose } and adds a button that goes back to the document's font.
 */
export async function mountFontPicker(root, { bridge, value = '', label = 'Font', onChange = () => {}, onMore, defaultFont }) {
  applyStyles();
  let library = readFontLibrary(await bridge.getLibrary());
  const loader = createFontLoader(bridge, { maxFaces: 40 });
  const id = `bd-picker-${nextPickerId += 1}`;
  let shown = value;
  const current = () => library.families.find(family => family.family === shown);

  const list = createFontList({ label: `${label} list`, loader, rowHeight: 36, onActivate: choose, onSelect: syncActive, onDownload: downloadOnly });
  list.root.tabIndex = -1;
  const message = el('p', { class: 'bd-picker-message', role: 'status' });
  const footer = (defaultFont || onMore) && el('div', { class: 'bd-picker-footer' },
    defaultFont && el('button', { class: 'bd-button bd-quiet', type: 'button', text: defaultFont.label, onclick: () => { shown = defaultFont.label; close(); defaultFont.choose(); } }),
    onMore && el('button', { class: 'bd-button bd-quiet', type: 'button', text: 'More fonts…', onclick: () => { close(); onMore(); } }));
  const input = el('input', {
    class: 'bd-input', id, type: 'text', role: 'combobox', autocomplete: 'off', spellcheck: 'false', value: shown, title: shown,
    'aria-expanded': 'false', 'aria-controls': list.listId, 'aria-autocomplete': 'list',
    onfocus: () => input.select(),
    onclick: () => open(''),
    oninput: () => open(input.value),
    onkeydown
  });
  const drop = createDropDown({
    input, label, content: [list.root, message, footer], onOpen: () => open(''),
    onClose: () => { input.value = shown; input.title = shown; }
  });
  const { isOpen, close } = drop;

  function syncActive() {
    const active = list.root.getAttribute('aria-activedescendant');
    if (active) input.setAttribute('aria-activedescendant', active);
  }

  function open(query) {
    const matches = searchFamilies(library.families, { query, languages: library.languages });
    drop.show();
    list.setItems(matches, current()?.id);
    // With nothing to show, the empty list would push the message far below the box.
    list.root.style.display = matches.length ? '' : 'none';
    message.textContent = matches.length ? '' : 'No fonts or languages match that name.';
    drop.place();
    syncActive();
  }

  function onkeydown(event) {
    if (event.key === 'Escape') {
      if (isOpen()) { event.preventDefault(); event.stopPropagation(); }
      close();
    } else if (event.key === 'Tab') {
      // Let Tab reach the buttons under the list, and close when it leaves.
      if (!isOpen() || event.shiftKey || !footer) close();
    } else if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Enter'].includes(event.key)) {
      event.preventDefault();
      if (!isOpen()) open('');
      else if (list.handleKey(event.key)) syncActive();
    }
  }

  const connected = family => {
    if (navigator.onLine) return true;
    message.textContent = `You are offline. Connect to the internet to use ${family.family}.`;
    return false;
  };

  /** The cloud: keep the font on this computer, and leave the list open. */
  async function downloadOnly(family, cloud) {
    if (!connected(family) || cloud.dataset.busy) return;
    cloud.dataset.busy = 'true';
    message.textContent = `Downloading ${family.family}…`;
    try {
      await bridge.download(family.id);
      library = readFontLibrary(await bridge.getLibrary());
      const query = input.value === shown ? '' : input.value;
      list.setItems(searchFamilies(library.families, { query, languages: library.languages }), current()?.id, { keepPlace: true });
      message.textContent = `${family.family} is installed. It also works offline.`;
    } catch (error) {
      delete cloud.dataset.busy;
      message.textContent = friendlyError(error);
    }
  }

  let choosing = 0;
  async function choose(family) {
    const turn = choosing += 1;
    if (family.status === 'get-from-publisher') {
      message.textContent = `${family.family} is not on this computer. ${family.alternative ? `${family.alternative} is a free font with matching widths.` : `It is available from ${family.source.name}.`}`;
      return;
    }
    if (family.status === 'download-required' && !family.installedOnSystem) {
      if (!connected(family)) return;
      message.textContent = `${bridge.useOnline ? 'Loading' : 'Downloading'} ${family.family}…`;
      try {
        await (bridge.useOnline ? bridge.useOnline(family) : bridge.download(family.id));
        library = readFontLibrary(await bridge.getLibrary());
      } catch (error) {
        if (turn === choosing) message.textContent = friendlyError(error);
        return;
      }
      if (turn !== choosing) return; // Another font was chosen while this one was loading.
    }
    const chosen = library.families.find(item => item.id === family.id);
    shown = chosen.family;
    message.textContent = '';
    close();
    onChange(chosen);
  }

  root.replaceChildren(drop.wrapper);
  return {
    get value() { return shown; },
    /** Show a font chosen elsewhere, for example as the cursor moves. */
    setValue(name) {
      if (name === shown) return;
      shown = name;
      if (!isOpen()) close();
    },
    setDisabled: drop.setDisabled,
    destroy() {
      close();
      drop.wrapper.remove();
    }
  };
}
