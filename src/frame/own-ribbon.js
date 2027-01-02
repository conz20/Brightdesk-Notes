// Your own ribbon: tick the tabs you want, and make tabs and groups of your own from the buttons the product already has.
// A button on your own tab presses the real button, so it always does the same thing.
// The choices are kept on this computer and are checked every time they are read back.
// The same file is in every product that has tabs and draws them with frame/frame-window.js.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskOwnRibbon = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const LIMITS = Object.freeze({
    tabs: 10,
    groups: 12,
    commands: 24,
    name: 40,
    caption: 80
  });
  const OWN = 'own-';
  const ALWAYS = 'home';
  // The tab that is not on the ribbon until somebody shows it (frame/developer-tab.js).
  const DEVELOPER = 'developer';
  // Tabs that come and go with what is selected. They are always last and are not changed here.
  const PASSING = ['shape', 'table'];

  const cleanName = value => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, LIMITS.name) : '');
  const isId = value => typeof value === 'string' && /^[a-z0-9]{1,12}$/.test(value);
  const isCaption = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= LIMITS.caption;
  const empty = builtIns => ({
    version: 1,
    order: [],
    hidden: builtIns.filter(key => key === DEVELOPER),
    tabs: []
  });
  const ownKey = tab => OWN + tab.id;
  const isOwnKey = key => typeof key === 'string' && key.startsWith(OWN);

  // Reads saved choices. Anything that is not a real choice is left out, so a damaged file never breaks the ribbon.
  function read(raw, builtIns) {
    let saved;
    try {
      saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return empty(builtIns);
    }
    if (!saved || typeof saved !== 'object' || Array.isArray(saved) || saved.version !== 1) return empty(builtIns);
    const model = empty(builtIns);
    const tabIds = new Set();
    for (const tab of Array.isArray(saved.tabs) ? saved.tabs : []) {
      if (model.tabs.length >= LIMITS.tabs) break;
      if (!tab || !isId(tab.id) || tabIds.has(tab.id) || !cleanName(tab.name)) continue;
      tabIds.add(tab.id);
      const groupIds = new Set();
      const groups = [];
      for (const group of Array.isArray(tab.groups) ? tab.groups : []) {
        if (groups.length >= LIMITS.groups) break;
        if (!group || !isId(group.id) || groupIds.has(group.id) || !cleanName(group.name)) continue;
        groupIds.add(group.id);
        const commands = [...new Set((Array.isArray(group.commands) ? group.commands : []).filter(isCaption))].slice(0, LIMITS.commands);
        groups.push({ id: group.id, name: cleanName(group.name), commands });
      }
      model.tabs.push({ id: tab.id, name: cleanName(tab.name), groups });
    }
    const known = [...builtIns, ...model.tabs.map(ownKey)];
    model.order = [...new Set((Array.isArray(saved.order) ? saved.order : []).filter(key => known.includes(key)))];
    model.hidden = [...new Set((Array.isArray(saved.hidden) ? saved.hidden : []).filter(key => known.includes(key) && key !== ALWAYS))];
    return model;
  }

  // Every tab in its place: the saved order first, then any tab the order does not name yet.
  function arranged(model, builtIns) {
    const all = [...builtIns, ...model.tabs.map(ownKey)];
    return [...model.order.filter(key => all.includes(key)), ...all.filter(key => !model.order.includes(key))];
  }
  const shown = (model, builtIns) => arranged(model, builtIns).filter(key => !model.hidden.includes(key));
  const tabOf = (model, key) => (isOwnKey(key) ? model.tabs.find(tab => ownKey(tab) === key) || null : null);
  const groupOf = (model, key, groupId) => tabOf(model, key)?.groups.find(group => group.id === groupId) || null;
  const newId = (taken, letter) => {
    for (let number = 1; ; number += 1) if (!taken.some(item => item.id === `${letter}${number}`)) return `${letter}${number}`;
  };

  // Changes. Each one changes the model and returns nothing, or returns the words that say why it cannot.
  function addTab(model, name, builtIns) {
    if (model.tabs.length >= LIMITS.tabs) return `You can have up to ${LIMITS.tabs} tabs of your own`;
    const tab = {
      id: newId(model.tabs, 't'),
      name: cleanName(name) || 'New tab',
      groups: []
    };
    tab.groups.push({ id: 'g1', name: 'New group', commands: [] });
    model.tabs.push(tab);
    model.order = arranged(model, builtIns);
    return ownKey(tab);
  }
  function addGroup(model, key, name) {
    const tab = tabOf(model, key);
    if (!tab) return 'Choose one of your own tabs first';
    if (tab.groups.length >= LIMITS.groups) return `A tab can hold up to ${LIMITS.groups} groups`;
    const group = {
      id: newId(tab.groups, 'g'),
      name: cleanName(name) || 'New group',
      commands: []
    };
    tab.groups.push(group);
    return group.id;
  }
  function addCommand(model, key, groupId, caption) {
    const group = groupOf(model, key, groupId);
    if (!group) return 'Choose one of your own groups first';
    if (!isCaption(caption)) return 'Choose a command first';
    if (group.commands.includes(caption)) return `${caption} is already in this group`;
    if (group.commands.length >= LIMITS.commands) return `A group can hold up to ${LIMITS.commands} commands`;
    group.commands.push(caption);
    return null;
  }
  function rename(model, place, name) {
    const named = cleanName(name);
    if (!named) return 'Write a name';
    const target = place.group ? groupOf(model, place.tab, place.group) : tabOf(model, place.tab);
    if (!target) return 'Only your own tabs and groups can be renamed';
    target.name = named;
    return null;
  }
  function remove(model, place) {
    const tab = tabOf(model, place.tab);
    if (!tab) return 'Only your own tabs and groups can be removed';
    if (place.command) {
      const group = groupOf(model, place.tab, place.group);
      if (group) group.commands = group.commands.filter(caption => caption !== place.command);
    } else if (place.group) tab.groups = tab.groups.filter(group => group.id !== place.group);
    else {
      model.tabs = model.tabs.filter(one => one !== tab);
      model.hidden = model.hidden.filter(key => key !== place.tab);
      model.order = model.order.filter(key => key !== place.tab);
    }
    return null;
  }
  // Moves a tab, group or command one place up (-1) or down (+1).
  function move(model, place, step, builtIns) {
    const swap = (list, index) => {
      const other = index + step;
      if (index < 0 || other < 0 || other >= list.length) return false;
      [list[index], list[other]] = [list[other], list[index]];
      return true;
    };
    if (place.command) {
      const group = groupOf(model, place.tab, place.group);
      return Boolean(group && swap(group.commands, group.commands.indexOf(place.command)));
    }
    if (place.group) {
      const tab = tabOf(model, place.tab);
      return Boolean(
        tab &&
        swap(
          tab.groups,
          tab.groups.findIndex(group => group.id === place.group)
        )
      );
    }
    const order = arranged(model, builtIns);
    const moved = swap(order, order.indexOf(place.tab));
    if (moved) model.order = order;
    return moved;
  }
  function setShown(model, key, on) {
    if (key === ALWAYS && !on) return 'Home always stays on the ribbon';
    model.hidden = on ? model.hidden.filter(one => one !== key) : [...new Set([...model.hidden, key])];
    return null;
  }

  // The page that changes the ribbon. env gives it what it needs from the product:
  //   id, builtIns, nameOf(key), tabs() -> what frame/ribbon-tree.js reads from every usual tab, model(), changed(model),
  //   make, leave
  function panel(env) {
    const words = text => (window.BrightdeskWindowWords ? window.BrightdeskWindowWords.say(text) : text);
    const { make } = env;
    const model = env.model();
    const { create, drawing, groupLines } = window.BrightdeskRibbonTree;
    // What is chosen on the right. `line` is a group or button of a usual tab, which stays as it is.
    let place = { tab: shown(model, env.builtIns)[0] || ALWAYS };
    const usual = env.tabs();
    const pictures = new Map(window.BrightdeskTwoLists.commandsOf(usual).map(one => [one.caption, one.picture]));
    const which = make('select', {}, [make('option', { text: 'Main tabs' }), make('option', { text: 'All tabs' }), make('option', { text: 'My own tabs' })]);
    which.selectedIndex = 1;
    which.addEventListener('change', () => drawTree());
    const isListed = key => which.selectedIndex === 1 || isOwnKey(key) === (which.selectedIndex === 2);

    // Right: the ribbon as it will be, with your own tabs, groups and commands under them.
    const tree = create({
      label: 'Your ribbon',
      choose: line => {
        place = line.place;
        lists.update();
      },
      tick: (line, on) => {
        place = line.place;
        setShown(model, place.tab, on);
        keep();
      }
    });
    const keyOf = ({ line, tab, group, command }) => line || [tab, group, command].filter(Boolean).join('/');
    const fixed = (lines, tab) =>
      lines.map(line => ({
        ...line,
        place: { tab, line: line.key },
        ...(line.items ? { items: fixed(line.items, tab) } : {})
      }));
    const ownLine = (at, name, picture, items) => ({
      key: keyOf(at),
      name,
      picture,
      place: at,
      ...(items ? { items, isOwn: true } : {})
    });
    const drawTree = () => {
      tree.draw(
        arranged(model, env.builtIns)
          .filter(isListed)
          .map(key => {
            const tab = tabOf(model, key);
            const tick = {
              isOn: !model.hidden.includes(key),
              isFixed: key === ALWAYS
            };
            if (tab)
              return {
                tick,
                ...ownLine(
                  { tab: key },
                  tab.name,
                  drawing('tab'),
                  tab.groups.map(group =>
                    ownLine(
                      { tab: key, group: group.id },
                      group.name,
                      drawing('group'),
                      group.commands.map(command => ownLine({ tab: key, group: group.id, command }, command, pictures.get(command) || drawing('button')))
                    )
                  )
                )
              };
            const groups = usual.find(one => one.id === key)?.groups || [];
            return {
              key,
              name: env.nameOf(key),
              tick,
              picture: drawing('tab'),
              place: { tab: key },
              items: fixed(groupLines(groups, key), key)
            };
          })
      );
      tree.choose(keyOf(place));
      if (!tree.chosen()) {
        place = { tab: ALWAYS };
        tree.choose(ALWAYS);
      }
      lists.update();
    };

    const keep = () => {
      const isKept = env.changed(model);
      drawTree();
      return isKept ? '' : words('The ribbon could not be saved on this computer');
    };
    // Each of these gives back the words that say why it cannot be done.
    const act = change => () => {
      const problem = change();
      return typeof problem === 'string' ? words(problem) : keep();
    };
    const button = (text, change, isReady) => {
      const part = make('button', { type: 'button', text });
      part.addEventListener('click', () => lists.tell(change() || ''));
      part.isReady = isReady;
      return part;
    };
    const ownTab = () => Boolean(tabOf(model, place.tab));
    const newTab = button(
      'New tab',
      act(() => {
        const key = addTab(model, words('New tab'), env.builtIns);
        if (!isOwnKey(key)) return key;
        tabOf(model, key).groups[0].name = cleanName(words('New group'));
        place = { tab: key, group: 'g1' };
        if (which.selectedIndex === 0) which.selectedIndex = 1;
        return null;
      }),
      () => true
    );
    const newGroup = button(
      'New group',
      act(() => {
        const id = addGroup(model, place.tab, words('New group'));
        if (!isId(id)) return id;
        place = { tab: place.tab, group: id };
        return null;
      }),
      ownTab
    );
    const renameButton = button(
      'Rename',
      () => {
        const target = place.group ? groupOf(model, place.tab, place.group) : tabOf(model, place.tab);
        const field = make('input', { type: 'text', value: target.name });
        field.maxLength = LIMITS.name;
        field.dataset.ownWords = '';
        const box = window.BrightdeskFrame.dialog({
          title: 'Rename',
          content: [make('label', { className: 'bd-field' }, [make('span', { text: 'Name' }), field])],
          action: 'Rename',
          onAction: () => {
            const problem = rename(model, place, field.value);
            if (problem) return words(problem);
            lists.tell(keep());
            return undefined;
          }
        });
        box.addEventListener('close', () => tree.element.querySelector('[tabindex="0"]')?.focus());
        field.select();
      },
      () => ownTab() && !place.command
    );
    const own = [newTab, newGroup, renameButton];

    // Tries a move on a copy, so an arrow that can do nothing is turned off.
    const canMove = step => !place.line && move(structuredClone(model), place, step, env.builtIns);
    const keys = document.querySelector('.bd-keys-button');
    const shortcuts = button('Change', () => env.leave(() => keys.click()));
    const lists = window.BrightdeskTwoLists.create({
      make,
      tabs: usual,
      right: {
        label: 'Customise the ribbon',
        element: tree.element,
        source: which
      },
      can: () => {
        for (const one of own) one.disabled = !one.isReady();
        return {
          add: Boolean(place.group),
          remove: ownTab(),
          up: canMove(-1),
          down: canMove(1)
        };
      },
      add: command =>
        act(() => {
          const problem = addCommand(model, place.tab, place.group, command);
          if (!problem) place = { tab: place.tab, group: place.group, command };
          return problem;
        })(),
      remove: act(() => {
        const problem = remove(model, place);
        if (problem) return problem;
        place = place.command ? { tab: place.tab, group: place.group } : place.group ? { tab: place.tab } : { tab: ALWAYS };
        return null;
      }),
      move: step =>
        act(() => {
          move(model, place, step, env.builtIns);
          return null;
        })(),
      tools: own,
      under: [make('span', { text: 'Keyboard shortcuts' }), shortcuts],
      resets: [
        [
          'Reset the ribbon',
          act(() => {
            Object.assign(model, empty(env.builtIns));
            place = { tab: ALWAYS };
            return null;
          })
        ]
      ],
      file: {
        product: env.id,
        name: 'Ribbon',
        read: () => model,
        write: choices => {
          if (!Array.isArray(choices.tabs)) return 'This is not a file with customisations.';
          Object.assign(model, read(choices, env.builtIns));
          place = { tab: ALWAYS };
          return keep();
        }
      }
    });
    drawTree();
    return lists.element;
  }

  // Draws one of your own tabs. group(name) makes a group and gives back the place for its buttons;
  // button(place, caption) adds a button that presses the real one.
  function draw(model, key, { group, button, note }) {
    const tab = tabOf(model, key);
    if (!tab) return false;
    const filled = tab.groups.filter(one => one.commands.length);
    if (!filled.length) note('Add commands to this tab under File, Options, Customise the ribbon.');
    for (const one of filled) {
      const place = group(one.name);
      one.commands.forEach(caption => button(place, caption));
    }
    return true;
  }

  const STYLES = `
.bd-own-command .bd-own-picture { display: grid; place-items: center; width: 25px; height: 25px; }
.bd-own-command .bd-own-picture > * { width: 25px !important; height: 25px !important; }
.bd-own-command .bd-own-picture > span { display: grid; place-items: center; font-size: 19px !important; line-height: 1; }
.bd-own-command .bd-own-picture svg.bd-ribbon-drawn { fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.5; }
.bd-own-note { align-self: center; margin: 0; padding: 10px 14px; max-width: 420px; font-size: 13px; }`;

  // The ribbon of one product. `usual` gives its tabs as [id, name]. `developerTab` is there when it has one.
  function create({ id, usual, currentTab, openTab, developerTab, storage = window.localStorage }) {
    const store = `brightdesk-${id}-own-ribbon`;
    const everyTab = () => {
      const tabs = usual().filter(([key]) => !PASSING.includes(key) && key !== DEVELOPER);
      if (!developerTab) return tabs;
      const help = tabs.findIndex(([key]) => key === 'help');
      return tabs.toSpliced(help < 0 ? tabs.length : help, 0, [DEVELOPER, 'Developer']);
    };
    const builtIns = () => everyTab().map(([key]) => key);
    const fromStore = key => {
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    };
    function load() {
      const saved = fromStore(store);
      if (saved) return read(saved, builtIns());
      // Tabs that were hidden before people could make tabs of their own.
      let hidden = null;
      try {
        hidden = JSON.parse(fromStore(`brightdesk-${id}-hidden-tabs`));
      } catch {
        // Not a list that can be read, so every tab is shown.
      }
      return read({ version: 1, hidden }, builtIns());
    }
    let model = null;
    // The Developer tab can also be turned on in other places. Its own choice always counts.
    function now() {
      model ||= load();
      if (developerTab && developerTab.isOn() === model.hidden.includes(DEVELOPER)) setShown(model, DEVELOPER, developerTab.isOn());
      return model;
    }
    function keep(next) {
      model = next;
      const wantsDeveloper = !model.hidden.includes(DEVELOPER);
      if (developerTab && developerTab.isOn() !== wantsDeveloper) developerTab.set(wantsDeveloper);
      let isKept = true;
      try {
        storage.setItem(store, JSON.stringify(model));
      } catch {
        // The choice still holds until the window closes.
        isKept = false;
      }
      const open = currentTab();
      const isGone = model.hidden.includes(open) || (isOwnKey(open) && !tabOf(model, open));
      openTab(isGone ? ALWAYS : open);
      return isKept;
    }
    const nameOf = key => everyTab().find(([one]) => one === key)?.[1] ?? key;
    const entry = key => {
      const own = tabOf(now(), key);
      return own ? [key, own.name, true] : [key, nameOf(key), false];
    };
    const readRibbon = () => {
      isReading = true;
      try {
        return window.BrightdeskRibbonTree.read({ tabs: everyTab, currentTab, openTab });
      } finally {
        isReading = false;
      }
    };

    let isReading = false;
    let pictures = null;
    let styled = false;
    // Presses the real button, on whichever tab it is. A button that opens a list stays in view, so the list has a place to hang from.
    function press(caption) {
      const { buttonNamed } = window.BrightdeskRibbonTree;
      const before = currentTab();
      for (const key of builtIns()) {
        openTab(key);
        const button = buttonNamed(caption);
        if (!button) continue;
        const opensList = button.matches('[aria-haspopup], .has-menu');
        button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        button.click();
        if (!opensList && currentTab() === key) openTab(before);
        return;
      }
      openTab(before);
    }
    function drawTab(toolbar, key) {
      if (!isOwnKey(key)) return false;
      // The pictures are on the usual tabs, which are opened for a moment the first time.
      if (!pictures && !isReading) {
        pictures = new Map(window.BrightdeskTwoLists.commandsOf(readRibbon()).map(one => [one.caption, one.picture]));
        // Reading has drawn this tab again at the end, without its buttons.
        toolbar.replaceChildren();
      }
      if (isReading) return true;
      if (!styled) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(STYLES);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        styled = true;
      }
      const { group, tool, make } = window.BrightdeskFrame;
      return draw(now(), key, {
        group: name => {
          const place = group(toolbar, name);
          place.parentElement.querySelector('.bd-group-label').dataset.ownWords = '';
          return place;
        },
        button: (place, caption) => {
          const button = tool(place, { caption, size: 'large', action: () => press(caption) });
          button.classList.add('bd-own-command');
          const picture = pictures.get(caption) || window.BrightdeskRibbonTree.drawing('button');
          button.prepend(make('span', { className: 'bd-own-picture' }, [picture.cloneNode(true)]));
        },
        note: text => toolbar.append(make('p', { className: 'bd-own-note', text }))
      });
    }

    return Object.freeze({
      // The tabs to show, in their order, from the ones the product has at this moment.
      tabs: given => [...shown(now(), builtIns()).map(entry), ...given.filter(([key]) => PASSING.includes(key))],
      draw: drawTab,
      // What frame/ribbon-page.js asks for.
      page: Object.freeze({
        rules: Object.freeze({
          all: () => arranged(now(), builtIns()).map(entry),
          canHide: key => key !== ALWAYS,
          isShown: key => shown(now(), builtIns()).includes(key),
          setShown(key, on) {
            const next = now();
            setShown(next, key, on);
            keep(next);
          }
        }),
        editor: tools => panel({ ...tools, id, builtIns: builtIns(), nameOf, tabs: readRibbon, model: now, changed: keep }),
        remember() {
          const was = structuredClone(now());
          return () => {
            if (JSON.stringify(was) !== JSON.stringify(now())) keep(was);
          };
        }
      })
    });
  }

  return Object.freeze({
    LIMITS,
    read,
    arranged,
    shown,
    isOwnKey,
    tabOf,
    addTab,
    addGroup,
    addCommand,
    rename,
    remove,
    move,
    setShown,
    draw,
    create
  });
});
