import { canPreview, listAxes, listCategories, listStyles, readFontLibrary, sampleTextFor, searchFamilies } from '../src/library.mjs';
import { applyPreview, createFontList, createFontLoader, el, friendlyError, statusBadge } from './shared.mjs';
import { applyStyles } from './styles.mjs';

const VIEWS = [['sample', 'Sample'], ['styles', 'Styles'], ['document', 'Document'], ['compare', 'Compare']];
const AXIS_NAMES = { wdth: 'Width', opsz: 'Optical size', slnt: 'Slant', ital: 'Italic', GRAD: 'Grade', CASL: 'Casual', MONO: 'Monospace', SOFT: 'Softness', WONK: 'Wonky' };
const MAX_COMPARE = 4;
const MAX_TEXT = 2000;
const megabytes = bytes => bytes < 100_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;

/**
 * The full font browser. `bridge` needs getLibrary and loadFace. Actions such
 * as download and install appear only when the bridge provides them. `onUse`
 * adds a button that hands the chosen font back to the application, and
 * `value` is the family to show first.
 */
export async function mountFontPreview(root, { bridge, onUse, value }) {
  applyStyles();
  let library = readFontLibrary(await bridge.getLibrary());
  const loader = createFontLoader(bridge);
  const state = {
    query: '', availability: 'all', category: 'all', language: 'all', view: 'sample', sizePx: 40, text: '', axes: {}, style: null, busy: false,
    family: library.families.find(family => family.family === value) ?? library.families.find(canPreview) ?? library.families[0], compare: []
  };
  let drawing = 0;

  // Left side: search, filters and the list of fonts.
  const count = el('p', { class: 'bd-count', role: 'status' });
  const connection = el('p', { class: 'bd-connection', role: 'status' });
  const list = createFontList({ label: 'Fonts', loader, onSelect: selectFamily });
  const option = ([value, text]) => el('option', { value, text });
  const search = el('input', { class: 'bd-input', type: 'search', placeholder: 'Search fonts or a language', 'aria-label': 'Search fonts', oninput: () => { state.query = search.value; refreshList(); } });
  search.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); list.root.focus(); list.handleKey('ArrowDown'); }
  });
  const availability = el('select', { class: 'bd-input', 'aria-label': 'Availability', onchange: () => { state.availability = availability.value; refreshList(); } },
    option(['all', 'All fonts']),
    el('optgroup', { label: 'Offline' }, [['ready', 'Installed'], ['installed', 'In all programs on this computer']].map(option)),
    el('optgroup', { label: 'Online' }, option(['download', 'Online fonts'])));
  const category = el('select', { class: 'bd-input', 'aria-label': 'Category', onchange: () => { state.category = category.value; refreshList(); } });
  const language = el('select', { class: 'bd-input bd-wide', 'aria-label': 'Language', onchange: () => { state.language = language.value; refreshList(); renderFamily(); } });
  const updates = bridge.refreshCatalogue && el('button', { class: 'bd-button bd-quiet', type: 'button', text: 'Check for new fonts', onclick: () => act('Checking for new fonts…', async () => {
    const { updated } = await bridge.refreshCatalogue();
    return updated ? 'The font list has been updated.' : 'You already have the latest font list.';
  }) });

  // Right side: the chosen font.
  const title = el('h2', { class: 'bd-title' });
  const summary = el('p', { class: 'bd-summary' });
  const actions = el('div', { class: 'bd-actions' });
  const notice = el('p', { class: 'bd-notice', role: 'status' });
  const controls = el('div', { class: 'bd-controls' });
  const stage = el('div', { class: 'bd-stage', role: 'tabpanel', id: 'bd-stage', tabindex: 0 });
  const details = el('div', { class: 'bd-details' });
  const tabs = el('div', { class: 'bd-tabs', role: 'tablist', 'aria-label': 'Preview type', onkeydown: moveTab }, VIEWS.map(([view, text]) =>
    el('button', { class: 'bd-tab', type: 'button', role: 'tab', id: `bd-tab-${view}`, 'aria-controls': 'bd-stage', 'data-view': view, text, onclick: () => showView(view) })));

  const text = el('textarea', { class: 'bd-input bd-text', rows: 2, maxlength: MAX_TEXT, 'aria-label': 'Sample text', oninput: () => { state.text = text.value; draw(); } });
  const size = el('input', { type: 'range', min: 8, max: 160, value: state.sizePx, 'aria-label': 'Size in pixels', oninput: () => { state.sizePx = Number(size.value); sizeValue.textContent = `${state.sizePx} px`; draw(); } });
  const sizeValue = el('output', { text: `${state.sizePx} px` });
  const styles = el('select', { class: 'bd-input', 'aria-label': 'Style', onchange: () => { state.style = styles.value; state.axes = {}; renderAxes(); draw(); } });
  const axesBox = el('div', { class: 'bd-axes' });
  controls.append(
    el('label', { class: 'bd-field' }, el('span', { text: 'Style' }), styles),
    el('label', { class: 'bd-field' }, el('span', { text: 'Size' }), size, sizeValue),
    axesBox,
    el('label', { class: 'bd-field bd-wide' }, el('span', { text: 'Sample text' }), text)
  );

  root.replaceChildren(el('div', { class: 'bd-type bd-browser', 'data-theme': root.closest('[data-theme]')?.dataset.theme },
    el('section', { class: 'bd-side', 'aria-label': 'Choose a font' },
      el('h1', { class: 'bd-heading', text: 'Fonts' }), search, el('div', { class: 'bd-filters' }, availability, category, language), count, list.root, connection, updates),
    el('main', { class: 'bd-main' }, el('header', { class: 'bd-header' }, el('div', {}, title, summary), actions), notice, tabs, controls, stage, details)));

  function currentStyle(family = state.family) {
    const all = listStyles(family);
    return all.find(item => item.key === state.style) ?? all.find(item => item.style === 'normal' && item.weight === 400) ?? all[0];
  }

  /** Say what works right now, and pause only the actions that need internet. */
  function renderConnection() {
    const offline = library.families.filter(canPreview).length.toLocaleString('en');
    const online = Boolean(bridge.download) && navigator.onLine;
    connection.dataset.online = String(online);
    connection.textContent = online
      ? `Online. ${offline} fonts also work offline.`
      : `Offline. ${offline} fonts are installed and work now.`;
    if (updates) updates.disabled = !navigator.onLine;
  }

  function connectionChanged() {
    renderConnection();
    renderActions();
    if (!canPreview(state.family)) draw();
  }

  function refreshList() {
    renderConnection();
    const matches = searchFamilies(library.families, { ...state, languages: library.languages });
    count.textContent = matches.length ? `${matches.length.toLocaleString('en')} ${matches.length === 1 ? 'font' : 'fonts'}`
      : state.query.trim() ? 'No fonts or languages match that name.' : 'No fonts match these choices.';
    list.setItems(matches, state.family?.id);
  }

  function selectFamily(family) {
    state.family = family;
    state.style = null;
    state.axes = {};
    notice.textContent = '';
    renderFamily();
  }

  function showView(view) {
    state.view = view;
    draw();
  }

  function moveTab(event) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = VIEWS.findIndex(([view]) => view === state.view);
    const [next] = VIEWS[(index + step + VIEWS.length) % VIEWS.length];
    showView(next);
    tabs.querySelector(`[data-view="${next}"]`).focus();
  }

  /** Run one action, explain the result in words, then reload the library. */
  async function act(message, task) {
    if (state.busy) return;
    state.busy = true;
    notice.textContent = message;
    renderActions();
    let outcome;
    try { outcome = await task(); } catch (error) { outcome = friendlyError(error); }
    try {
      library = readFontLibrary(await bridge.getLibrary({ refresh: true }));
      const byId = id => library.families.find(family => family.id === id);
      state.family = byId(state.family?.id) ?? library.families[0];
      state.compare = state.compare.map(byId).filter(family => family && canPreview(family)).map(family => family.id);
    } catch (error) { outcome = friendlyError(error); }
    state.busy = false;
    refreshList();
    renderFamily();
    notice.textContent = outcome ?? '';
  }

  function renderActions() {
    const { family } = state;
    const button = (label, onclick, kind = '', needsInternet = false) => el('button', {
      class: `bd-button ${kind}`, type: 'button', text: label, disabled: state.busy || (needsInternet && !navigator.onLine), onclick
    });
    const downloaded = family.distribution === 'official-download' && family.status === 'ready';
    const inCompare = state.compare.includes(family.id);
    actions.replaceChildren(...[
      onUse && canPreview(family) && button('Use this font', () => onUse(family), 'bd-primary'),
      onUse && bridge.useOnline && family.status === 'download-required' && !canPreview(family) && button('Use online', () => {
        let failed = false;
        return act(`Loading ${family.family}…`, () => bridge.useOnline(family).catch(error => { failed = true; throw error; })).then(() => { if (!failed) onUse(family); });
      }, '', true),
      family.status === 'download-required' && bridge.download && button(`Download (${megabytes(family.downloadBytes)})`, () => act(`Downloading ${family.family}…`, async () => {
        await bridge.download(family.id, ({ receivedBytes, totalBytes }) => {
          notice.textContent = `Downloading ${family.family}… ${Math.min(100, Math.round(receivedBytes / totalBytes * 100))}%`;
        });
        return `${family.family} is installed. It works online and offline.`;
      }), 'bd-primary', true),
      family.status === 'get-from-publisher' && bridge.openPublisherPage && button(`Get it from ${family.source.name}`, () => act('', () => bridge.openPublisherPage(family.id)), 'bd-primary', true),
      canPreview(family) && button(inCompare ? 'Remove from compare' : 'Add to compare', () => {
        if (inCompare) state.compare = state.compare.filter(id => id !== family.id);
        else if (state.compare.length >= MAX_COMPARE) notice.textContent = `You can compare up to ${MAX_COMPARE} fonts.`;
        else state.compare.push(family.id);
        renderActions();
        draw();
      }),
      family.status === 'ready' && family.files.length > 0 && !family.installedOnSystem && bridge.install && button('Use in other programs', () => act(`Adding ${family.family} to this computer…`, async () => {
        await bridge.install(family.id);
        return `${family.family} now works in other programs too. They may need to be reopened to see it.`;
      })),
      downloaded && bridge.remove && button('Remove download', () => act(`Removing ${family.family}…`, async () => {
        loader.forget(family);
        await bridge.remove(family.id);
        return `${family.family} was removed from Brightdesk.`;
      }), 'bd-quiet')
    ].filter(Boolean));
  }

  function renderAxes() {
    const { family } = state;
    const style = canPreview(family) ? currentStyle() : null;
    axesBox.replaceChildren(...(style ? listAxes(family, style.faceId) : []).map(axis => {
      const name = AXIS_NAMES[axis.tag] ?? axis.tag;
      const output = el('output', { text: String(axis.default) });
      const slider = el('input', {
        type: 'range', min: axis.min, max: axis.max, step: axis.max - axis.min > 10 ? 1 : 0.01, value: axis.default, 'aria-label': name, 'data-axis': axis.tag,
        oninput: () => { state.axes[axis.tag] = Number(slider.value); output.textContent = slider.value; draw(); }
      });
      return el('label', { class: 'bd-field' }, el('span', { text: name }), slider, output);
    }));
  }

  function renderDetails() {
    const { family } = state;
    const row = (name, value) => value && [el('dt', { text: name }), el('dd', { text: value })];
    details.replaceChildren(el('details', {}, el('summary', { text: 'Licence and source' }), el('dl', {},
      row('Source', family.source?.name ?? 'Installed on this computer'),
      row('Licence', family.license.spdxId ?? (family.origin === 'system' ? 'Set by whoever supplied the font' : `Licensed by ${family.license.author}; not supplied by Brightdesk`)),
      row('Designer', family.origin === 'catalogue' ? family.license.author : null),
      row('Copyright', family.license.copyright),
      row('Writing systems', family.scripts.join(', ')),
      row('Version', family.version))));
  }

  function renderFamily() {
    const { family } = state;
    const usable = canPreview(family);
    const choices = usable ? listStyles(family) : [];
    title.textContent = family.family;
    summary.textContent = [statusBadge(family), family.category, usable && `${choices.length} ${choices.length === 1 ? 'style' : 'styles'}`].filter(Boolean).join(' · ');
    styles.replaceChildren(...choices.map(item => el('option', { value: item.key, text: item.label })));
    if (usable) styles.value = currentStyle().key;
    text.placeholder = sampleText(family);
    renderActions();
    renderAxes();
    renderDetails();
    draw();
  }

  const sampleText = family => sampleTextFor(family, { language: state.language, languages: library.languages });
  const sample = family => state.text.trim() ? state.text : sampleText(family);

  /** Draw text in a style, showing a plain message if the font cannot load. */
  async function specimen(family, style, content, sizePx, axes = {}) {
    const node = el('p', { class: 'bd-specimen', text: content, dir: 'auto' });
    node.style.fontSize = `${sizePx}px`;
    try {
      const preview = await loader.prepare({ family, text: content, sizePx, faceId: style.faceId, weight: style.weight, axes });
      applyPreview(node, preview);
      node.dataset.face = preview.font.faceId;
    } catch (error) {
      return el('p', { class: 'bd-error', text: friendlyError(error) });
    }
    return node;
  }

  async function documentPage(family) {
    const all = listStyles(family);
    const nearest = (weight, slope) => {
      const pool = all.filter(item => item.style === slope);
      return (pool.length ? pool : all).reduce((best, item) => Math.abs(item.weight - weight) < Math.abs(best.weight - weight) ? item : best);
    };
    const regular = nearest(400, 'normal');
    const bold = nearest(700, 'normal');
    const italic = nearest(400, all.some(item => item.style === 'italic') ? 'italic' : 'oblique');
    const custom = state.text.trim();
    const body = custom || (family.scripts.length && !family.scripts.includes('Latin') ? sampleText(family) :
      'Our spring programme opens in March with new evening classes, a community garden and longer weekend hours. Everyone is welcome, and no booking is needed for the first session.');
    const part = async (className, style, content, px) => {
      const node = await specimen(family, style, content, px);
      node.classList.add(className);
      return node;
    };
    const table = el('table', {}, el('caption', { class: 'bd-visually-hidden', text: 'Sample table' }));
    for (const [index, cells] of [['Month', 'Visitors', 'Income'], ['March', '1,284', '$9,630'], ['April', '1,507', '$11,302']].entries()) {
      const row = el('tr');
      for (const cell of cells) row.append(el(index ? 'td' : 'th', index ? {} : { scope: 'col' }, await specimen(family, index ? regular : bold, cell, 14)));
      table.append(row);
    }
    return el('article', { class: 'bd-page', 'aria-label': `${family.family} in a document` },
      await part('bd-page-title', bold, custom ? family.family : 'Community Centre Report', 30),
      await part('bd-page-sub', italic, 'Prepared for the autumn meeting', 16),
      await part('bd-page-heading', bold, 'Looking ahead', 20),
      await part('bd-page-body', regular, body, 15),
      table);
  }

  async function buildView() {
    const { family } = state;
    if (state.view === 'compare') {
      if (!state.compare.length) return [el('p', { class: 'bd-empty', text: 'Choose a font, then select “Add to compare”. You can compare up to four.' })];
      const chosen = state.compare.map(id => library.families.find(item => item.id === id));
      // Everyone sees the same words, so differences come from the fonts.
      const words = state.text.trim() || sampleText(chosen[0]);
      return Promise.all(chosen.map(async item => el('section', { class: 'bd-compare-row' },
        el('h3', { text: item.family }), await specimen(item, currentStyle(item), words, state.sizePx))));
    }
    if (!canPreview(family)) {
      const help = family.status === 'download-required'
        ? (bridge.download && !navigator.onLine ? 'This is an online font. Connect to the internet to use or download it. Once downloaded, it works offline too.' : bridge.download ? `Download this font to preview it and use it offline.${onUse && bridge.useOnline ? ' You can also use it online without downloading it, but it takes a moment to load each time.' : ''}` : 'Open Brightdesk to download and preview this font.')
        : `${family.family} belongs to ${family.source.name}, so Brightdesk cannot supply it. Once it is installed on this computer it will appear here.${family.alternative ? ` ${family.alternative} is a free font with matching letter widths.` : ''}`;
      return [el('p', { class: 'bd-empty', text: help })];
    }
    if (state.view === 'styles') {
      return Promise.all(listStyles(family).map(async item => el('section', { class: 'bd-style-row' },
        el('h3', { text: item.label }), await specimen(family, item, sample(family), Math.min(state.sizePx, 48)))));
    }
    if (state.view === 'document') return [await documentPage(family)];
    return [await specimen(family, currentStyle(), sample(family), state.sizePx, state.axes)];
  }

  async function draw() {
    const turn = drawing += 1;
    stage.setAttribute('aria-busy', 'true');
    for (const tab of tabs.children) {
      const chosen = tab.dataset.view === state.view;
      tab.setAttribute('aria-selected', String(chosen));
      tab.tabIndex = chosen ? 0 : -1;
    }
    stage.setAttribute('aria-labelledby', `bd-tab-${state.view}`);
    controls.hidden = state.view !== 'compare' && !canPreview(state.family);
    styles.disabled = state.view !== 'sample';
    size.disabled = state.view === 'document';
    axesBox.hidden = state.view !== 'sample';
    const content = await buildView();
    if (turn !== drawing) return;
    stage.replaceChildren(...content);
    stage.setAttribute('aria-busy', 'false');
  }

  category.append(option(['all', 'All categories']), ...listCategories(library.families).map(item => option([item, item])));
  language.append(option(['all', 'Any language']), ...(library.languages ?? []).map(item => option([item.tag, item.name === item.nativeName ? item.name : `${item.name} (${item.nativeName})`])));
  language.hidden = !library.languages?.length;
  refreshList();
  renderFamily();
  addEventListener('online', connectionChanged);
  addEventListener('offline', connectionChanged);
  return {
    destroy() {
      removeEventListener('online', connectionChanged);
      removeEventListener('offline', connectionChanged);
      root.replaceChildren();
    }
  };
}
