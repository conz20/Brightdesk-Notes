// Two pages of the Options tab, each with two lists (frame/two-lists.js):
//   Customise the ribbon: which tabs are shown, and tabs and groups of your own where the product has them.
//   Quick Access Toolbar: the small buttons in the title bar or below the ribbon, and their order.
// The choices are kept on this computer and are checked every time they are read back.
// The same file is in every Brightdesk product. A product gives it `ribbon`:
//   { id, tabs, currentTab, openTab, quick, optional, rules }
//   optional: a tab that is off until somebody turns it on (frame/developer-tab.js).
//   rules: { all, canHide, isShown, setShown }, for a product that keeps its own list of hidden tabs.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskRibbonPage = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const ALWAYS = 'home';
  // Tabs that come and go with what is selected.
  const PASSING = ['shape', 'table'];
  const FIXED = ['Save', 'Undo', 'Redo'];
  const MOST = 20;
  const STYLES = `
#ribbon-tabs [hidden], .bd-quick [hidden], .pages-quick-access [hidden] { display: none !important; }
:is(.bd-quick, .pages-quick-access) { min-width: 0; flex-shrink: 1; }
.bd-quick-own { display: flex; flex: 0 1 auto; flex-wrap: wrap; min-width: 0; height: 28px; overflow: hidden; }
.bd-quick-own svg, .bd-quick-more svg { width: 17px !important; height: 17px !important; }
.bd-quick-more { flex: 0 0 28px; }
.bd-quick-more svg { fill: currentColor; stroke: none; }
.bd-quick-row { flex: none; display: flex; align-items: center; min-height: 32px; padding: 1px 8px; color: var(--bd-ink2, var(--pl-ink)); background: var(--bd-ribbon, var(--pl-ribbon)); border-bottom: 1px solid var(--bd-rule, var(--pl-line)); }
.bd-quick-row button { display: grid; place-items: center; width: 28px; height: 28px; min-height: 0; padding: 0; color: inherit !important; background: none; border: 0; border-radius: 4px; }
.bd-quick-row button:hover { background: var(--bd-tint, var(--pl-tint)) !important; }
.bd-quick-row button:disabled { opacity: .45; }`;

  const parsed = raw => {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };
  const list = value => (Array.isArray(value) ? [...new Set(value)] : []);
  const isCaption = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 80;
  // { items, isBelow }: the buttons in their order. Older choices named what was left out and what was added.
  function readToolbar(raw) {
    const saved = parsed(raw);
    const items = Array.isArray(saved?.items) ? list(saved.items) : [...FIXED.filter(name => !list(saved?.off).includes(name)), ...list(saved?.added)];
    return { items: [...new Set(items)].filter(isCaption).slice(0, MOST), isBelow: saved?.isBelow === true };
  }
  const readHidden = (raw, ids) => new Set(list(parsed(raw)).filter(id => ids.includes(id) && id !== ALWAYS));

  const load = key => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const save = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // The choice still holds until the window closes.
    }
  };

  // `redraw` draws the page again. `show` opens the window at the toolbar.
  function create(ribbon, { make, redraw, show, leave }) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const { create: createTree, read, tabLine, drawing, pictureOf, buttonNamed, oneColour, groupLines } = window.BrightdeskRibbonTree;
    const say = words => window.BrightdeskWindowWords?.say(words) ?? words;
    const { optional } = ribbon;
    const OPTIONAL = window.BrightdeskDeveloperTab;
    const hiddenKey = `brightdesk-${ribbon.id}-hidden-tabs`;
    const toolbarKey = `brightdesk-${ribbon.id}-quick-toolbar`;

    /* ---------- tabs that are shown or hidden ---------- */
    const hidden = ribbon.rules
      ? new Set()
      : readHidden(
          load(hiddenKey),
          ribbon.tabs().map(([id]) => id)
        );
    const all = () => {
      if (ribbon.rules) return ribbon.rules.all();
      const tabs = ribbon.tabs();
      if (!optional || optional.isOn()) return tabs;
      const help = tabs.findIndex(([id]) => id === 'help');
      return tabs.toSpliced(help < 0 ? tabs.length : help, 0, [OPTIONAL.ID, OPTIONAL.NAME]);
    };
    const isOptional = id => Boolean(optional) && id === OPTIONAL.ID;
    const isShown = id => (ribbon.rules ? ribbon.rules.isShown(id) : isOptional(id) ? optional.isOn() : !hidden.has(id));
    const canHide = id => (ribbon.rules ? ribbon.rules.canHide(id) : id !== ALWAYS && !PASSING.includes(id));
    function setShown(id, on) {
      if (ribbon.rules) return ribbon.rules.setShown(id, on);
      if (isOptional(id)) return optional.set(on);
      if (on) hidden.delete(id);
      else hidden.add(id);
      save(hiddenKey, [...hidden]);
      // Opening a tab draws the row of tabs again.
      ribbon.openTab(!on && ribbon.currentTab() === id ? ALWAYS : ribbon.currentTab());
      hideTabs();
    }
    // The product draws its tabs, in the order that it gives them. A hidden one is taken out of sight before it is painted.
    function hideTabs() {
      const buttons = [...document.querySelectorAll('#ribbon-tabs [role="tab"]')];
      const tabs = ribbon.tabs();
      if (buttons.length !== tabs.length) return;
      buttons.forEach((button, at) => {
        button.hidden = hidden.has(tabs[at][0]);
      });
    }
    if (!ribbon.rules) {
      new MutationObserver(hideTabs).observe(document.getElementById('ribbon-tabs'), { childList: true });
      hideTabs();
    }

    /* ---------- the small buttons in the title bar ---------- */
    let toolbar = readToolbar(load(toolbarKey));
    const quick = document.querySelector(ribbon.quick || '.bd-quick');
    const fixedButtons = [...quick.querySelectorAll('button')].slice(0, FIXED.length);
    const own = make('span', { className: 'bd-quick-own' });
    const fixedPictures = new Map(fixedButtons.map((button, at) => [FIXED[at], pictureOf(button)]));
    // Where the toolbar is when it is below the ribbon, and where it came from.
    const row = make('div', { className: 'bd-quick-row' });
    const home = document.createComment('toolbar');
    const reader = { ...ribbon, tabs: all };
    // Presses the real button on the ribbon, so it always does the same. Its tab is opened for a moment if it has to be.
    function press(caption) {
      const before = ribbon.currentTab();
      for (const id of [before, ...all().map(([one]) => one)]) {
        if (id !== ribbon.currentTab()) ribbon.openTab(id);
        const button = buttonNamed(caption);
        if (!button) continue;
        button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        button.click();
        // A button that opens a menu stays in view, so the menu has a place to hang from.
        if (ribbon.currentTab() !== before && !button.matches('[aria-haspopup], .has-menu')) ribbon.openTab(before);
        return;
      }
      ribbon.openTab(before);
    }
    const quickButton = (caption, className, picture, action) => {
      const button = make(
        'button',
        {
          type: 'button',
          title: caption,
          className: `${fixedButtons[0]?.className || ''} ${className}`.trim()
        },
        [picture]
      );
      button.setAttribute('aria-label', caption);
      // The cursor stays in the work.
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', action);
      return button;
    };
    const picturesIn = tabs => {
      const found = new Map();
      for (const { caption, picture } of tabs.flatMap(tab => tab.groups.flatMap(group => group.commands))) if (!found.has(caption)) found.set(caption, picture);
      return found;
    };
    const pictureFor = (caption, pictures) => {
      const fixed = fixedPictures.get(caption);
      return oneColour((fixed || pictures.get(caption) || drawing('button')).cloneNode(true));
    };
    function drawToolbar(pictures) {
      // Save, Undo and Redo are the buttons of the window itself. One that is left out waits out of sight.
      fixedButtons.forEach((button, at) => {
        button.hidden = !toolbar.items.includes(FIXED[at]);
        if (button.hidden) quick.prepend(button);
      });
      own.replaceChildren(
        ...toolbar.items.map(caption => {
          const fixed = fixedButtons[FIXED.indexOf(caption)];
          return fixed || quickButton(caption, 'bd-quick-command', pictureFor(caption, pictures), () => press(caption));
        })
      );
      if (toolbar.isBelow === quick.parentElement.matches('.bd-quick-row')) return;
      if (toolbar.isBelow) {
        quick.before(home);
        row.append(quick);
        // Some products have the ribbon in one row with File and Share. The toolbar goes below that whole row.
        let ribbonRow = document.getElementById('toolbar');
        while (/^flex row/.test(`${getComputedStyle(ribbonRow.parentElement).display} ${getComputedStyle(ribbonRow.parentElement).flexDirection}`))
          ribbonRow = ribbonRow.parentElement;
        ribbonRow.after(row);
      } else {
        home.replaceWith(quick);
        row.remove();
      }
    }
    const keepToolbar = (next, pictures) => {
      toolbar = next;
      save(toolbarKey, toolbar);
      drawToolbar(pictures);
    };
    quick.append(own, quickButton('Quick Access Toolbar', 'bd-quick-more', drawing('more'), show));
    drawToolbar(new Map());
    // The pictures come from the ribbon, so they wait until it has been drawn.
    if (toolbar.items.some(caption => !FIXED.includes(caption))) {
      const bar = document.getElementById('toolbar');
      const watch = new MutationObserver(() => {
        if (!bar.childElementCount) return;
        watch.disconnect();
        drawToolbar(picturesIn(read(reader)));
      });
      watch.observe(bar, { childList: true });
    }

    /* ---------- the page ---------- */
    const openLines = new Set();
    function ribbonPart() {
      if (ribbon.editor) return [ribbon.editor({ make, leave })];
      const tabs = read(reader);
      if (tabs.length === 1) openLines.add(tabs[0].id);
      const tree = createTree({
        label: 'Ribbon',
        open: openLines,
        tick(item, on) {
          setShown(item.key, on);
          redraw();
          document.querySelector(`.bd-ribbon-tree [data-key="${CSS.escape(item.key)}"]`)?.focus();
        }
      });
      tree.draw(
        tabs.map(tab => ({
          ...tabLine(tab),
          ...(tabs.length > 1 ? { tick: { isOn: isShown(tab.id), isFixed: !canHide(tab.id) } } : {})
        }))
      );
      return [tree.element];
    }
    function toolbarPart() {
      const tabs = read(reader);
      const pictures = picturesIn(tabs);
      const right = createTree({ label: 'Quick Access Toolbar', choose: () => lists.update() });
      const chosen = () => right.chosen()?.caption;
      const place = () => toolbar.items.indexOf(chosen());
      const change = (items, at) => {
        keepToolbar({ ...toolbar, items }, pictures);
        draw(at);
      };
      const draw = at => {
        right.draw(toolbar.items.map(caption => ({ key: caption, name: caption, caption, picture: pictureFor(caption, pictures) })));
        if (at) right.choose(at);
        lists.update();
      };
      const below = make('input', { type: 'checkbox', checked: toolbar.isBelow });
      below.addEventListener('change', () => keepToolbar({ ...toolbar, isBelow: below.checked }, pictures));
      const where = make('select', {}, [make('option', { text: 'For all documents' })]);
      const lists = window.BrightdeskTwoLists.create({
        make,
        tabs,
        extra: FIXED.map(caption => ({ caption, kind: 'button', picture: pictureFor(caption, pictures) })),
        right: { label: 'Quick Access Toolbar', element: right.element, source: where },
        can: caption => ({
          add: !toolbar.items.includes(caption) && toolbar.items.length < MOST,
          remove: place() >= 0,
          up: place() > 0,
          down: place() >= 0 && place() < toolbar.items.length - 1
        }),
        add: caption => change([...toolbar.items, caption], caption),
        remove() {
          const at = place();
          const items = toolbar.items.filter(one => one !== chosen());
          change(items, items[Math.min(at, items.length - 1)]);
        },
        move: step => change(window.BrightdeskTwoLists.moved(toolbar.items, place(), step), chosen()),
        under: [make('label', { className: 'bd-options-tick' }, [below, make('span', { text: 'Show below the ribbon' })])],
        resets: [['Quick Access Toolbar', () => change(readToolbar(null).items)]],
        file: {
          product: ribbon.id,
          name: 'Quick Access Toolbar',
          read: () => toolbar,
          write(choices) {
            if (!Array.isArray(choices.items)) return 'This is not a file with customisations.';
            change(readToolbar(JSON.stringify(choices)).items);
            return '';
          }
        }
      });
      draw();
      return [lists.element];
    }
    return Object.freeze({
      ribbon: ribbonPart,
      toolbar: toolbarPart,
      // What it gives back puts the tabs and the toolbar back as they are now.
      remember() {
        const tabs = all()
          .filter(([id]) => canHide(id))
          .map(([id]) => [id, isShown(id)]);
        const buttons = toolbar;
        const own = ribbon.remember?.();
        return () => {
          own?.();
          const there = new Set(all().map(([id]) => id));
          for (const [id, on] of tabs) if (there.has(id) && isShown(id) !== on) setShown(id, on);
          if (toolbar !== buttons) keepToolbar(buttons, picturesIn(read(reader)));
        };
      }
    });
  }

  return Object.freeze({ FIXED, MOST, readToolbar, readHidden, create });
});
