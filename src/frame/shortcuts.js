// Keyboard shortcuts for a Brightdesk window. The same file is used by all ten products.
// A shortcut presses the product's own button where there is one, so the key and the button always do the same thing.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskShortcuts = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const WORDS = {
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    PageUp: 'Page Up',
    PageDown: 'Page Down',
    Escape: 'Esc'
  };
  const MAC_SIGNS = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Enter: '↩',
    Backspace: '⌫',
    Escape: 'Esc'
  };
  // Signs are found by where they are, because Shift and Option change what they type.
  const PLACES = {
    '.': ['Period'],
    ',': ['Comma'],
    ';': ['Semicolon'],
    "'": ['Quote'],
    '/': ['Slash', 'NumpadDivide'],
    '[': ['BracketLeft'],
    ']': ['BracketRight'],
    '`': ['Backquote'],
    '=': ['Equal'],
    '-': ['Minus', 'NumpadSubtract'],
    '+': ['NumpadAdd'],
    Space: ['Space']
  };
  const isMac = () => typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);

  function parse(keys) {
    const parts = keys.endsWith('++') ? [...keys.slice(0, -2).split('+'), '+'] : keys.split('+');
    const key = parts.pop();
    const wanted = { mod: false, ctrl: false, shift: false, alt: false };
    for (const part of parts) {
      const name = part.toLowerCase();
      if (!(name in wanted)) throw new Error(`${keys} is not a shortcut`);
      wanted[name] = true;
    }
    if (!key) throw new Error(`${keys} is not a shortcut`);
    return { ...wanted, key };
  }

  function matches(event, keys, mac = isMac()) {
    const wanted = parse(keys);
    if (event.getModifierState?.('AltGraph')) return false;
    if (event.ctrlKey !== (wanted.ctrl || (wanted.mod && !mac))) return false;
    if (event.metaKey !== (wanted.mod && mac)) return false;
    if (event.altKey !== wanted.alt) return false;
    if (wanted.key === '+') return event.key === '+' || (event.code === 'NumpadAdd' && !event.shiftKey);
    if (event.shiftKey !== wanted.shift) return false;
    if (/^\d$/.test(wanted.key)) return event.code ? event.code === `Digit${wanted.key}` : event.key === wanted.key;
    if (PLACES[wanted.key]) return event.key === wanted.key || PLACES[wanted.key].includes(event.code);
    if (/^[a-z]$/i.test(wanted.key)) {
      const letter = event.key?.toLowerCase();
      // Option on a Mac turns a letter into a sign, and some keyboards have no Latin letters.
      return /^[a-z]$/.test(letter) ? letter === wanted.key.toLowerCase() : event.code === `Key${wanted.key.toUpperCase()}`;
    }
    return event.key === wanted.key;
  }

  function label(keys, mac = isMac()) {
    const { mod, ctrl, shift, alt, key } = parse(keys);
    if (mac) return [ctrl && '⌃', alt && '⌥', shift && '⇧', mod && '⌘', MAC_SIGNS[key] || WORDS[key] || key].filter(Boolean).join('');
    return [(mod || ctrl) && 'Ctrl', alt && 'Alt', shift && 'Shift', WORDS[key] || key].filter(Boolean).join('+');
  }

  const keysOf = entry => [entry.keys].flat();

  function clashes(entries) {
    const used = new Set();
    const twice = new Set();
    for (const entry of entries) {
      if (entry.when) continue;
      for (const keys of keysOf(entry)) (used.has(keys) ? twice : used).add(keys);
    }
    return [...twice];
  }

  // These are the same in every product.
  const COMMON = [
    { keys: 'Mod+S', does: 'Save', builtIn: true },
    { keys: 'Mod+O', does: 'Open a file', builtIn: true },
    { keys: 'Mod+P', does: 'Print', builtIn: true },
    { keys: 'Mod+,', does: 'Options', builtIn: true },
    { keys: 'Mod+Z', does: 'Undo', builtIn: true },
    { keys: 'Mod+Y', does: 'Redo', builtIn: true },
    { keys: 'Mod+X', does: 'Cut', builtIn: true },
    { keys: 'Mod+C', does: 'Copy', builtIn: true },
    { keys: 'Mod+V', does: 'Paste', builtIn: true },
    { keys: 'Alt+Q', does: 'Search for a command', common: 'search' },
    { keys: 'Mod+F1', does: 'Show or hide the ribbon', common: 'ribbon' },
    {
      keys: 'F6',
      does: 'Move to the next part of the window',
      common: 'nextPart'
    },
    {
      keys: 'Shift+F6',
      does: 'Move to the previous part of the window',
      common: 'previousPart'
    },
    { keys: 'F12', does: 'Save as, or export', common: 'saveAs' },
    { keys: 'Mod+W', does: 'Close the window', common: 'close' },
    { keys: 'Alt+`', does: 'Start or stop dictation', common: 'dictate' },
    { keys: 'F1', does: 'Show this list', common: 'list' }
  ];

  // Alt and a letter opens a tab, with the letters people know from other office programs.
  const TAB_LETTERS = {
    file: 'F',
    home: 'H',
    insert: 'N',
    create: 'C',
    design: 'G',
    layout: 'P',
    references: 'S',
    'slide show': 'S',
    mailings: 'M',
    formulas: 'M',
    data: 'A',
    review: 'R',
    view: 'W',
    help: 'Y'
  };
  // On a Mac, Option and a letter types a sign, so tabs have no letters there.
  function tabKeys(names, taken = [], mac = isMac()) {
    if (mac) return [];
    const used = new Set(taken.filter(keys => /^Alt\+[A-Z]$/.test(keys)).map(keys => keys.at(-1)));
    const free = letter => /^[A-Z]$/.test(letter || '') && !used.has(letter);
    return names.flatMap(name => {
      const usual = TAB_LETTERS[name.toLowerCase()];
      const letter = free(usual) ? usual : [...name.toUpperCase()].find(free);
      if (!letter) return [];
      used.add(letter);
      return [{ keys: `Alt+${letter}`, does: `${name} tab`, tab: name }];
    });
  }

  const STYLES = `
.bd-keys-button { display: inline-grid; place-items: center; flex: none; width: 30px; height: 28px; margin: 0 4px 0 auto; padding: 0; color: inherit; background: transparent; border: 0; border-radius: 4px; cursor: pointer; }
.bd-keys-button + .bd-share, .bd-keys-button + #pages-share { margin-left: 0; }
.bd-keys-button:hover { background: color-mix(in srgb, currentColor 12%, transparent); }
.bd-keys-button:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
dialog.bd-keys { --k-ink: var(--bd-ink2, var(--pl-ink)); --k-accent: var(--bd-accent2, var(--pl-accent)); box-sizing: border-box; width: min(920px, calc(100vw - 32px)); height: min(680px, calc(100vh - 32px)); max-width: none; max-height: none; padding: 0; overflow: hidden; color: #1f1f24; background: #fff; border: 1px solid #c9c9d1; border-radius: 8px; box-shadow: 0 18px 50px rgb(0 0 0 / 30%); font: 14px/1.4 Inter, system-ui, sans-serif; }
dialog.bd-keys[open] { display: grid; grid-template-rows: auto minmax(0, 1fr); }
dialog.bd-keys::backdrop { background: rgb(0 0 0 / 35%); }
.bd-keys header { display: grid; grid-template-columns: auto minmax(140px, 300px) auto; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 14px 12px 22px; color: #fff; background: var(--bd-fill, var(--pl-fill)); }
.bd-keys h2 { margin: 0; color: inherit; font-size: 18px; font-weight: 600; }
.bd-keys input { box-sizing: border-box; width: 100%; height: 32px; margin: 0; padding: 0 11px; color: #1f1f24; background: #fff; border: 0; border-radius: 4px; font: inherit; }
.bd-keys header button { width: 34px; height: 32px; padding: 0; color: inherit; background: transparent; border: 0; border-radius: 4px; font-size: 20px; line-height: 1; cursor: pointer; }
.bd-keys header button:hover { background: rgb(255 255 255 / 18%); }
.bd-keys :is(input, header button):focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.bd-keys-list { overflow: hidden auto; }
.bd-keys-list > div { columns: 2 300px; column-gap: 34px; padding: 18px 22px 24px; }
.bd-keys section { margin: 0 0 20px; }
.bd-keys h3 { margin: 0 0 5px; color: var(--k-accent); font-size: 15px; font-weight: 600; break-after: avoid; }
.bd-keys dl { margin: 0; }
.bd-keys dl > div { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 31px; border-bottom: 1px solid #e7e7ec; break-inside: avoid; }
.bd-keys dd { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 5px; margin: 0; }
.bd-keys kbd { padding: 2px 7px; color: inherit; background: #f2f2f6; border: 1px solid #d5d5dd; border-radius: 4px; font: 12px/1.5 Inter, system-ui, sans-serif; white-space: nowrap; }
.bd-keys-none { margin: 0; color: #5c5c66; }
html.bd-ribbon-hidden #toolbar { display: none; }
html.bd-keys-dark dialog.bd-keys { color: #f1f1f4; background: #26262b; border-color: #4a4a53; }
html.bd-keys-dark .bd-keys dl > div { border-color: #3c3c44; }
html.bd-keys-dark .bd-keys kbd { background: #35353c; border-color: #50505a; }
html.bd-keys-dark .bd-keys-none { color: #b9b9c3; }
@media (max-width: 640px) { .bd-keys header { grid-template-columns: 1fr auto; padding-left: 14px; } .bd-keys header input { grid-row: 2; grid-column: 1 / -1; } .bd-keys-list > div { padding: 14px; } }`;

  // The lists of shortcuts are in English, so a button is found by its English name in every language.
  const englishOf = part => (window.BrightdeskWindowWords ? window.BrightdeskWindowWords.nameOf(part) : (part.getAttribute('aria-label') || part.textContent).trim());
  const captionOf = button => englishOf((!button.getAttribute('aria-label') && button.querySelector('.bd-caption, .tool-caption')) || button);

  function start({ name, groups, window: own }) {
    const $ = id => document.getElementById(id);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const tabNames = () => [...document.querySelectorAll('.bd-file, #pages-file-button, #ribbon-tabs button')].filter(button => button.getClientRects().length);
    // Alt and a letter stay the same in every language too.
    const nameOf = button => (button.hasAttribute('aria-label') ? button.textContent.trim() : englishOf(button));
    const listed = [...COMMON, ...groups.flatMap(group => group.entries)];
    // Read when a key is pressed, because a window can draw its tabs late or change them.
    const tabs = () =>
      tabKeys(
        [...new Set(tabNames().map(nameOf).filter(Boolean))],
        listed.flatMap(entry => keysOf(entry))
      );
    const buttonsNow = () => [...document.querySelectorAll('#toolbar button, .bd-press button')];
    const find = caption => buttonsNow().find(button => captionOf(button) === caption);

    // Presses the button with this name, opening its ribbon tab first when it is on another one.
    function press(caption) {
      const wanted = [caption].flat();
      const first = () => wanted.map(find).find(Boolean);
      let button = first();
      const before = own.currentTab?.();
      if (!button && own.openTab) {
        for (const tab of own.tabs()) {
          own.openTab(tab);
          button = first();
          if (button) break;
        }
      }
      if (!button) {
        if (own.openTab) own.openTab(before);
        return own.say(`${wanted[0]} cannot be used here`);
      }
      if (button.disabled || button.getAttribute('aria-disabled') === 'true') own.say(`${wanted[0]} cannot be used here`);
      else button.click();
      // A button that opens a menu stays in view so the menu has a place to hang from.
      if (own.openTab && own.currentTab() !== before && !button.hasAttribute('aria-haspopup')) own.openTab(before);
    }

    function movePart(step) {
      const parts = ['.bd-topbar, .topbar', '#ribbon-tabs', '#toolbar', own.work, '.bd-pane:not([hidden])', '.bd-status, .pages-status-bar']
        .map(selector => selector && [...document.querySelectorAll(selector)].find(part => part.getClientRects().length))
        .filter(Boolean);
      const stops = parts
        .map(part =>
          part.matches('[contenteditable="true"]')
            ? part
            : [
                ...part.querySelectorAll(
                  '[aria-selected="true"], .grid-cell.is-active, button:not(:disabled), input, textarea, select, [contenteditable="true"], [tabindex="0"]'
                )
              ].find(item => item.getClientRects().length)
        )
        .filter(Boolean);
      if (!stops.length) return;
      const at = parts.findIndex(part => part.contains(document.activeElement));
      stops[(Math.max(at, step > 0 ? -1 : 0) + step + stops.length) % stops.length].focus();
    }

    function open() {
      if (document.querySelector('dialog.bd-keys')) return;
      const make = (tag, text, className) => {
        const part = document.createElement(tag);
        if (text) part.textContent = text;
        if (className) part.className = className;
        return part;
      };
      // The same test works for every product: is the window itself dark now?
      const shade = getComputedStyle(document.querySelector('#toolbar') || document.body)
        .color.match(/[\d.]+/g)
        .map(Number);
      document.documentElement.classList.toggle('bd-keys-dark', shade[0] + shade[1] + shade[2] > 420);
      const box = make('dialog', '', 'bd-keys');
      box.setAttribute('aria-label', 'Keyboard shortcuts');
      const head = make('header');
      const search = make('input');
      search.type = 'search';
      search.placeholder = 'Find a shortcut';
      search.setAttribute('aria-label', 'Find a shortcut');
      const close = make('button', '×');
      close.type = 'button';
      close.setAttribute('aria-label', 'Close');
      close.addEventListener('click', () => box.close());
      head.append(make('h2', `${name} keyboard shortcuts`), search, close);
      const list = make('div', '', 'bd-keys-list');
      const columns = make('div');
      list.append(columns);
      list.tabIndex = 0;
      list.setAttribute('aria-label', 'Shortcuts');
      const draw = () => {
        const words = search.value.trim().toLowerCase();
        const shown = [...groups, { name: 'Open a tab', entries: tabs() }, { name: 'Everywhere', entries: COMMON }]
          .map(group => ({
            ...group,
            entries: group.entries.filter(entry =>
              `${entry.does} ${keysOf(entry)
                .map(keys => label(keys))
                .join(' ')}`
                .toLowerCase()
                .includes(words)
            )
          }))
          .filter(group => group.entries.length);
        columns.replaceChildren(
          ...shown.map(group => {
            const part = make('section');
            const lines = make('dl');
            group.entries.forEach(entry => {
              const line = make('div');
              const keys = make('dd');
              keys.append(...keysOf(entry).map(one => make('kbd', label(one))));
              line.append(make('dt', entry.does), keys);
              lines.append(line);
            });
            part.append(make('h3', group.name), lines);
            return part;
          })
        );
        if (!shown.length) columns.append(make('p', 'No shortcut has those words', 'bd-keys-none'));
      };
      search.addEventListener('input', draw);
      draw();
      box.append(head, list);
      const last = document.activeElement;
      box.addEventListener('close', () => {
        box.remove();
        last?.focus?.();
      });
      document.body.append(box);
      box.showModal();
      search.focus();
    }

    const common = {
      list: open,
      search: () => document.querySelector('.bd-search, input#pages-command-search, #pages-command-search input')?.focus(),
      ribbon: () => (own.hideRibbon ? own.hideRibbon() : document.documentElement.classList.toggle('bd-ribbon-hidden')),
      saveAs: () => {
        document.querySelector('.bd-file, #pages-file-button')?.click();
        const page = id => document.querySelector(`.bd-file-area button[data-page="${id}"]`);
        (page('saveAs') || page('export'))?.click();
      },
      close: () => window.close(),
      dictate: () => press('Dictate'),
      nextPart: () => movePart(1),
      previousPart: () => movePart(-1)
    };

    window.addEventListener(
      'keydown',
      event => {
        if (event.isComposing || document.querySelector('dialog[open]')) return;
        const filePage = document.querySelector('.bd-file-area');
        if (filePage?.getClientRects().length) return;
        const writing = event.target.matches?.('input, textarea, select, [contenteditable="true"], [contenteditable="true"] *') === true;
        // Undo still works when nothing that can be typed in has the focus.
        if (own.undo && !writing && (matches(event, 'Mod+Z') || matches(event, 'Mod+Y') || matches(event, 'Mod+Shift+Z'))) {
          event.preventDefault();
          if (matches(event, 'Mod+Z')) own.undo();
          else own.redo();
          return;
        }
        const entry = [...listed, ...(event.altKey ? tabs() : [])].find(
          one => !one.builtIn && !(one.notWriting && writing) && keysOf(one).some(keys => matches(event, keys)) && (!one.when || one.when(event))
        );
        if (!entry) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (entry.common) common[entry.common]();
        else if (entry.tab)
          tabNames()
            .find(button => nameOf(button) === entry.tab)
            ?.click();
        else if (entry.press) press(entry.press);
        else void entry.run(event);
      },
      true
    );

    // Each button shows its keys, the way the rest of its hint is shown.
    const named = new Map(listed.filter(entry => entry.press).flatMap(entry => [entry.press].flat().map(caption => [caption, keysOf(entry)[0]])));
    const hint = () =>
      buttonsNow().forEach(button => {
        const keys = named.get(captionOf(button));
        if (!keys || button.hasAttribute('aria-keyshortcuts')) return;
        button.setAttribute('aria-keyshortcuts', label(keys, false).replace('Ctrl', isMac() ? 'Meta' : 'Control'));
        const tip = button.title || captionOf(button);
        // Somebody can leave the keys out of the tips (frame/everyday-options.js). A screen reader still says them.
        button.title = document.documentElement.classList.contains('bd-no-keys-in-tips') ? tip : `${tip} (${label(keys)})`;
      });
    new MutationObserver(hint).observe($('toolbar'), {
      childList: true,
      subtree: true
    });
    hint();

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bd-keys-button';
    button.title = `Keyboard shortcuts (${label('F1')})`;
    button.setAttribute('aria-label', 'Keyboard shortcuts');
    button.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 9.6h.01M9 9.6h.01M12 9.6h.01M15 9.6h.01M18 9.6h.01M6 12.4h.01M9 12.4h.01M12 12.4h.01M15 12.4h.01M18 12.4h.01M8 15.2h8"/></svg>';
    button.addEventListener('click', open);
    document.querySelector('.bd-share, #pages-share').before(button);
    // Writes every tip again, with or without its keys.
    const showKeys = () => {
      buttonsNow().forEach(button => {
        const keys = named.get(captionOf(button));
        if (!keys || !button.hasAttribute('aria-keyshortcuts')) return;
        button.title = button.title.replace(` (${label(keys)})`, '');
        button.removeAttribute('aria-keyshortcuts');
      });
      hint();
    };
    return Object.freeze({ press, open, showKeys });
  }

  // The window is ready when its Share button has been drawn.
  let running = null;
  const showKeys = () => running?.showKeys();
  function begin(choices) {
    const ready = () => document.querySelector('.bd-share, #pages-share') && document.getElementById('toolbar')?.childElementCount;
    document.addEventListener('DOMContentLoaded', () => {
      if (ready()) return void (running = start(choices));
      const watch = new MutationObserver(() => {
        if (!ready()) return;
        watch.disconnect();
        running = start(choices);
      });
      watch.observe(document.body, { childList: true, subtree: true });
    });
  }

  return Object.freeze({ begin, COMMON, tabKeys, parse, matches, label, clashes, start, showKeys });
});
