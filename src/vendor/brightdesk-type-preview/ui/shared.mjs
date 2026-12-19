import { createFamilyPreview, faceCssName } from '../src/library.mjs';

/** Create an element. Text is always set as text, never as HTML. */
export function el(tag, properties = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(properties)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'value') node.value = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  node.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';

/** A cloud with a down arrow: this font is online. Click the cloud to download it. */
function cloudIcon() {
  const icon = document.createElementNS(SVG, 'svg');
  icon.setAttribute('class', 'bd-cloud');
  icon.setAttribute('viewBox', '0 0 20 18');
  icon.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(SVG, 'path');
  line.setAttribute('d', 'M5.8 11.6H5a3.6 3.6 0 0 1-.5-7.2 5.4 5.4 0 0 1 10.4-.4 3.8 3.8 0 0 1 .3 7.6h-1M10 8v8.6M6.9 13.6l3.1 3.1 3.1-3.1');
  icon.append(line);
  return icon;
}

export function statusBadge(family) {
  if (family.status === 'download-required') return family.installedOnSystem ? '' : 'Online';
  if (family.status === 'get-from-publisher') return 'Not installed';
  return ''; // Ready to use, so there is nothing to point out.
}

/**
 * Load font files on demand. Each face gets a private CSS name so it can never
 * be confused with a different version installed on the computer. The least
 * recently used faces are released to keep memory steady.
 */
export function createFontLoader(bridge, { maxFaces = 80 } = {}) {
  const loaded = new Map();

  function load(familyId, face) {
    const key = face.id;
    const existing = loaded.get(key);
    if (existing) {
      loaded.delete(key);
      loaded.set(key, existing);
      return existing;
    }
    const task = Promise.resolve(bridge.loadFace(familyId, key)).then(async bytes => {
      const weight = face.axes.find(axis => axis.tag === 'wght');
      const width = face.axes.find(axis => axis.tag === 'wdth');
      const font = new FontFace(faceCssName(key), bytes, {
        style: face.style,
        weight: weight ? `${weight.min} ${weight.max}` : String(face.weight),
        ...(width ? { stretch: `${width.min}% ${width.max}%` } : {})
      });
      await font.load();
      document.fonts.add(font);
      return font;
    });
    loaded.set(key, task);
    task.catch(() => { if (loaded.get(key) === task) loaded.delete(key); });
    while (loaded.size > maxFaces) {
      const [oldest, promise] = loaded.entries().next().value;
      loaded.delete(oldest);
      promise.then(font => document.fonts.delete(font), () => {});
    }
    return task;
  }

  return {
    /** Build a preview and wait until its font can be drawn. */
    async prepare(options) {
      const preview = createFamilyPreview(options);
      if (preview.faceToLoad) {
        await load(options.family.id, options.family.files.find(file => file.face.id === preview.faceToLoad).face);
      }
      return preview;
    },
    forget(family) {
      for (const { face } of family.files) {
        const task = loaded.get(face.id);
        loaded.delete(face.id);
        task?.then(font => document.fonts.delete(font), () => {});
      }
    }
  };
}

export function applyPreview(node, preview) {
  node.style.fontFamily = preview.css.fontFamily;
  node.style.fontStyle = preview.css.fontStyle;
  node.style.fontWeight = preview.css.fontWeight;
  node.style.fontVariationSettings = preview.css.fontVariationSettings ?? 'normal';
  node.style.fontSynthesis = 'none';
}

let nextListId = 0;

/**
 * An accessible list that only draws the rows on screen, so thousands of fonts
 * scroll smoothly. Rows are drawn in their own typeface once it is available.
 */
