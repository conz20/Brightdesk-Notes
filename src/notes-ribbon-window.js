// Ribbon commands: a person chooses which commands each tab shows. A command that is left out keeps its keyboard shortcut.
(() => {
  'use strict';

  const KEPT = 'brightdesk-notes-ribbon';
  const $ = id => document.getElementById(id);
  // One command with two names, depending on the page.
  const SAME = { 'Unlock page': 'Lock page' };
  // The way back to this window, and the way out of drawing, are always there.
  const ALWAYS = new Set(['Ribbon commands', 'Draw', 'Close drawing']);

  function leftOut() {
    try {
      const list = JSON.parse(localStorage.getItem(KEPT) || '[]');
      return new Set(Array.isArray(list) ? list.filter(item => typeof item === 'string') : []);
    } catch {
      return new Set();
    }
  }
  const keep = set => localStorage.setItem(KEPT, JSON.stringify([...set]));

  const english = part => window.BrightdeskWindowWords.nameOf(part).trim();
  const nameOf = button => {
    const name = english((!button.getAttribute('aria-label') && button.querySelector('.bd-caption')) || button);
    return SAME[name] || name;
  };

  // The commands of the drawn tab, by group. A person's own pens and the window colours are theirs already, so they are not listed.
  function groupsOf(toolbar) {
    return [...toolbar.querySelectorAll('.bd-group')]
      .map(box => {
        const label = box.querySelector('.bd-group-label');
        const commands = [...box.querySelectorAll('button.bd-tool')]
          .filter(button => !button.querySelector('.notes-pen-line, .notes-window-colour'))
          .map(button => ({ button, name: nameOf(button) }))
          .filter(({ name }) => name && !ALWAYS.has(name));
        return { box, title: label ? english(label) : '', commands };
      })
      .filter(({ commands }) => commands.length);
  }
  const keyOf = (tab, title, name) => `${tab}/${title}/${name}`;

  // Called each time a tab was drawn. The buttons stay in the page, so their shortcuts go on working.
  function apply(toolbar, tab) {
    const out = leftOut();
    if (!out.size) return;
    for (const { box, title, commands } of groupsOf(toolbar)) {
      for (const { button, name } of commands) button.classList.toggle('is-left-out', out.has(keyOf(tab, title, name)));
      const isEmpty = ![...box.querySelectorAll('button, select, input')].some(part => !part.classList.contains('is-left-out'));
      box.classList.toggle('is-left-out', isEmpty);
    }
  }

  function show() {
    const { make, dialog } = window.BrightdeskFrame;
    const before = state.ribbonTab;
    const tabs = window.BrightdeskProductWindow.tabs.filter(([id]) => id !== 'table');
    const choice = make(
      'select',
      {},
      tabs.map(([id, name]) => make('option', { value: id, text: name }))
    );
    choice.setAttribute('aria-label', 'Ribbon commands');
    choice.value = before;
    const list = make('div', { className: 'notes-ribbon-list' });
    const all = make('button', {
      type: 'button',
      className: 'notes-ribbon-all',
      text: 'Show all commands'
    });

    // The tab itself is drawn behind this window, so each choice can be seen at once.
    function draw() {
      state.ribbonTab = choice.value;
      renderToolbar();
      // Draw finishes a moment later than the other tabs.
      setTimeout(() => {
        const out = leftOut();
        const seen = new Set();
        list.replaceChildren(
          ...groupsOf($('toolbar')).map(({ title, commands }) => {
            const lines = commands.flatMap(({ name }) => {
              const key = keyOf(choice.value, title, name);
              if (seen.has(key)) return [];
              seen.add(key);
              const box = make('input', {
                type: 'checkbox',
                checked: !out.has(key)
              });
              box.dataset.command = key;
              box.addEventListener('change', () => {
                const now = leftOut();
                if (box.checked) now.delete(key);
                else now.add(key);
                keep(now);
                renderToolbar();
              });
              return [make('label', {}, [box, make('span', { text: name })])];
            });
            return make('fieldset', {}, [make('legend', { text: title }), ...lines]);
          })
        );
        window.BrightdeskWindowWords.show(list);
      }, 0);
    }

    choice.addEventListener('change', draw);
    all.addEventListener('click', () => {
      localStorage.removeItem(KEPT);
      draw();
    });
    const box = dialog({
      title: 'Ribbon commands',
      content: [choice, make('div', { className: 'notes-ribbon-scroll' }, [list]), all]
    });
    box.classList.add('notes-ribbon-dialog');
    box.addEventListener('close', () => {
      state.ribbonTab = before;
      renderToolbar();
    });
    draw();
  }

  window.BrightdeskNotesRibbon = Object.freeze({ apply, show });
})();
