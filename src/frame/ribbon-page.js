// The Ribbon and toolbar page under File, Options. It has two parts:
//   Ribbon: every tab, group and button behind arrows, with a tick box that shows or hides a tab.
//   Quick Access Toolbar: the small buttons in the title bar. Any button of the ribbon can be added to them.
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
  const MOST = 12;
  const STYLES = `
#ribbon-tabs [hidden], .bd-quick [hidden], .pages-quick-access [hidden] { display: none !important; }
:is(.bd-quick, .pages-quick-access) { min-width: 0; flex-shrink: 1; }
.bd-quick-own { display: flex; flex: 0 1 auto; flex-wrap: wrap; min-width: 0; height: 28px; overflow: hidden; }
.bd-quick-own svg, .bd-quick-more svg { width: 17px !important; height: 17px !important; }
.bd-quick-more { flex: 0 0 28px; }
.bd-quick-more svg { fill: currentColor; stroke: none; }
.bd-ribbon-parts { display: inline-flex; margin: 0 0 16px; padding: 2px; background: var(--fa-tint); border-radius: 8px; }
.bd-ribbon-parts button { padding: 6px 16px; color: var(--fa-ink); background: none; border: 0; border-radius: 6px; cursor: pointer; }
.bd-ribbon-parts button[aria-selected="true"] { background: var(--fa-field); box-shadow: 0 0 0 1px var(--fa-rule); font-weight: 600; }
.bd-toolbar-page { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 8px 16px; max-width: 860px; }
.bd-toolbar-page h2 { margin: 0; }
.bd-toolbar-page .bd-ribbon-tree { height: 400px; margin: 0; overflow: auto; }
.bd-toolbar-page > input { grid-column: 1; }
html .bd-file-area .bd-toolbar-page input[type="search"] { box-sizing: border-box; width: 100%; height: 32px; padding: 0 10px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 6px; }
.bd-toolbar-page > :nth-child(2) { grid-column: 3; }
.bd-toolbar-middle, .bd-toolbar-order { display: flex; gap: 8px; }
.bd-toolbar-middle { flex-direction: column; justify-content: center; }
.bd-toolbar-order { grid-column: 3; }
:is(.bd-toolbar-middle, .bd-toolbar-order) button { min-width: 92px; min-height: 32px; padding: 4px 12px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 6px; cursor: pointer; }
:is(.bd-toolbar-middle, .bd-toolbar-order) button:hover:not(:disabled) { background: var(--fa-tint); }
:is(.bd-toolbar-middle, .bd-toolbar-order) button:disabled { opacity: .45; cursor: default; }
@media (max-width: 760px) { .bd-toolbar-page { display: flex; flex-direction: column; } .bd-toolbar-middle { flex-direction: row; } }`;

  const parsed = raw => {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };
  const list = value => (Array.isArray(value) ? [...new Set(value)] : []);
  const isCaption = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 80;
  function readToolbar(raw) {
    const saved = parsed(raw);
    return {
      off: list(saved?.off).filter(name => FIXED.includes(name)),
      added: list(saved?.added)
        .filter(name => isCaption(name) && !FIXED.includes(name))
        .slice(0, MOST)
    };
  }
  const readHidden = (raw, ids) => new Set(list(parsed(raw)).filter(id => ids.includes(id) && id !== ALWAYS));
  function moved(names, name, step) {
    const at = names.indexOf(name);
    const to = at + step;
    if (at < 0 || to < 0 || to >= names.length) return names;
    const next = [...names];
    [next[at], next[to]] = [next[to], next[at]];
    return next;
  }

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

  // `redraw` draws the Options page again. `show` opens this page, and does what it is given before it is drawn.
  function create(ribbon, { make, redraw, show }) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const { create: createTree, read, tabLine, matching, drawing, pictureOf, buttonNamed, oneColour, groupLines } = window.BrightdeskRibbonTree;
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
    function drawToolbar(pictures) {
      fixedButtons.forEach((button, at) => {
        button.hidden = toolbar.off.includes(FIXED[at]);
      });
      own.replaceChildren(
        ...toolbar.added.map(caption =>
          quickButton(caption, 'bd-quick-command', oneColour((pictures.get(caption) || drawing('button')).cloneNode(true)), () => press(caption))
        )
      );
    }
    const keepToolbar = (next, pictures) => {
      toolbar = next;
      save(toolbarKey, toolbar);
      drawToolbar(pictures);
    };
    let part = 'ribbon';
    quick.append(
      own,
      quickButton('Quick Access Toolbar', 'bd-quick-more', drawing('more'), () => {
        show(() => {
          part = 'toolbar';
        });
      })
    );
    drawToolbar(new Map());
    // The pictures come from the ribbon, so they wait until it has been drawn.
    if (toolbar.added.length) {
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
    function ribbonPart(settings) {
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
      return [settings, tree.element];
    }
    function toolbarPart() {
      const tabs = read(reader);
      const pictures = picturesIn(tabs);
      const catalogue = tabs
        .map(tab => ({
          ...tab,
          groups: tab.groups
            .map(group => ({
              ...group,
              commands: group.commands.filter(({ kind, caption }) => kind === 'button' && isCaption(caption) && !FIXED.includes(caption))
            }))
            .filter(group => group.commands.length)
        }))
        .filter(tab => tab.groups.length)
        .map(tab => ({
          ...tabLine(tab),
          items: groupLines(tab.groups, tab.id)
        }));
      const find = make('input', {
        type: 'search',
        placeholder: 'Find a command'
      });
      find.setAttribute('aria-label', 'Find a command');
      const commands = createTree({
        label: 'Commands',
        open: new Set(tabs.length === 1 ? [tabs[0].id] : []),
        choose: () => update(),
        press: () => add.click()
      });
      const chosen = createTree({
        label: 'Quick Access Toolbar',
        choose: () => update(),
        tick: ({ caption }, on) => {
          change({
            ...toolbar,
            off: on ? toolbar.off.filter(name => name !== caption) : [...toolbar.off, caption]
          });
        }
      });
      const button = (text, action) => {
        const made = make('button', { type: 'button', text });
        made.addEventListener('click', action);
        return made;
      };
      const ownChosen = () => {
        const caption = chosen.chosen()?.caption;
        return toolbar.added.includes(caption) ? caption : null;
      };
      const change = (next, at) => {
        keepToolbar(next, pictures);
        drawChosen(at);
      };
      const add = button('Add', () => {
        const { caption } = commands.chosen();
        change({ ...toolbar, added: [...toolbar.added, caption] }, caption);
      });
      const remove = button('Remove', () =>
        change({
          ...toolbar,
          added: toolbar.added.filter(name => name !== ownChosen())
        })
      );
      const step = by => () => {
        const caption = ownChosen();
        change({ ...toolbar, added: moved(toolbar.added, caption, by) }, caption);
      };
      const up = button('Move up', step(-1));
      const down = button('Move down', step(1));
      // Buttons that cannot do anything for what is chosen are turned off.
      function update() {
        const caption = commands.chosen()?.caption;
        const at = toolbar.added.indexOf(ownChosen());
        add.disabled = !caption || toolbar.added.includes(caption) || toolbar.added.length >= MOST;
        remove.disabled = at < 0;
        up.disabled = at < 1;
        down.disabled = at < 0 || at === toolbar.added.length - 1;
      }
      function drawChosen(at) {
        chosen.draw([
          ...FIXED.map((caption, index) => ({
            key: caption,
            name: caption,
            caption,
            picture: oneColour(pictureOf(fixedButtons[index])),
            tick: { isOn: !toolbar.off.includes(caption) }
          })),
          ...toolbar.added.map(caption => ({
            key: caption,
            name: caption,
            caption,
            picture: pictures.get(caption) || drawing('button')
          }))
        ]);
        if (at) chosen.choose(at);
        update();
      }
      find.addEventListener('input', () => {
        commands.draw(matching(catalogue, find.value, say), {
          allOpen: Boolean(find.value.trim())
        });
        update();
      });
      commands.draw(catalogue);
      drawChosen();
      return [
        make('div', { className: 'bd-toolbar-page' }, [
          make('h2', { text: 'Commands' }),
          make('h2', { text: 'Quick Access Toolbar' }),
          find,
          make('div', { className: 'bd-toolbar-order' }, [up, down]),
          commands.element,
          make('div', { className: 'bd-toolbar-middle' }, [add, remove]),
          chosen.element
        ])
      ];
    }
    const PARTS = [
      ['ribbon', 'Ribbon', ribbonPart],
      ['toolbar', 'Quick Access Toolbar', toolbarPart]
    ];
    return Object.freeze({
      // `settings` are the switches of this page, which belong to the ribbon.
      draw(settings) {
        const parts = make('div', { className: 'bd-ribbon-parts' });
        parts.setAttribute('role', 'tablist');
        parts.setAttribute('aria-label', 'Ribbon and toolbar');
        const body = make('div');
        body.setAttribute('role', 'tabpanel');
        const fill = () => {
          for (const button of parts.children) {
            const isOpen = button.dataset.part === part;
            button.setAttribute('aria-selected', String(isOpen));
            button.tabIndex = isOpen ? 0 : -1;
          }
          const [, name, content] = PARTS.find(([id]) => id === part);
          body.setAttribute('aria-label', name);
          body.replaceChildren(...content(settings).filter(Boolean));
        };
        parts.append(
          ...PARTS.map(([id, name]) => {
            const button = make('button', { type: 'button', text: name });
            button.dataset.part = id;
            button.setAttribute('role', 'tab');
            button.addEventListener('click', () => {
              part = id;
              fill();
            });
            return button;
          })
        );
        parts.addEventListener('keydown', event => {
          if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
          event.preventDefault();
          part = PARTS.find(([id]) => id !== part)[0];
          fill();
          parts.querySelector('[aria-selected="true"]').focus();
        });
        fill();
        return [parts, body];
      },
      // Choosing the page from all the settings begins at the ribbon.
      begin() {
        part = 'ribbon';
      }
    });
  }

  return Object.freeze({ FIXED, MOST, readToolbar, readHidden, moved, create });
});