export function createFontList({ label, loader, onSelect, onActivate, onDownload, rowHeight = 44 }) {
  const listId = `bd-font-list-${nextListId += 1}`;
  let items = [];
  let active = -1;
  let frame = 0;
  const spacer = el('div', { class: 'bd-list-space', role: 'presentation' });
  const root = el('div', {
    class: 'bd-list', role: 'listbox', tabindex: 0, id: listId, 'aria-label': label,
    onscroll: () => { frame ||= requestAnimationFrame(draw); },
    onkeydown: event => { if (handleKey(event.key)) event.preventDefault(); }
  }, spacer);
  const rows = new Map();

  function draw() {
    frame = 0;
    const height = root.clientHeight || 400;
    const first = Math.max(0, Math.floor(root.scrollTop / rowHeight) - 3);
    const last = Math.min(items.length, Math.ceil((root.scrollTop + height) / rowHeight) + 3);
    for (const [index, row] of rows) {
      if (index < first || index >= last) { row.remove(); rows.delete(index); }
    }
    for (let index = first; index < last; index += 1) {
      if (!rows.has(index)) {
        const row = createRow(items[index], index);
        rows.set(index, row);
        spacer.append(row);
      }
      rows.get(index).setAttribute('aria-selected', String(index === active));
    }
    if (rows.has(active)) root.setAttribute('aria-activedescendant', rows.get(active).id);
    else root.removeAttribute('aria-activedescendant');
  }

  function createRow(family, index) {
    const badge = statusBadge(family);
    const name = el('span', { class: 'bd-list-name', text: family.family });
    const row = el('div', {
      class: 'bd-list-row', role: 'option', id: `${listId}-${index}`,
      'aria-label': [family.family, badge].filter(Boolean).join(', '), 'aria-setsize': items.length, 'aria-posinset': index + 1, 'data-id': family.id,
      onclick: () => { select(index); onActivate?.(family); }
    }, name, badge === 'Online'
      ? el('span', {
        class: 'bd-badge bd-cloud-box', 'data-kind': badge, title: onDownload ? 'Download to use offline' : 'Online font',
        onclick: onDownload && (event => { event.stopPropagation(); onDownload(family, event.currentTarget); })
      }, cloudIcon())
      : badge && el('span', { class: 'bd-badge', 'data-kind': badge, text: badge }));
    row.style.transform = `translateY(${index * rowHeight}px)`;
    row.style.height = `${rowHeight}px`;
    const latinOnly = family.scripts.length === 0 || family.scripts.includes('Latin');
    if (latinOnly && family.category !== 'Symbols' && !badge) {
      loader.prepare({ family, text: family.family }).then(preview => {
        if (row.isConnected) applyPreview(name, preview);
      }, () => { row.dataset.fontError = 'true'; });
    }
    return row;
  }

  function select(index, notify = true) {
    if (index < 0 || index >= items.length) return;
    active = index;
    const top = index * rowHeight;
    const height = root.clientHeight || 400;
    if (top < root.scrollTop) root.scrollTop = top;
    else if (top + rowHeight > root.scrollTop + height) root.scrollTop = top + rowHeight - height;
    draw();
    if (notify) onSelect?.(items[index]);
  }

  function handleKey(key) {
    const page = Math.max(1, Math.floor((root.clientHeight || 400) / rowHeight) - 1);
    const moves = { ArrowDown: active + 1, ArrowUp: active - 1, PageDown: active + page, PageUp: active - page, Home: 0, End: items.length - 1 };
    if (key in moves) {
      select(Math.max(0, Math.min(items.length - 1, moves[key])));
      return true;
    }
    if (key === 'Enter' && items[active]) {
      onActivate?.(items[active]);
      return true;
    }
    return false;
  }

  new ResizeObserver(() => draw()).observe(root);

  return {
    root,
    listId,
    handleKey,
    /** Replace the rows, keeping the selected family when it is still listed. */
    setItems(next, selectedId, { keepPlace = false } = {}) {
      const place = root.scrollTop;
      items = next;
      active = next.findIndex(item => item.id === selectedId);
      for (const row of rows.values()) row.remove();
      rows.clear();
      spacer.style.height = `${next.length * rowHeight}px`;
      if (keepPlace) root.scrollTop = place;
      else if (active >= 0) select(active, false);
      else root.scrollTop = 0;
      draw();
    }
  };
}

export function friendlyError(error) {
  return (error?.message ?? 'Something went wrong.').replace(/^(?:Error invoking remote method '[^']*': )?(?:\w*Error: )?(?:Brightdesk Fonts|Type Preview): /, '')
    .replace(/^./, letter => letter.toUpperCase());
}
