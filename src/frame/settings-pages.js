// The Options page: every setting in one place, as groups of pages with a picture, and a search over all of them.
// The same file is in every Brightdesk product. What only one product has comes from that product's `settings`:
//   { title, group, drawing, items }, where an item is { caption, about, current, pick }.
// An item with `current` is turned on and off. One without it opens its own window.
// The Ribbon and toolbar page is in frame/ribbon-page.js. It uses the product's `ribbon`.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSettingsPages = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const GROUPS = ['Display', 'Language', 'Document', 'Product'];
  const DRAWINGS = {
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
    look: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
    view: 'M3 5h18v14H3zM3 9h18M8 9v10',
    ribbon: 'M3 8V5h6l1 3h11v9H3zM6 11h3v3H6zM12 11h6M12 14h6',
    languages: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3 4 6 4 9s-1 6-4 9c-3-3-4-6-4-9s1-6 4-9',
    proofing: 'M4 15l4-10 4 10M5.500 11.500h5M13 17l3 3 5-7',
    typing: 'M3 7h18v10H3zM6 10h.010M9 10h.010M12 10h.010M15 10h.010M18 10h.010M8 14h8',
    dictate: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6',
    save: 'M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-6h8v6',
    print: 'M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z',
    review: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h3M4 21l2-2',
    show: 'M3 4h18M5 4v10h14V4M12 14v4M9 21l3-3 3 3',
    shortcuts: 'M3 6h18v12H3zM7 10h.010M12 10h.010M17 10h.010M7 14h10',
    updates: 'M20 12a8 8 0 1 1-2.500-5.800M20 4v4h-4',
    privacy: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4',
    settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4'
  };
  const STYLES = `
html .bd-file-area input[type="search"].bd-settings-find { box-sizing: border-box; display: block; width: min(420px, 100%); height: 34px; padding: 0 12px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 6px; font: inherit; }
.bd-settings-find:focus-visible, .bd-settings-page select:focus-visible { outline: 2px solid var(--fa-accent); outline-offset: 1px; }
.bd-settings-group { max-width: 900px; padding: 4px 0 14px; border-bottom: 1px solid var(--fa-rule); }
.bd-settings-group:last-child { border-bottom: 0; }
.bd-settings-tiles { display: flex; flex-wrap: wrap; gap: 6px; margin-left: -14px; }
.bd-settings-tile { display: grid; justify-items: center; align-content: start; gap: 8px; width: 124px; min-height: 104px; padding: 12px 6px 8px; color: var(--fa-ink); background: none; border: 0; border-radius: 8px; text-align: center; cursor: pointer; }
.bd-settings-tile:hover { background: var(--fa-tint); }
.bd-settings-tile svg { box-sizing: border-box; width: 46px; height: 46px; padding: 9px; color: var(--fa-accent); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 11px; }
.bd-settings-tile span { overflow-wrap: anywhere; font-size: 13px; line-height: 1.3; }
.bd-settings-back { display: inline-flex; align-items: center; gap: 6px; margin: 0 0 14px -8px; padding: 5px 10px 5px 6px; color: var(--fa-accent); background: none; border: 0; border-radius: 6px; cursor: pointer; }
.bd-settings-back:hover { background: var(--fa-tint); }
html .bd-file-area .bd-settings-page select { box-sizing: border-box; min-width: 240px; height: 34px; padding: 0 9px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 6px; font: inherit; }
.bd-settings-page option { color: #1f1f24; background: #fff; }`;

  const plain = words => String(words).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
  // Finds a page by its own name and each setting by its name, in the language on the screen and in English.
  function find(pages, wanted, say = words => words) {
    const words = plain(wanted);
    if (!words) return [];
    const has = (...names) => names.some(name => name && (plain(say(name)).includes(words) || plain(name).includes(words)));
    return pages.flatMap(page => {
      if (has(page.title)) return [{ page, item: null }];
      return (page.items || []).filter(item => has(item.caption, item.about)).map(item => ({ page, item }));
    });
  }
  // The pages in their groups, and no group or page that has nothing in it.
  function grouped(pages) {
    return GROUPS.map(name => ({ name, pages: pages.filter(page => page.group === name) })).filter(group => group.pages.length);
  }
  // Two lists for the same page, such as one of every product and one of this product, come together.
  function together(pages) {
    const made = new Map();
    for (const page of pages) {
      const before = made.get(page.title);
      const items = [...(before?.items || []), ...(page.items || [])];
      made.set(page.title, { ...page, ...before, ...(items.length ? { items } : {}) });
    }
    return [...made.values()]
      .filter(page => page.items?.length || page.pick || page.choose || page.about || page.list)
      .map(page => ({ ...page, group: GROUPS.includes(page.group) ? page.group : 'Document' }));
  }

  // A switch that is already a button on the ribbon. It is read from there and pressed there, so it always does the same.
  function fromRibbon({ openTab, currentTab }, tab, caption) {
    const onTab = work => {
      const before = currentTab();
      openTab(tab);
      const button = [...document.querySelectorAll('#toolbar button')].find(
        one => (one.getAttribute('aria-label') || one.querySelector('.bd-caption, .tool-caption')?.textContent || one.textContent).trim() === caption
      );
      const result = button ? work(button) : undefined;
      openTab(before);
      return result;
    };
    return {
      caption,
      current: () => onTab(button => button.getAttribute('aria-pressed') === 'true') === true,
      pick: () => onTab(button => button.click())
    };
  }

  /* ---------- the window ---------- */
  const RIBBON = 'Ribbon and toolbar';
  function create(product, { make, row, rows, close, open, show, startRule }) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const say = words => window.BrightdeskWindowWords?.say(words) ?? words;
    let opened = null;
    let wanted = '';

    const picture = name => {
      const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      drawing.setAttribute('viewBox', '0 0 24 24');
      drawing.setAttribute('aria-hidden', 'true');
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.setAttribute('d', DRAWINGS[name] || DRAWINGS.settings);
      drawing.append(line);
      return drawing;
    };

    function pages() {
      const autosave = document.querySelector('#bd-autosave, #pages-autosave');
      const languages = window.BrightdeskDictationLanguages;
      const shortcuts = document.querySelector('.bd-keys-button');
      return together(
        [
          startRule && {
            title: 'Start up',
            group: 'Display',
            drawing: 'home',
            items: [
              {
                caption: `Show the Home page when ${product.name} starts`,
                current: () => startRule.isOn(localStorage, product.name),
                pick: () => startRule.set(localStorage, product.name, !startRule.isOn(localStorage, product.name))
              }
            ]
          },
          { title: 'Appearance', group: 'Display', drawing: 'look', items: product.themes.map(theme => ({ ...theme, isOneOf: true })) },
          ...(product.settings || []),
          ribbonPage && { title: RIBBON, group: 'Display', drawing: 'ribbon', list: ribbonPage.draw },
          { title: 'Languages', group: 'Language', drawing: 'languages', about: 'Display and spelling languages', pick: product.languages },
          languages && { title: 'Dictate', group: 'Language', drawing: 'dictate', about: 'Dictation language', choose: () => languages.createPicker(() => {}) },
          autosave && {
            title: 'Save',
            group: 'Document',
            drawing: 'save',
            items: [{ caption: 'AutoSave', current: () => autosave.getAttribute('aria-checked') === 'true', pick: () => autosave.click() }]
          },
          { title: 'Print', group: 'Document', drawing: 'print', pick: () => show('print'), stays: true },
          shortcuts && { title: 'Keyboard shortcuts', group: 'Product', drawing: 'shortcuts', pick: () => shortcuts.click() },
          { title: 'Check for updates', group: 'Product', drawing: 'updates', about: 'Looks for a newer version', pick: product.updates },
          { title: 'Privacy', group: 'Product', drawing: 'privacy', about: 'Your work stays on this computer. There are no accounts, ads or tracking.' }
        ].filter(Boolean)
      );
    }

    const go = title => {
      opened = title;
      wanted = '';
      show('options', true);
      document.querySelector('.bd-settings-back, .bd-settings-find')?.focus();
    };
    const ribbonPage =
      product.ribbon &&
      window.BrightdeskRibbonPage.create(product.ribbon, {
        make,
        redraw: () => show('options', true),
        show(before) {
          open('options');
          before();
          go(RIBBON);
        }
      });
    const start = page => {
      if (!page.pick) return go(page.title);
      if (!page.stays) close();
      return page.pick();
    };
    function line(item, note) {
      if (!item.current)
        return row('settings', item.caption, note || (typeof item.about === 'function' ? item.about() : item.about) || '', () => {
          close();
          item.pick();
        });
      const on = item.current();
      const words = item.isOneOf ? (on ? 'In use' : '') : on ? 'On' : 'Off';
      const button = row(on ? 'ticked' : 'unticked', item.caption, words, () => {
        item.pick();
        const at = [...button.parentElement.children].indexOf(button);
        show('options', true);
        document.querySelectorAll('.bd-file-page .bd-file-row')[at]?.focus();
      });
      button.setAttribute('aria-pressed', String(on));
      return button;
    }

    function onePage(page) {
      const back = make('button', { type: 'button', className: 'bd-settings-back' }, [make('span', { text: '‹' }), make('span', { text: 'Options' })]);
      back.addEventListener('click', () => go(null));
      // A switch that also has its tick in the list of the page is there once. The search still finds it.
      const items = page.items?.filter(item => !item.isInList);
      const body = page.choose
        ? make('label', {}, [make('p', { text: page.about }), page.choose()])
        : items?.length
          ? rows(items.map(item => line(item)))
          : page.about && make('p', { text: page.about });
      return [back, make('h1', { text: page.title }), ...(page.list ? page.list(body) : [body])];
    }

    function allPages() {
      const all = pages();
      const input = make('input', { type: 'search', className: 'bd-settings-find', placeholder: 'Search settings', value: wanted });
      input.setAttribute('aria-label', 'Search settings');
      const results = make('div');
      const draw = () => {
        wanted = input.value;
        if (!wanted.trim()) {
          results.replaceChildren(
            ...grouped(all).map(group =>
              make('section', { className: 'bd-settings-group' }, [
                make('h2', { text: group.name }),
                make(
                  'div',
                  { className: 'bd-settings-tiles' },
                  group.pages.map(page => {
                    const tile = make('button', { type: 'button', className: 'bd-settings-tile' }, [picture(page.drawing), make('span', { text: page.title })]);
                    tile.addEventListener('click', () => start(page));
                    return tile;
                  })
                )
              ])
            )
          );
          return;
        }
        const found = find(all, wanted, say);
        results.replaceChildren(
          make('h2', { text: 'Settings' }),
          found.length
            ? rows(found.map(({ page, item }) => (item ? line(item) : row('settings', page.title, '', () => start(page)))))
            : make('p', { text: 'No settings match that.' })
        );
      };
      input.addEventListener('input', draw);
      draw();
      return [make('h1', { text: 'Options' }), input, results];
    }

    return Object.freeze({
      // Options on the left always begins at all the pages.
      draw(keepsPlace) {
        if (!keepsPlace) {
          opened = null;
          wanted = '';
          ribbonPage?.begin();
        }
        const page = opened && pages().find(one => one.title === opened);
        return make('section', { className: 'bd-file-page bd-settings-page' }, page ? onePage(page) : allPages());
      }
    });
  }

  return Object.freeze({ GROUPS, DRAWINGS, find, grouped, together, fromRibbon, create });
});
