// Two lists next to each other: every command on the left, and what somebody has chosen on the right.
// Between them are Add and Remove, and next to the right list are the arrows that change the order.
// The ribbon and the toolbar of the Options tab both use it (frame/ribbon-page.js). The same file is in every product.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskTwoLists = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const POPULAR = [
    ...['Save', 'Undo', 'Redo', 'Cut', 'Copy', 'Paste', 'Format painter', 'Bold', 'Italic', 'Underline', 'Larger text', 'Smaller text'],
    ...['Text colour', 'Highlight colour', 'Fill colour', 'Borders', 'Line spacing', 'Find', 'Replace', 'Select all', 'Table', 'Pictures', 'Shapes'],
    ...['Link', 'Symbol', 'Page break', 'Footnote', 'New comment', 'AutoSum', 'Chart', 'New slide', 'New page', 'New task', 'New form', 'New record'],
    ...['Read aloud', 'Dictate']
  ];
  const KIND = 'brightdesk-customisations';
  const isCaption = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 80;
  const STYLES = `
.bd-two-lists { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto; gap: 6px 14px; margin: 4px 0 0; }
.bd-two-lists > label { display: grid; gap: 5px; min-width: 0; font-weight: 600; }
html .bd-options .bd-two-lists select { width: 100%; min-width: 0; font-weight: 400; }
.bd-two-lists > .is-left { grid-column: 1; }
.bd-two-lists > .is-right { grid-column: 3; }
.bd-two-lists .bd-ribbon-tree { width: 100%; max-width: none; height: clamp(240px, calc(100vh - 470px), 620px); margin: 0; overflow: auto; }
.bd-two-lists-middle, .bd-two-lists-order { display: flex; flex-direction: column; justify-content: center; gap: 8px; }
.bd-two-lists-order { grid-column: 4; }
.bd-two-lists-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; align-content: start; }
html .bd-options .bd-two-lists :is(button, .is-menu) { min-height: 32px; padding: 5px 14px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 6px; cursor: pointer; }
html .bd-options .bd-two-lists .is-menu { width: auto; height: 32px; }
html .bd-options .bd-two-lists-middle button { min-width: 104px; }
.bd-two-lists-middle button:first-child::after { content: " »" / ""; }
.bd-two-lists-middle button:last-child::before { content: "« " / ""; }
html .bd-options .bd-two-lists-order button { display: grid; place-items: center; width: 40px; padding: 0; }
html .bd-options .bd-two-lists :is(button, .is-menu):hover:not(:disabled) { background: var(--fa-tint); border-color: var(--fa-accent); }
.bd-two-lists-order svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; }
html .bd-options .bd-two-lists-said { grid-column: 1 / -1; min-height: 19px; margin: 4px 0 0; padding: 0; }
@media (max-width: 900px) { .bd-two-lists { gap: 6px 8px; } html .bd-options .bd-two-lists-middle button { min-width: 0; } .bd-two-lists-middle button:first-child::after { content: " »" / ""; }
.bd-two-lists-middle button:last-child::before { content: "« " / ""; }
html .bd-options .bd-two-lists-order button { width: 32px; } }`;

  // The same list with this one a place further up (-1) or down (+1). At the ends it stays.
  function moved(list, at, step) {
    const to = at + step;
    if (at < 0 || to < 0 || to >= list.length) return list;
    const next = [...list];
    [next[at], next[to]] = [next[to], next[at]];
    return next;
  }
  // The commands of every tab once, or only the ones that many people use.
  function commandsOf(tabs, extra = []) {
    const found = new Map(extra.map(one => [one.caption, one]));
    for (const tab of tabs)
      for (const group of tab.groups)
        for (const one of group.commands) if (one.kind === 'button' && isCaption(one.caption) && !found.has(one.caption)) found.set(one.caption, one);
    return [...found.values()];
  }
  const popular = commands => POPULAR.flatMap(caption => commands.filter(one => one.caption === caption));

  // What an exported file holds, or null when it is something else.
  function readFile(text) {
    try {
      const found = JSON.parse(text);
      return found?.kind === KIND && found.version === 1 && found.choices && typeof found.choices === 'object' ? found.choices : null;
    } catch {
      return null;
    }
  }
  const writeFile = (product, choices) => JSON.stringify({ kind: KIND, version: 1, product, choices }, null, 2);

  let styled = false;
  // `tabs` is what frame/ribbon-tree.js read. `extra` are commands that are on no tab, such as Save.
  // `right` is { label, element, sources, source }. `can` says what may be done now with what is chosen.
  function create({ make, tabs, extra, right, can, add, remove, move, tools = [], under = [], resets, file }) {
    if (!styled) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(STYLES);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      styled = true;
    }
    const { create: createTree, tabLine, groupLines } = window.BrightdeskRibbonTree;
    const say = words => window.BrightdeskWindowWords?.say(words) ?? words;
    const commands = commandsOf(tabs, extra);
    const often = popular(commands);
    const button = (text, action, label) => {
      const made = make('button', { type: 'button', text });
      if (label) {
        made.setAttribute('aria-label', label);
        made.title = label;
      }
      made.addEventListener('click', () => {
        tell('');
        tell(action() || '');
      });
      return made;
    };
    const arrow = (path, label, step) => {
      const made = button('', () => move(step), label);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.setAttribute('d', path);
      svg.append(line);
      made.append(svg);
      return made;
    };
    const said = make('p', { className: 'bd-two-lists-said' });
    said.setAttribute('role', 'status');
    const tell = words => {
      said.textContent = words;
    };
    // A button with a small list under it, such as Reset.
    const menu = (title, choices) => {
      const list = make('select', { className: 'is-menu' }, [
        make('option', { text: title }),
        ...choices.map(([caption]) => make('option', { text: caption }))
      ]);
      list.setAttribute('aria-label', title);
      list.addEventListener('change', () => {
        const pick = choices[list.selectedIndex - 1]?.[1];
        list.selectedIndex = 0;
        tell('');
        tell(pick?.() || '');
      });
      return list;
    };

    /* ---------- the left list ---------- */
    const SOURCES = [
      ...(often.length > 3 ? [['Popular commands', often]] : []),
      ['All commands', [...commands].sort((a, b) => say(a.caption).localeCompare(say(b.caption)))]
    ];
    const from = make('select', {}, [
      ...SOURCES.map(([name]) => make('option', { text: name })),
      ...(tabs.length > 1 ? tabs.map(tab => make('option', { text: tab.name })) : [])
    ]);
    const list = createTree({
      label: 'Commands',
      choose: () => update(),
      press: () => addButton.click()
    });
    const lineOf = ({ caption, picture }) => ({
      key: `all/${caption}`,
      name: caption,
      caption,
      picture
    });
    function drawCommands() {
      const source = SOURCES[from.selectedIndex];
      if (source) list.draw(source[1].map(lineOf));
      else {
        const tab = tabs[from.selectedIndex - SOURCES.length];
        const groups = tab.groups
          .map(group => ({
            ...group,
            commands: group.commands.filter(one => one.kind === 'button' && isCaption(one.caption))
          }))
          .filter(group => group.commands.length);
        list.draw(groupLines(groups, tab.id), { allOpen: true });
      }
      update();
    }
    from.addEventListener('change', drawCommands);

    const chosen = () => list.chosen()?.caption;
    const addButton = button('Add', () => add(chosen()));
    const removeButton = button('Remove', remove);
    const up = arrow('M6 15l6-6 6 6', 'Move up', -1);
    const down = arrow('M6 9l6 6 6-6', 'Move down', 1);
    function update() {
      const may = can(chosen());
      addButton.disabled = !chosen() || !may.add;
      removeButton.disabled = !may.remove;
      up.disabled = !may.up;
      down.disabled = !may.down;
    }

    /* ---------- keeping the choices in a file ---------- */
    function takeOut() {
      const link = make('a', {
        href: URL.createObjectURL(
          new Blob([writeFile(file.product, file.read())], {
            type: 'application/json'
          })
        ),
        download: `${file.name}.json`
      });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    }
    function takeIn() {
      const picker = make('input', {
        type: 'file',
        accept: '.json,application/json'
      });
      picker.addEventListener('change', async () => {
        const choices = readFile(await picker.files[0].text());
        tell(choices ? file.write(choices) || '' : 'This is not a file with customisations.');
        update();
      });
      picker.click();
    }

    const element = make('div', { className: 'bd-two-lists' }, [
      make('label', { className: 'is-left' }, [make('span', { text: 'Choose commands from' }), from]),
      make('label', { className: 'is-right' }, [make('span', { text: right.label }), right.source]),
      list.element,
      make('div', { className: 'bd-two-lists-middle' }, [addButton, removeButton]),
      right.element,
      make('div', { className: 'bd-two-lists-order' }, [up, down]),
      make('div', { className: 'bd-two-lists-tools is-left' }, under),
      make('div', { className: 'bd-two-lists-tools is-right' }, [
        ...tools,
        resets && menu('Reset', resets),
        file &&
          menu('Import/Export', [
            ['Import', takeIn],
            ['Export', takeOut]
          ])
      ]),
      said
    ]);
    list.element.classList.add('is-left');
    right.element.classList.add('is-right');
    drawCommands();
    return Object.freeze({ element, update, tell });
  }

  return Object.freeze({
    POPULAR,
    moved,
    commandsOf,
    popular,
    readFile,
    writeFile,
    create
  });
});
