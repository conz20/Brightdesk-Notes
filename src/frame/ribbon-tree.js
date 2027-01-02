// What is on the ribbon, as a list with arrows: a tab opens to its groups, and a group opens to its buttons with their pictures.
// Everything is read from the ribbon itself each time, so the list always shows what the ribbon has.
// The same file is in every Brightdesk product.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskRibbonTree = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const DRAWINGS = {
    arrow: 'M9 6l6 6-6 6',
    tab: 'M3 19V9h4V5h8v4h6v10z',
    group: 'M4 5h16v14H4zM8 16h8',
    button: 'M4 8h16v8H4z',
    list: 'M3 7h18v10H3zM14 11l2 2 2-2',
    samples: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z',
    more: 'M4 10h3v4H4zM10.500 10h3v4h-3zM17 10h3v4h-3z'
  };
  const STYLES = `
.bd-ribbon-tree { --rt-ink: var(--fa-ink, var(--bd-ink2, var(--pl-ink, inherit))); --rt-accent: var(--fa-accent, var(--bd-accent2, var(--pl-accent, currentColor))); --rt-tint: var(--fa-tint, var(--bd-tint, var(--pl-tint, rgba(127, 127, 127, .16)))); --rt-rule: var(--fa-rule, var(--bd-rule, var(--pl-line, rgba(127, 127, 127, .4)))); box-sizing: border-box; max-width: 640px; margin: 18px 0 0; padding: 4px; list-style: none; color: var(--rt-ink); border: 1px solid var(--rt-rule); border-radius: 8px; font-size: 13.5px; }
.bd-ribbon-tree ul { margin: 0; padding: 0; list-style: none; }
.bd-ribbon-tree li { margin: 0; padding: 0; outline: 0 !important; }
.bd-ribbon-line { display: flex; align-items: center; gap: 8px; min-height: 32px; padding-block: 2px; padding-inline: calc(4px + var(--rt-step) * 26px) 10px; border-radius: 6px; cursor: default; }
.bd-ribbon-line:hover { background: var(--rt-tint); }
.bd-ribbon-tree li[aria-selected="true"] > .bd-ribbon-line { background: var(--rt-tint); box-shadow: inset 0 0 0 1px var(--rt-accent); }
.bd-ribbon-tree li:focus-visible > .bd-ribbon-line { outline: 2px solid var(--rt-accent); outline-offset: -1px; }
.bd-ribbon-arrow, .bd-ribbon-picture { display: grid; flex: 0 0 22px; place-items: center; height: 22px; }
.bd-ribbon-arrow { flex-basis: 18px; }
.bd-ribbon-tree input.bd-ribbon-tick { flex: 0 0 16px; width: 16px; height: 16px; margin: 0; padding: 0; accent-color: var(--rt-accent); }
.bd-ribbon-arrow svg { width: 16px; height: 16px; }
.bd-ribbon-tree li[aria-expanded="true"] > .bd-ribbon-line .bd-ribbon-arrow svg { transform: rotate(90deg); }
.bd-ribbon-tree:dir(rtl) li[aria-expanded="false"] > .bd-ribbon-line .bd-ribbon-arrow svg { transform: scaleX(-1); }
.bd-ribbon-tree svg.bd-ribbon-drawn { fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.5; }
.bd-ribbon-picture .bd-ribbon-drawn { width: 18px; height: 18px; color: var(--rt-accent); }
.bd-ribbon-picture > * { max-width: 22px; max-height: 22px; }
.bd-ribbon-name { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bd-ribbon-tree li[aria-level="1"] > .bd-ribbon-line .bd-ribbon-name { font-weight: 600; }
.bd-ribbon-tree li.is-hidden > .bd-ribbon-line { opacity: .6; font-style: italic; }`;

  const plain = words => String(words).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();

  // The lines that can be seen, from the top down. Without a list of open ones, everything is open.
  function visible(items, open, level = 1, parent = null) {
    return items.flatMap(item => [
      { item, level, parent },
      ...(item.items && (!open || open.has(item.key)) ? visible(item.items, open, level + 1, item.key) : [])
    ]);
  }
  // Only what has these words in its name, with the tab and group it is in.
  function matching(items, wanted, say = words => words) {
    const words = plain(wanted);
    if (!words) return items;
    return items.flatMap(item => {
      if ([item.name, say(item.name)].some(name => plain(name).includes(words))) return [item];
      const inside = item.items ? matching(item.items, wanted, say) : [];
      return inside.length ? [{ ...item, items: inside }] : [];
    });
  }

  /* ---------- reading the ribbon ---------- */
  const CAPTION = '.bd-caption, .tool-caption';
  const SAMPLES = '[role="listbox"], .pages-style-gallery-items';
  // The picker that is laid over a font list, and the button a narrow window folds a group into, are not commands.
  const NOT_COMMANDS = '.bd-font-menu, .bd-ribbon-fold, .pages-ribbon-fold';

  function drawing(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('bd-ribbon-drawn');
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('d', DRAWINGS[name]);
    svg.append(line);
    return svg;
  }
  // The picture of a button, drawn the same way as on the ribbon. A button without one gives back null.
  function pictureOf(button) {
    const real = [...button.querySelectorAll('svg, img')].find(part => !part.closest(CAPTION));
    if (real) {
      const copy = real.cloneNode(true);
      const parts = [real, ...real.querySelectorAll('*')];
      [copy, ...copy.querySelectorAll('*')].forEach((part, at) => {
        const look = getComputedStyle(parts[at]);
        for (const name of ['fill', 'stroke', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin', 'strokeDasharray', 'opacity'])
          part.style[name] = look[name] === look.color && name !== 'opacity' ? 'currentColor' : look[name];
      });
      const size = real.getAttribute('width') || 20;
      if (real.matches('svg') && !real.hasAttribute('viewBox'))
        copy.setAttribute('viewBox', `0 0 ${parseFloat(size)} ${parseFloat(real.getAttribute('height') || size)}`);
      Object.assign(copy.style, {
        width: '20px',
        height: '20px',
        position: 'static',
        margin: '0'
      });
      copy.setAttribute('aria-hidden', 'true');
      return copy;
    }
    // Some buttons have a letter for a picture, such as a big A for larger text.
    const letter = [...button.children].find(part => !part.matches(CAPTION) && part.textContent.trim() && part.textContent.trim().length < 4);
    if (!letter) return null;
    const look = getComputedStyle(letter);
    const mark = document.createElement('span');
    mark.textContent = letter.textContent.trim();
    mark.dataset.ownWords = '';
    mark.setAttribute('aria-hidden', 'true');
    Object.assign(mark.style, {
      fontWeight: look.fontWeight,
      fontStyle: look.fontStyle,
      textDecorationLine: look.textDecorationLine,
      fontSize: '14px'
    });
    return mark;
  }
  // The same picture in the colour of the words around it, for a place that has a colour of its own.
  function oneColour(picture) {
    if (picture.matches('.bd-ribbon-drawn')) {
      Object.assign(picture.style, { fill: 'none', stroke: 'currentColor', strokeWidth: '1.5' });
      return picture;
    }
    for (const part of [picture, ...picture.querySelectorAll('*')])
      for (const name of ['fill', 'stroke']) if (part.style?.[name] && part.style[name] !== 'none') part.style[name] = 'currentColor';
    return picture;
  }
  const nameOf = part => window.BrightdeskWindowWords.nameOf(part);
  const captionOf = part => nameOf((!part.hasAttribute('aria-label') && part.querySelector(CAPTION)) || part);
  // The button with this name on the tab that is open.
  const buttonNamed = (caption, bar = document.getElementById('toolbar')) =>
    [...bar.querySelectorAll('button')].find(part => !part.closest(`${SAMPLES}, ${NOT_COMMANDS}`) && captionOf(part) === caption);
  function commandsIn(place, groupName) {
    const found = new Map();
    for (const part of place.querySelectorAll(`button, select, input, ${SAMPLES}`)) {
      const around = part.parentElement.closest(`${SAMPLES}, ${NOT_COMMANDS}`);
      if ((around && place.contains(around)) || part.matches(NOT_COMMANDS)) continue;
      const isSamples = part.matches(SAMPLES);
      const caption = isSamples ? (part.hasAttribute('aria-label') && nameOf(part)) || groupName : captionOf(part);
      if (!caption || !/[\p{L}\p{N}]/u.test(caption) || found.has(caption)) continue;
      const kind = isSamples ? 'samples' : part.matches('button') ? 'button' : 'list';
      found.set(caption, {
        caption,
        kind,
        picture: (kind === 'button' && pictureOf(part)) || drawing(kind)
      });
    }
    return [...found.values()];
  }
  // The groups of the tab that is open. Buttons that are in no group come in one without a name.
  function groupsOn(bar) {
    const boxes = [...bar.children].filter(part => part.matches('.bd-group, .ribbon-group'));
    if (!boxes.length) return [{ name: '', commands: commandsIn(bar, '') }];
    return boxes
      .map(box => {
        const label = box.querySelector(':scope > .bd-group-label, :scope > .ribbon-group-label');
        const name = label ? nameOf(label) : box.hasAttribute('aria-label') ? nameOf(box) : '';
        return {
          name,
          isOwn: Boolean(label?.closest('[data-own-words]')),
          commands: commandsIn(box, name)
        };
      })
      .filter(group => group.commands.length);
  }
  // Every tab with its groups. Each tab is opened for a moment, and the one that was open is opened again.
  function read({ tabs, currentTab, openTab }, bar = document.getElementById('toolbar')) {
    const before = currentTab();
    try {
      return tabs().map(([id, name, isOwn]) => {
        openTab(id);
        return { id, name, isOwn: Boolean(isOwn), groups: groupsOn(bar) };
      });
    } finally {
      openTab(before);
    }
  }
  const commandLines = (commands, under) =>
    commands.map(({ caption, picture, kind }) => ({
      key: `${under}/${caption}`,
      name: caption,
      picture,
      caption,
      kind
    }));
  // The groups of a tab as lines. Buttons in no group are right under the tab.
  const groupLines = (groups, under) =>
    groups.flatMap((group, at) => {
      const key = `${under}/${at}`;
      const lines = commandLines(group.commands, key);
      return group.name
        ? [
            {
              key,
              name: group.name,
              isOwn: group.isOwn,
              picture: drawing('group'),
              items: lines
            }
          ]
        : lines;
    });
  const tabLine = ({ id, name, isOwn, groups }) => ({
    key: id,
    name,
    isOwn,
    picture: drawing('tab'),
    items: groupLines(groups, id)
  });

  /* ---------- the list ---------- */
  let made = 0;
  let styled = false;
  // `open` holds the keys of the lines that are open, so they can stay open when the list is drawn again.
  // With `choose`, a click chooses a line and its arrow opens it. Without it, a click anywhere on a line opens it, or ticks it.
  // A line with `tick`: { isOn, isFixed } has a tick box, and `tick` is told when it is changed.
  function create({ label, open = new Set(), choose, press, tick }) {
    if (!styled) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(STYLES);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      styled = true;
    }
    const element = document.createElement('ul');
    element.className = 'bd-ribbon-tree';
    element.setAttribute('role', 'tree');
    element.setAttribute('aria-label', label);
    let items = [];
    let isAllOpen = false;
    let at = null;
    const isOpen = key => isAllOpen || open.has(key);
    const lines = () => visible(items, isAllOpen ? null : open);
    const partOf = key => [...element.querySelectorAll('[role="treeitem"]')].find(part => part.dataset.key === key);

    function place(key, { focus = false, tell = false } = {}) {
      const old = partOf(at);
      if (old) {
        old.tabIndex = -1;
        if (choose) old.setAttribute('aria-selected', 'false');
      }
      at = key;
      const now = partOf(key);
      if (!now) return;
      now.tabIndex = 0;
      if (choose) now.setAttribute('aria-selected', 'true');
      now.firstElementChild.scrollIntoView({ block: 'nearest' });
      if (focus) now.focus({ preventScroll: true });
      if (tell) choose?.(lines().find(line => line.item.key === key).item);
    }
    function turn(key, on = !isOpen(key)) {
      if (isAllOpen) return;
      if (on) open.add(key);
      else open.delete(key);
      const part = partOf(key);
      part.setAttribute('aria-expanded', String(on));
      part.querySelector(':scope > ul').hidden = !on;
      // What was chosen inside a closed line cannot be seen, so the closed line is chosen instead.
      if (!on && part !== partOf(at) && part.contains(partOf(at)))
        place(key, {
          focus: part.contains(document.activeElement),
          tell: true
        });
    }
    function line(item, level) {
      const part = document.createElement('li');
      part.setAttribute('role', 'treeitem');
      part.setAttribute('aria-level', String(level));
      part.dataset.key = item.key;
      part.tabIndex = -1;
      part.classList.toggle('is-hidden', Boolean(item.isHidden));
      if (choose) part.setAttribute('aria-selected', 'false');
      const row = document.createElement('div');
      row.className = 'bd-ribbon-line';
      row.style.setProperty('--rt-step', String(level - 1));
      const arrow = document.createElement('span');
      arrow.className = 'bd-ribbon-arrow';
      const picture = document.createElement('span');
      picture.className = 'bd-ribbon-picture';
      if (item.picture) picture.append(item.picture.cloneNode(true));
      const name = document.createElement('span');
      name.className = 'bd-ribbon-name';
      name.id = `bd-ribbon-name-${(made += 1)}`;
      name.textContent = item.name;
      if (item.isOwn) name.dataset.ownWords = '';
      part.setAttribute('aria-labelledby', name.id);
      row.append(arrow, picture, name);
      if (item.tick) {
        const box = document.createElement('input');
        Object.assign(box, { type: 'checkbox', className: 'bd-ribbon-tick', checked: item.tick.isOn, disabled: Boolean(item.tick.isFixed), tabIndex: -1 });
        box.setAttribute('aria-labelledby', name.id);
        box.addEventListener('click', event => event.stopPropagation());
        box.addEventListener('change', () => {
          place(item.key);
          part.setAttribute('aria-checked', String(box.checked));
          tick(item, box.checked);
        });
        part.setAttribute('aria-checked', String(item.tick.isOn));
        arrow.after(box);
      }
      part.append(row);
      if (item.items) {
        arrow.append(drawing('arrow'));
        const inside = document.createElement('ul');
        inside.setAttribute('role', 'group');
        inside.hidden = !isOpen(item.key);
        inside.append(...item.items.map(one => line(one, level + 1)));
        part.setAttribute('aria-expanded', String(!inside.hidden));
        part.append(inside);
      }
      row.addEventListener('click', event => {
        place(item.key, { focus: true, tell: true });
        if (item.items && (!choose || arrow.contains(event.target))) turn(item.key);
        else if (!item.items && !choose) part.querySelector('.bd-ribbon-tick')?.click();
      });
      row.addEventListener('dblclick', event => {
        if (!choose || arrow.contains(event.target)) return;
        if (item.items) turn(item.key);
        else press?.(item);
      });
      return part;
    }
    element.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const shown = lines();
      const index = shown.findIndex(one => one.item.key === at);
      if (index < 0) return;
      const { item, parent } = shown[index];
      const go = to => to && place(to.item.key, { focus: true, tell: true });
      const isRightToLeft = getComputedStyle(element).direction === 'rtl';
      const key = isRightToLeft ? ({ ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }[event.key] ?? event.key) : event.key;
      if (key === 'ArrowDown') go(shown[index + 1]);
      else if (key === 'ArrowUp') go(shown[index - 1]);
      else if (key === 'Home') go(shown[0]);
      else if (key === 'End') go(shown.at(-1));
      else if (key === 'ArrowRight') {
        if (item.items && !isOpen(item.key)) turn(item.key, true);
        else if (item.items) go(shown[index + 1]);
      } else if (key === 'ArrowLeft') {
        if (item.items && isOpen(item.key) && !isAllOpen) turn(item.key, false);
        else if (parent !== null) go(shown.find(one => one.item.key === parent));
      } else if (key === ' ' && item.tick) {
        partOf(item.key).querySelector('.bd-ribbon-tick').click();
      } else if (key === 'Enter' || key === ' ') {
        if (item.items) turn(item.key);
        else press?.(item);
      } else return;
      event.preventDefault();
    });

    return Object.freeze({
      element,
      // Draws these lines. What was chosen stays chosen when it is still there.
      draw(next, { allOpen = false } = {}) {
        const had = element.contains(document.activeElement);
        items = next;
        isAllOpen = allOpen;
        element.replaceChildren(...items.map(item => line(item, 1)));
        const shown = lines();
        const keep = shown.some(one => one.item.key === at) ? at : (shown[0]?.item.key ?? null);
        at = null;
        place(keep, { focus: had });
      },
      // Chooses a line, and opens whatever it is in.
      choose(key) {
        const all = visible(items, null);
        for (let up = all.find(one => one.item.key === key)?.parent; up; up = all.find(one => one.item.key === up).parent) if (!isOpen(up)) turn(up, true);
        place(key);
      },
      chosen: () => visible(items, null).find(one => one.item.key === at)?.item ?? null
    });
  }

  return Object.freeze({
    DRAWINGS,
    visible,
    matching,
    drawing,
    pictureOf,
    oneColour,
    buttonNamed,
    read,
    groupLines,
    tabLine,
    create
  });
});
