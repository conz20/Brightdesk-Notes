// Adds to the File area's Home page what Word's start screen has: a greeting, a New section that folds away,
// Recent and Favourites with a pin on each document, column headings and a way to all documents.
// It only adds to Home. What Home already shows stays exactly as it is, and in the same place.
(() => {
  'use strict';

  const SVG = 'http://www.w3.org/2000/svg';
  const PATHS = {
    chevron: 'M7 10l5 5 5-5',
    star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z',
    arrow: 'M5 12h14M13 6l6 6-6 6'
  };

  const CSS = `
.bd-home-greeting { margin: -14px 0 18px; color: var(--fa-quiet); font-size: 15px; }
.bd-home-fold { display: inline-flex; align-items: center; gap: 6px; margin: 4px 0 6px; padding: 4px 6px 4px 2px; color: var(--fa-ink); background: none; border: 0; border-radius: 3px; font: inherit; font-size: 17px; cursor: pointer; }
.bd-home-fold:hover { background: var(--fa-tint); }
.bd-home-fold svg { transition: transform 0.15s ease; }
.bd-home-fold[aria-expanded="false"] svg { transform: rotate(-90deg); }
.bd-home-tabs { display: flex; gap: 22px; margin: 26px 0 10px; border-bottom: 1px solid var(--fa-rule); }
.bd-home-tab { margin: 0 0 -1px; padding: 6px 2px 8px; color: var(--fa-quiet); background: none; border: 0; border-bottom: 2px solid transparent; font: inherit; font-size: 15px; cursor: pointer; }
.bd-home-tab[aria-selected="true"] { color: var(--fa-ink); border-bottom-color: var(--fa-accent); }
.bd-home-tab:hover { color: var(--fa-ink); }
.bd-home-columns { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto 36px; gap: 12px; max-width: 640px; box-sizing: border-box; padding: 0 0 6px 12px; color: var(--fa-quiet); font-size: 12px; border-bottom: 1px solid var(--fa-rule); }
.bd-home-columns span:nth-child(3) { justify-self: end; }
.bd-home-item { display: grid; grid-template-columns: minmax(0, 1fr) 36px; align-items: center; border-bottom: 1px solid var(--fa-rule); }
.bd-home-item:hover { background: var(--fa-tint); }
.bd-home-item > .bd-file-row { border-bottom: 0; }
.bd-home-item > .bd-file-row:hover { background: transparent; }
.bd-home-item[hidden] { display: none; }
.bd-home-pin { display: grid; place-items: center; width: 30px; height: 30px; padding: 0; color: var(--fa-quiet); background: none; border: 0; border-radius: 3px; cursor: pointer; opacity: 0; }
.bd-home-item:hover .bd-home-pin, .bd-home-pin:focus-visible, .bd-home-pin[aria-pressed="true"] { opacity: 1; }
.bd-home-pin[aria-pressed="true"] { color: var(--fa-accent); }
.bd-home-pin[aria-pressed="true"] svg path { fill: currentColor; }
.bd-home-pin:hover { background: var(--fa-field); color: var(--fa-ink); }
.bd-home-empty { margin: 14px 0 0 12px; }
.bd-home-more { display: inline-flex; align-items: center; gap: 6px; margin: 14px 0 0 auto; padding: 4px 6px; color: var(--fa-accent); background: none; border: 0; border-radius: 3px; font: inherit; cursor: pointer; }
.bd-home-more:hover { background: var(--fa-tint); }
.bd-home-foot { display: flex; max-width: 640px; }
`;

  const greeting = (date = new Date()) => {
    const hour = date.getHours();
    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  // Storage can be missing or full; Home keeps working, it just forgets.
  const reader = storage => key => {
    try {
      return storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const writer = storage => (key, value) => {
    try {
      storage?.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  };

  function createFavourites(storage, product) {
    const key = `brightdesk:${product}:favourites`;
    const read = reader(storage);
    const write = writer(storage);
    const load = () => {
      try {
        const found = JSON.parse(read(key) || '[]');
        return Array.isArray(found) ? found.filter(id => typeof id === 'string' && id) : [];
      } catch {
        return [];
      }
    };
    const has = id => load().includes(String(id));
    const toggle = id => {
      const name = String(id);
      const now = load();
      const next = now.includes(name) ? now.filter(one => one !== name) : [...now, name];
      write(key, JSON.stringify(next));
      return next.includes(name);
    };
    return Object.freeze({ has, toggle, list: load });
  }

  function createFold(storage, product) {
    const key = `brightdesk:${product}:home-new-folded`;
    const read = reader(storage);
    const write = writer(storage);
    return Object.freeze({ isFolded: () => read(key) === 'true', set: folded => write(key, folded ? 'true' : 'false') });
  }

  const styled = new WeakSet();
  function addStyles(document) {
    if (styled.has(document)) return;
    styled.add(document);
    const sheet = new document.defaultView.CSSStyleSheet();
    sheet.replaceSync(CSS);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  function extend(section, { product, storage, showOpen, now = () => new Date() } = {}) {
    const document = section.ownerDocument;
    addStyles(document);
    const make = (tag, props = {}, children = []) => {
      const element = document.createElement(tag);
      for (const [name, value] of Object.entries(props)) {
        if (name === 'text') element.textContent = value;
        else if (name === 'className') element.className = value;
        else element.setAttribute(name, value);
      }
      element.append(...children.filter(Boolean));
      return element;
    };
    const icon = (drawn, size = 16) => {
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', size);
      svg.setAttribute('height', size);
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', PATHS[drawn]);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.6');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('stroke-linecap', 'round');
      svg.append(path);
      return svg;
    };

    const title = section.querySelector(':scope > h1');
    if (!title) return section;
    const children = [...section.children];
    const recentHeading = children.find(child => child.tagName === 'H2' && child.textContent.trim() === 'Recent');
    const recentList = recentHeading?.nextElementSibling || null;

    // A greeting under the name, as Word's start screen has.
    title.after(make('p', { className: 'bd-home-greeting', text: greeting(now()) }));

    // Everything that starts something new sits under a New heading that folds away, and stays as it was.
    const starters = children.slice(children.indexOf(title) + 1, recentHeading ? children.indexOf(recentHeading) : children.length);
    if (starters.length) {
      const fold = createFold(storage, product);
      const box = make('div', { className: 'bd-home-new', id: `bd-home-new-${Math.random().toString(36).slice(2, 9)}` });
      starters[0].before(box);
      box.append(...starters);
      const header = make('button', { type: 'button', className: 'bd-home-fold', 'aria-controls': box.id }, [icon('chevron', 18), make('span', { text: 'New' })]);
      const apply = folded => {
        box.hidden = folded;
        header.setAttribute('aria-expanded', String(!folded));
      };
      apply(fold.isFolded());
      header.addEventListener('click', () => {
        const folded = !box.hidden;
        fold.set(folded);
        apply(folded);
      });
      box.before(header);
    }

    if (!recentHeading || !recentList) return section;

    // Recent and Favourites, like Word. Recent is the list Home already had.
    const favourites = createFavourites(storage, product);
    const recentTab = make('button', { type: 'button', role: 'tab', className: 'bd-home-tab', 'aria-selected': 'true', text: 'Recent' });
    const favouritesTab = make('button', { type: 'button', role: 'tab', className: 'bd-home-tab', 'aria-selected': 'false', tabindex: '-1', text: 'Favourites' });
    const tabs = make('div', { className: 'bd-home-tabs', role: 'tablist', 'aria-label': 'Documents' }, [recentTab, favouritesTab]);
    recentHeading.replaceWith(tabs);
    recentList.setAttribute('role', 'tabpanel');
    const columns = make('div', { className: 'bd-home-columns', 'aria-hidden': 'true' }, [make('span'), make('span', { text: 'Name' }), make('span', { text: 'Date modified' }), make('span')]);
    recentList.before(columns);
    const empty = make('p', { className: 'bd-home-empty', text: 'Documents you pin with their star are listed here.', hidden: '' });
    recentList.after(empty);

    let showingFavourites = false;
    const items = () => [...recentList.querySelectorAll(':scope > .bd-home-item')];
    const filter = () => {
      let shown = 0;
      for (const item of items()) {
        const keep = !showingFavourites || favourites.has(item.dataset.recentId);
        item.hidden = !keep;
        if (keep) shown += 1;
      }
      const loose = [...recentList.querySelectorAll(':scope > p')];
      for (const note of loose) note.hidden = showingFavourites;
      empty.hidden = !(showingFavourites && shown === 0);
    };
    const choose = favouritesChosen => {
      showingFavourites = favouritesChosen;
      recentTab.setAttribute('aria-selected', String(!favouritesChosen));
      favouritesTab.setAttribute('aria-selected', String(favouritesChosen));
      recentTab.tabIndex = favouritesChosen ? -1 : 0;
      favouritesTab.tabIndex = favouritesChosen ? 0 : -1;
      filter();
    };
    recentTab.addEventListener('click', () => choose(false));
    favouritesTab.addEventListener('click', () => choose(true));
    tabs.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      choose(!showingFavourites);
      (showingFavourites ? favouritesTab : recentTab).focus();
    });

    // Each recent document gets a star that pins it to Favourites. The row itself opens it, as before.
    const pinFor = (id, name) => {
      const pinned = favourites.has(id);
      const pin = make('button', { type: 'button', className: 'bd-home-pin', 'aria-pressed': String(pinned) }, [icon('star', 17)]);
      const label = on => `${on ? 'Remove' : 'Pin'} ${name} ${on ? 'from' : 'to'} Favourites`;
      pin.setAttribute('aria-label', label(pinned));
      pin.title = pinned ? 'Remove from Favourites' : 'Pin to Favourites';
      pin.addEventListener('click', event => {
        event.stopPropagation();
        const on = favourites.toggle(id);
        pin.setAttribute('aria-pressed', String(on));
        pin.setAttribute('aria-label', label(on));
        pin.title = on ? 'Remove from Favourites' : 'Pin to Favourites';
        filter();
      });
      return pin;
    };
    const decorate = () => {
      for (const row of [...recentList.querySelectorAll(':scope > .bd-file-row[data-recent-id]')]) {
        const id = row.dataset.recentId;
        const name = row.querySelector('b')?.textContent?.trim() || 'this document';
        const item = make('div', { className: 'bd-home-item' });
        item.dataset.recentId = id;
        row.before(item);
        item.append(row, pinFor(id, name));
      }
      filter();
    };
    decorate();
    new document.defaultView.MutationObserver(decorate).observe(recentList, { childList: true });

    // A way to every document, where Open already lists them.
    if (typeof showOpen === 'function') {
      const more = make('button', { type: 'button', className: 'bd-home-more' }, [make('span', { text: 'More documents' }), icon('arrow', 16)]);
      more.addEventListener('click', () => showOpen());
      empty.after(make('div', { className: 'bd-home-foot' }, [more]));
    }
    return section;
  }

  const api = Object.freeze({ greeting, createFavourites, createFold, extend });
  if (typeof window !== 'undefined') window.BrightdeskFileHome = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
