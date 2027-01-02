// The Options tab of File: every setting in one place, the same on Windows, macOS and Linux, and in light and dark.
// It opens with every page as a picture, in groups. The same pages are in a list on the left, and a page has headings
// with tick boxes, lists and buttons. The top has Back, Forward, Show all and a search over all the settings.
// A change is seen at once. OK keeps what was changed, and Cancel puts everything back as it was.
// The same file is in every Brightdesk product. What only one product has comes from that product's `settings`:
//   { title, items }, where an item is { caption, about, current, pick, isInList }.
// An item with `current` is turned on and off. One without it opens its own window. PLACES says which page a title is on.
// The ribbon and the toolbar are in frame/ribbon-page.js, which uses the product's `ribbon`.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSettingsPages = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const GROUPS = ['Writing and proofing', 'Saving and printing', 'Personal settings'];
  // `tone` is the colour of its picture.
  const PAGES = [
    { id: 'general', group: 0, title: 'General options', drawing: 'switches', tone: '#6b7280' },
    { id: 'display', group: 0, title: 'Display', drawing: 'view', tone: '#2f6fde' },
    { id: 'ribbon', group: 0, title: 'Customise the ribbon', drawing: 'ribbon', tone: '#4b53d6' },
    { id: 'toolbar', group: 0, title: 'Quick Access Toolbar', drawing: 'toolbar', tone: '#7a45c9' },
    { id: 'proofing', group: 0, title: 'Proofing', drawing: 'proofing', tone: '#b42c86' },
    { id: 'typing', group: 0, title: 'While you type', drawing: 'typing', tone: '#c2410c' },
    { id: 'language', group: 0, title: 'Language', drawing: 'languages', tone: '#0b7f95' },
    { id: 'accessibility', group: 0, title: 'Accessibility', drawing: 'person', tone: '#1668c7' },
    { id: 'save', group: 1, title: 'Save', drawing: 'save', tone: '#6d3fc0' },
    { id: 'print', group: 1, title: 'Print', drawing: 'print', tone: '#52606d' },
    { id: 'changes', group: 1, title: 'Track changes', drawing: 'review', tone: '#c0352b' },
    { id: 'shortcuts', group: 2, title: 'Keyboard shortcuts', drawing: 'shortcuts', tone: '#4a5568' },
    { id: 'macros', group: 2, title: 'Macros', drawing: 'macros', tone: '#a3322a' },
    { id: 'privacy', group: 2, title: 'Privacy', drawing: 'privacy', tone: '#1f6feb' },
    { id: 'updates', group: 2, title: 'Check for updates', drawing: 'updates', tone: '#187a44' },
    { id: 'advanced', group: 2, title: 'Advanced', drawing: 'settings', tone: '#9a5b00' }
  ];
  // The list on the left: the order of Word for Windows, with a line between the parts. Show all has the groups above.
  const LIST = [
    ['general', 'display', 'proofing', 'typing', 'save', 'print', 'changes', 'language', 'accessibility', 'advanced'],
    ['ribbon', 'toolbar', 'shortcuts', 'macros'],
    ['privacy', 'updates']
  ];
  const PLACES = {
    View: 'display',
    'While you type': 'typing',
    'Track changes': 'changes',
    Grammar: 'proofing',
    'Ribbon and toolbar': 'ribbon'
  };
  const DRAWINGS = {
    switches: 'M5 3h14v18H5zM10 7h4v10h-4zM10 12h4',
    typing: 'M4 17l3.500-9 3.500 9M5.300 14h4.400M14 7h7M17.500 7v10M15.500 17h4',
    macros: 'M5 4h14v16H5zM9 9l-2 2.500L9 14M15 9l2 2.500-2 2.500M13 8l-2 7',
    print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
    review: 'M5 4h9l5 5v3M5 4v16h7M14 4v5h5M14 19l6-6 2 2-6 6h-2z',
    shortcuts: 'M3 7h18v11H3zM7 11h.010M12 11h.010M17 11h.010M8 15h8',
    updates: 'M20 12a8 8 0 1 1-2.400-5.700M20 3v5h-5',
    view: 'M3 5h18v14H3zM3 9h18M8 9v10',
    ribbon: 'M3 8V5h6l1 3h11v9H3zM6 11h3v3H6zM12 11h6M12 14h6',
    toolbar: 'M3 5h18v14H3zM3 10h18M6 7.500h.010M9 7.500h.010M12 7.500h.010',
    languages: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3 4 6 4 9s-1 6-4 9c-3-3-4-6-4-9s1-6 4-9',
    proofing: 'M4 15l4-10 4 10M5.500 11.500h5M13 17l3 3 5-7',
    save: 'M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-6h8v6',
    privacy: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4',
    person: 'M12 6.500a1.750 1.750 0 1 0 0-3.500 1.750 1.750 0 0 0 0 3.500M4.500 9l7.500 1.500L19.500 9M12 10.500v4L9 21M12 14.500l3 6.500',
    settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
    back: 'M15 5l-7 7 7 7',
    forward: 'M9 5l7 7-7 7',
    all: 'M5 5h3v3H5zM10.500 5h3v3h-3zM16 5h3v3h-3zM5 10.500h3v3H5zM10.500 10.500h3v3h-3zM16 10.500h3v3h-3zM5 16h3v3H5zM10.500 16h3v3h-3zM16 16h3v3h-3z'
  };
  const STYLES = `
.bd-options { display: grid; grid-template: auto minmax(0, 1fr) auto / 236px minmax(0, 1fr); min-width: 0; min-height: 0; color: var(--fa-ink); background: var(--fa-back); font-size: 13.5px; line-height: 1.4; }
html .bd-options :is(button, input, select) { min-height: 0; margin: 0; font: inherit; box-shadow: none; }
html .bd-options button { color: inherit; background: none; border: 0; border-radius: 6px; cursor: pointer; }
html .bd-options button:disabled { opacity: .38; cursor: default; }
html .bd-options :is(button, input, select, [role="region"]):focus-visible { outline: 2px solid var(--fa-accent); outline-offset: 1px; }
.bd-options svg { flex: none; fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.5; }
.bd-options-top { grid-column: 1 / -1; display: flex; align-items: center; gap: 4px; padding: 14px 20px; border-bottom: 1px solid var(--fa-rule); }
html .bd-options-top button { display: grid; flex: none; place-items: center; width: 32px; height: 32px; padding: 0; }
html .bd-options-top button:is(:hover, [aria-pressed="true"]):not(:disabled) { background: var(--fa-tint); }
.bd-options-top button svg { width: 20px; height: 20px; }
.bd-options-top button.is-all svg { fill: currentColor; stroke: none; }
.bd-options:dir(rtl) .bd-options-top :is(.is-back, .is-forward) svg { transform: scaleX(-1); }
.bd-options h1 { flex: 1 1 0; min-width: 0; margin: 0 10px; overflow: hidden; color: var(--fa-ink); font-size: 22px; font-weight: 400; text-overflow: ellipsis; white-space: nowrap; }
html .bd-options input[type="search"] { box-sizing: border-box; flex: 0 1 260px; width: 100%; min-width: 90px; height: 32px; padding: 0 11px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 6px; }
.bd-options-list { min-height: 0; padding: 10px 8px; overflow-y: auto; border-inline-end: 1px solid var(--fa-rule); }
html .bd-options-list button { display: flex; align-items: center; gap: 11px; width: 100%; min-height: 36px; padding: 5px 10px; text-align: start; }
html .bd-options-list button:hover { background: var(--fa-tint); }
html .bd-options-list button[aria-current="page"] { background: var(--fa-tint); box-shadow: inset 3px 0 0 var(--fa-accent); font-weight: 600; }
html .bd-options-list button[aria-current="page"]:dir(rtl) { box-shadow: inset -3px 0 0 var(--fa-accent); }
.bd-options-list div + div { margin-top: 9px; padding-top: 9px; border-top: 1px solid var(--fa-rule); }
.bd-options-picture { display: grid; flex: none; place-items: center; color: #fff; background: var(--tone); border-radius: 24%; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .16); }
.bd-options-list .bd-options-picture { width: 24px; height: 24px; }
.bd-options-list .bd-options-picture svg { width: 16px; height: 16px; }
.bd-options-page { min-width: 0; min-height: 0; padding: 22px 30px 30px; overflow: auto; outline: 0; }
.bd-options-head { display: flex; align-items: center; gap: 13px; margin: 0 0 18px; }
.bd-options-head .bd-options-picture { width: 44px; height: 44px; }
.bd-options-head .bd-options-picture svg { width: 27px; height: 27px; }
.bd-options-page > * { max-width: 860px; }
.bd-options-head h2 { margin: 0; color: var(--fa-ink); font-size: 19px; font-weight: 400; }
.bd-options h3 { margin: 22px 0 10px; padding: 0 0 7px; color: var(--fa-ink); border-bottom: 1px solid var(--fa-rule); font-size: 13.5px; font-weight: 600; }
.bd-options p { max-width: 560px; margin: 0 0 10px; padding-inline-start: 12px; color: var(--fa-quiet); }
.bd-options-tick { display: flex; align-items: center; gap: 10px; width: fit-content; max-width: 100%; min-height: 32px; margin: 0; padding: 0 12px; cursor: pointer; }
html .bd-options-tick input[type="checkbox"] { flex: none; width: 17px; height: 17px; margin: 0; padding: 0; accent-color: var(--fa-accent); }
.bd-options-choice { padding: 3px 12px; }
.bd-options-looks { max-width: 620px; margin: 0 0 10px; }
.bd-options-look { display: flex; align-items: center; gap: 15px; min-height: 66px; margin: 0; padding: 0 12px; border-bottom: 1px solid var(--fa-rule); cursor: pointer; }
.bd-options-look:hover { background: var(--fa-tint); }
html .bd-options-look input[type="radio"] { flex: none; width: 17px; height: 17px; margin: 0; padding: 0; accent-color: var(--fa-accent); }
.bd-options-look b { display: block; font-weight: 400; }
.bd-options-look small { display: block; color: var(--fa-quiet); font-size: 12.5px; }
.bd-options-look small[hidden] { display: none; }
.bd-options-preview { --page: #fff; --edge: #b9b9c3; --line: #c9c9d2; position: relative; flex: none; width: 62px; height: 42px; overflow: hidden; background: var(--page); border: 1px solid var(--edge); border-radius: 6px; }
.bd-options-preview::before { content: ""; position: absolute; inset: 0 0 auto; height: 9px; background: var(--fa-fill); }
.bd-options-preview i { position: absolute; left: 8px; right: 8px; top: 18px; height: 3px; background: var(--line); border-radius: 2px; }
.bd-options-preview i + i { right: 22px; top: 27px; }
.bd-options-preview.is-dark { --page: #26262b; --edge: #6e6e79; --line: #7d7d88; }
.bd-options-preview.is-system { --page: linear-gradient(115deg, #fff 50%, #26262b 50%); --line: #96969f; }
html .bd-options select { box-sizing: border-box; min-width: 240px; max-width: 100%; height: 34px; padding: 0 9px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 6px; }
.bd-options option { color: #1f1f24; background: #fff; }
.bd-options-named { display: grid; grid-template-columns: minmax(150px, 260px) minmax(0, 300px); align-items: center; gap: 4px 14px; min-height: 38px; margin: 0; padding: 0 12px; }
html .bd-options .bd-options-named :is(select, input) { width: 100%; min-width: 0; }
html .bd-options input[type="text"] { box-sizing: border-box; height: 34px; padding: 0 10px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 6px; }
.bd-options-more { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; margin: 6px 12px; }
.bd-options-more small { color: var(--fa-quiet); font-size: 12.5px; }
html .bd-options :is(.bd-options-more, .bd-options-foot) button { min-width: 92px; min-height: 32px; padding: 5px 15px; background: var(--fa-field); border: 1px solid var(--fa-rule); }
html .bd-options :is(.bd-options-more, .bd-options-foot) button:hover { background: var(--fa-tint); border-color: var(--fa-accent); }
.bd-options-all section { padding: 0 0 12px; }
.bd-options-all section + section { border-top: 1px solid var(--fa-rule); }
.bd-options-all h2 { margin: 16px 0 8px; color: var(--fa-ink); font-size: 15px; font-weight: 600; }
.bd-options-tiles { display: flex; flex-wrap: wrap; gap: 4px 6px; }
html .bd-options-tiles button { display: grid; justify-items: center; align-content: start; gap: 9px; width: 112px; min-height: 104px; padding: 12px 6px 8px; text-align: center; }
html .bd-options-tiles button:hover { background: var(--fa-tint); }
.bd-options-tiles .bd-options-picture { width: 48px; height: 48px; }
.bd-options-tiles .bd-options-picture svg { width: 30px; height: 30px; }
.bd-options-tiles button > span:last-child { overflow-wrap: anywhere; line-height: 1.3; }
.bd-options-foot { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 10px; padding: 12px 16px; border-top: 1px solid var(--fa-rule); }
html .bd-options .bd-options-foot .is-main { color: #fff; background: var(--fa-fill); border-color: transparent; }
html .bd-options .bd-options-foot .is-main:hover { background: var(--fa-fill); filter: brightness(1.12); }
.bd-options .bd-ribbon-tree { max-width: none; margin-top: 10px; }
@media (max-width: 900px) { .bd-options { grid-template-columns: 168px minmax(0, 1fr); } .bd-options-page { padding: 14px 14px 20px; } html .bd-options select { min-width: 0; } }`;

  const plain = words => String(words).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();

  // The pages that have something in them, with their sections. Two sections with one title on a page come together.
  function arrange(sections) {
    return PAGES.map(page => ({
      ...page,
      sections: sections
        .filter(section => section.page === page.id)
        .reduce((made, section) => {
          const before = made.find(one => one.title === section.title && one.items && section.items);
          if (!before) return [...made, section];
          return made.map(one => (one === before ? { ...one, items: [...one.items, ...section.items] } : one));
        }, [])
    })).filter(page => page.sections.length);
  }
  const listed = pages => LIST.map(ids => ids.flatMap(id => pages.filter(page => page.id === id))).filter(part => part.length);
  const choicesOf = items => ({ oneOf: items.filter(item => item.isOneOf), others: items.filter(item => !item.isOneOf) });
  const grouped = pages => GROUPS.map((name, at) => ({ name, pages: pages.filter(page => page.group === at) })).filter(group => group.pages.length);
  // Where a product's own setting is.
  const placeOf = ({ title, page }) => page || PLACES[title] || 'advanced';

  // What has these words in its name, in the language on the screen or in English. A page or section that has them comes whole.
  function find(pages, wanted, say = words => words) {
    const words = plain(wanted);
    if (!words) return [];
    const has = (...names) => names.some(name => typeof name === 'string' && name && (plain(say(name)).includes(words) || plain(name).includes(words)));
    return pages.flatMap(page => {
      if (has(page.title)) return [{ page, sections: null }];
      const sections = page.sections.flatMap(section => {
        if (has(section.title, section.about)) return [section];
        const items = (section.items || []).filter(item => has(item.caption, item.about));
        return items.length ? [{ ...section, items }] : [];
      });
      return sections.length ? [{ page, sections }] : [];
    });
  }

  // Remembers how everything is now. What it gives back puts all of it back, and touches nothing that is still the same.
  function remember(items) {
    const were = items.filter(item => item.current).map(item => ({ item, was: Boolean(item.current()) }));
    const values = items.filter(item => item.value).map(item => ({ item, was: item.value() }));
    return () => {
      for (const { item, was } of values) if (item.value() !== was) item.set(was);
      for (const { item, was } of were) if (Boolean(item.current()) !== was && (was || !item.isOneOf)) item.pick();
    };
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

  /* ---------- the tab ---------- */
  // `show` opens a tab of File.
  function create(product, { make, close: closeFile, show, startRule }) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const say = words => window.BrightdeskWindowWords?.say(words) ?? words;
    const ALL = 'all';
    let element = null;
    let parts = null;
    let putBack = null;
    // The pages that were looked at, for Back and Forward.
    let seen = [];
    let at = 0;

    const picture = name => {
      const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      drawing.setAttribute('viewBox', '0 0 24 24');
      drawing.setAttribute('aria-hidden', 'true');
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.setAttribute('d', DRAWINGS[name] || DRAWINGS.settings);
      drawing.append(line);
      return drawing;
    };
    const button = (text, action, { drawing, className = '', label } = {}) => {
      const made = make('button', { type: 'button', className }, [drawing, text && make('span', { text })]);
      if (label) {
        made.setAttribute('aria-label', label);
        made.title = label;
      }
      made.addEventListener('click', action);
      return made;
    };
    const coloured = ({ drawing, tone }) => {
      const made = make('span', { className: 'bd-options-picture' }, [picture(drawing)]);
      made.style.setProperty('--tone', tone);
      return made;
    };
    // Something with a window of its own. What was changed so far is kept.
    const leave = action => () => {
      finish(true);
      closeFile();
      action();
    };

    const ribbonPage =
      product.ribbon &&
      window.BrightdeskRibbonPage.create(product.ribbon, {
        make,
        redraw: () => fill(true),
        leave: action => leave(action)(),
        show() {
          show('options');
          go('toolbar');
        }
      });

    function pages() {
      const autosave = document.querySelector('#bd-autosave, #pages-autosave');
      const languages = window.BrightdeskDictationLanguages;
      const shortcuts = document.querySelector('.bd-keys-button');
      const bar = window.BrightdeskStatusMenu?.settings?.() || [];
      const macros = window.BrightdeskMacros;
      return arrange(
        [
          startRule && {
            page: 'general',
            title: 'Start up',
            items: [
              {
                caption: `Show the Home page when ${product.name} starts`,
                current: () => startRule.isOn(localStorage, product.name),
                pick: () => startRule.set(localStorage, product.name, !startRule.isOn(localStorage, product.name))
              }
            ]
          },
          {
            page: 'general',
            title: 'Appearance',
            items: product.themes.map((theme, at) => ({ ...theme, look: ['light', 'dark', 'system'][at], isOneOf: true }))
          },
          ...window.BrightdeskEverydayOptions.sections(),
          ...(product.settings || []).map(section => ({
            ...section,
            page: placeOf(section)
          })),
          bar.length && {
            page: 'display',
            title: 'Customise status bar',
            items: bar
          },
          autosave && {
            page: 'save',
            title: 'Document',
            items: [
              {
                caption: 'AutoSave',
                current: () => autosave.getAttribute('aria-checked') === 'true',
                pick: () => autosave.click()
              }
            ]
          },
          {
            page: 'print',
            title: '',
            items: [{ caption: 'Print', stays: true, pick: () => show('print') }]
          },
          {
            page: 'language',
            title: 'Languages',
            items: [
              {
                caption: 'Languages',
                about: 'Display and spelling languages',
                pick: product.languages
              }
            ]
          },
          languages && {
            page: 'language',
            title: 'Dictation language',
            choose: () => languages.createPicker(() => {})
          },
          shortcuts && {
            page: 'shortcuts',
            title: '',
            items: [{ caption: 'Keyboard shortcuts', pick: () => shortcuts.click() }]
          },
          {
            page: 'updates',
            title: '',
            items: [
              {
                caption: 'Check for updates',
                about: 'Looks for a newer version',
                pick: product.updates
              }
            ]
          },
          ribbonPage && { page: 'ribbon', title: '', list: ribbonPage.ribbon },
          // The tick of the Developer tab is here as well, as its buttons record and run macros.
          macros && {
            page: 'macros',
            title: '',
            items: (product.settings || []).flatMap(section => (section.items || []).filter(item => item.isInList)).map(item => ({ ...item, isInList: false }))
          },
          macros && { page: 'macros', title: 'Macros', list: () => [macros.list({ leave: action => leave(action)() })] },
          ribbonPage && {
            page: 'toolbar',
            title: '',
            list: ribbonPage.toolbar
          },
          {
            page: 'privacy',
            title: '',
            about: 'Your work stays on this computer. There are no accounts, ads or tracking.'
          }
        ].filter(Boolean)
      );
    }

    function tick(item) {
      const box = make('input', { type: 'checkbox', checked: item.current() });
      box.addEventListener('change', () => {
        item.pick();
        // What the product says is what is shown, so a choice that could not be made is never ticked.
        box.checked = item.current();
      });
      return make('label', { className: 'bd-options-tick' }, [box, make('span', { text: item.caption })]);
    }
    // Light, Dark and the setting of the computer: a row for each one with a small picture of it.
    function choice(items, title) {
      const lines = items.map(item => {
        const radio = make('input', { type: 'radio', name: 'bd-options-look', value: item.caption });
        const use = make('small', { text: 'In use' });
        radio.addEventListener('change', () => {
          item.pick();
          show();
        });
        const picture = make('span', { className: `bd-options-preview is-${item.look}` }, [make('i'), make('i')]);
        picture.setAttribute('aria-hidden', 'true');
        return {
          item,
          radio,
          use,
          line: make('label', { className: 'bd-options-look' }, [radio, picture, make('span', {}, [make('b', { text: item.caption }), use])])
        };
      });
      const show = () =>
        lines.forEach(({ item, radio, use }) => {
          radio.checked = item.current();
          use.hidden = !radio.checked;
        });
      show();
      const group = make(
        'div',
        { className: 'bd-options-looks' },
        lines.map(({ line }) => line)
      );
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', title);
      return group;
    }
    // A name with a list or a field behind it. What the product keeps is what is shown.
    function named(item) {
      const field = item.options
        ? make(
            'select',
            {},
            item.options.map(([value, text]) => make('option', { value, text, selected: value === item.value() }))
          )
        : make('input', { type: 'text', value: item.value(), maxLength: 80 });
      if (!item.options) field.dataset.ownWords = '';
      field.addEventListener('change', () => {
        item.set(field.value);
        field.value = item.value();
      });
      return make('label', { className: 'bd-options-named' }, [make('span', { text: item.caption }), field]);
    }
    const more = item =>
      make('div', { className: 'bd-options-more' }, [
        button(item.caption, item.stays ? item.pick : leave(item.pick)),
        make('small', {
          text: (typeof item.about === 'function' ? item.about() : item.about) || ''
        })
      ]);
    function drawSection({ title: name, about, items = [], choose, list }, { title: pageName } = {}) {
      // The name of the page is not said again under it.
      const title = name === pageName ? '' : name;
      // A switch that also has its tick in a list of its page is there once. The search still finds it.
      const shown = wanted ? items : items.filter(item => !item.isInList);
      const { oneOf, others } = choicesOf(shown);
      const inside = [
        about && make('p', { text: about }),
        oneOf.length && choice(oneOf, title),
        ...others.map(item => (item.value ? named(item) : item.current ? tick(item) : more(item))),
        choose && make('div', { className: 'bd-options-choice' }, [choose()]),
        ...(list ? list() : [])
      ].filter(Boolean);
      if (!inside.length) return null;
      const section = make('section', {}, [title && make('h3', { text: title }), ...inside]);
      if (title) section.setAttribute('aria-label', title);
      const picker = choose && section.querySelector('select');
      if (picker && !picker.hasAttribute('aria-label')) picker.setAttribute('aria-label', title);
      return section;
    }
    const head = page => make('div', { className: 'bd-options-head' }, [coloured(page), make('h2', { text: page.title })]);

    let wanted = '';
    function drawFound(all) {
      const found = find(all, wanted, say);
      if (!found.length) return [make('p', { text: 'No settings match that.' })];
      return found.flatMap(({ page, sections }) => [
        make('div', { className: 'bd-options-more' }, [button(page.title, () => go(page.id))]),
        ...(sections || []).map(section => drawSection(section, page))
      ]);
    }
    // Every page as a picture, in groups.
    const drawAll = all => [
      make(
        'div',
        { className: 'bd-options-all' },
        grouped(all).map(({ name, pages: inside }) =>
          make('section', {}, [
            make('h2', { text: name }),
            make(
              'div',
              { className: 'bd-options-tiles' },
              inside.map(page => button(page.title, () => go(page.id), { drawing: coloured(page) }))
            )
          ])
        )
      )
    ];
    function fill(keepsPlace = false) {
      const all = pages();
      const page = all.find(one => one.id === seen[at]);
      const top = parts.page.scrollTop;
      for (const line of parts.list.querySelectorAll('button')) {
        if (!wanted && line.dataset.page === page?.id) line.setAttribute('aria-current', 'page');
        else line.removeAttribute('aria-current');
      }
      parts.back.disabled = at === 0;
      parts.forward.disabled = at >= seen.length - 1;
      parts.all.setAttribute('aria-pressed', String(!wanted && seen[at] === ALL));
      parts.page.setAttribute('aria-label', wanted ? 'Settings' : page?.title || 'Show all');
      parts.page.replaceChildren(
        ...(wanted ? drawFound(all) : page ? [head(page), ...page.sections.map(section => drawSection(section, page)).filter(Boolean)] : drawAll(all))
      );
      parts.page.scrollTop = keepsPlace ? top : 0;
    }
    function go(id) {
      if (seen[at] !== id) {
        seen = [...seen.slice(0, at + 1), id];
        at = seen.length - 1;
      }
      wanted = '';
      parts.find.value = '';
      fill();
    }
    const step = by => () => {
      at += by;
      wanted = '';
      parts.find.value = '';
      fill();
      // A button that has just been turned off cannot keep the cursor.
      if (document.activeElement === document.body) parts.page.focus();
    };

    function build() {
      const title = make('h1', { text: 'Options', id: 'bd-options-title' });
      const search = make('input', {
        type: 'search',
        placeholder: 'Search settings'
      });
      search.setAttribute('aria-label', 'Search settings');
      search.addEventListener('input', () => {
        wanted = search.value.trim();
        fill();
      });
      parts = {
        back: button('', step(-1), {
          drawing: picture('back'),
          className: 'is-back',
          label: 'Back'
        }),
        forward: button('', step(1), {
          drawing: picture('forward'),
          className: 'is-forward',
          label: 'Forward'
        }),
        all: button('', () => go(ALL), {
          drawing: picture('all'),
          className: 'is-all',
          label: 'Show all'
        }),
        find: search,
        list: make('nav', { className: 'bd-options-list' }),
        page: make('div', { className: 'bd-options-page', tabIndex: -1 })
      };
      parts.page.setAttribute('role', 'region');
      parts.list.setAttribute('aria-label', 'Options');
      parts.list.append(
        ...listed(pages()).map(inside =>
          make(
            'div',
            {},
            inside.map(page => {
              const line = button(page.title, () => go(page.id), { drawing: coloured(page) });
              line.dataset.page = page.id;
              return line;
            })
          )
        )
      );
      parts.list.addEventListener('keydown', event => {
        const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!by) return;
        event.preventDefault();
        const lines = [...parts.list.querySelectorAll('button')];
        const next = lines[lines.indexOf(document.activeElement) + by];
        next?.focus();
        next?.click();
      });
      // OK keeps the changes and goes back to the work. Cancel puts everything back first.
      const end = keeps => () => {
        finish(keeps);
        closeFile();
      };
      return make('section', { className: 'bd-options' }, [
        make('div', { className: 'bd-options-top' }, [parts.back, parts.forward, parts.all, title, search]),
        parts.list,
        parts.page,
        make('div', { className: 'bd-options-foot' }, [button('OK', end(true), { className: 'is-main' }), button('Cancel', end(false))])
      ]);
    }

    // Another tab, or the work itself, keeps what was changed.
    function finish(keeps = true) {
      if (!element) return;
      if (!keeps) putBack();
      element = null;
    }
    // The tab, from the start: every page as a picture.
    function draw() {
      const items = pages().flatMap(page => page.sections.flatMap(section => section.items || []));
      const settings = remember(items);
      const ribbon = ribbonPage?.remember();
      putBack = () => {
        settings();
        ribbon?.();
      };
      seen = [ALL];
      at = 0;
      wanted = '';
      element = build();
      fill();
      return element;
    }
    return Object.freeze({ draw, finish });
  }

  return Object.freeze({
    GROUPS,
    PAGES,
    LIST,
    DRAWINGS,
    listed,
    choicesOf,
    arrange,
    grouped,
    placeOf,
    find,
    remember,
    fromRibbon,
    create
  });
});
