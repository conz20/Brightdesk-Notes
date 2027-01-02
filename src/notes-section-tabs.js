// Coloured section tabs above the page, right-click menus for notebooks, sections and pages, and the keyboard shortcuts.
// Used by notes-window.js. Nothing here runs on load.
(() => {
  'use strict';

  const COLOURS = [
    ['Blue', '#5b9bd5'],
    ['Violet', '#a78bda'],
    ['Coral', '#ee8f8a'],
    ['Amber', '#f0b45a'],
    ['Green', '#79c27d'],
    ['Teal', '#57bfb5'],
    ['Pink', '#e48bc0'],
    ['Tan', '#c9a582']
  ];
  const STYLES = `
@media screen {
html.bd-notes .notes-top-tabs { position: sticky; z-index: 5; top: 0; display: flex; flex: none; order: -1; align-items: flex-end; gap: 3px; min-width: 0; height: 37px; padding: 0 10px; overflow-x: auto; background: var(--bd-bar); border-bottom: 3px solid var(--open-section); scrollbar-width: none; }
html.bd-notes .notes-top-tab { flex: 0 0 auto; max-width: 190px; height: 29px; min-height: 0; margin: 0; padding: 0 15px; overflow: hidden; color: var(--bd-ink2); background: color-mix(in srgb, var(--section) 38%, var(--bd-bar)); border: 0; border-radius: 7px 7px 0 0; box-shadow: none; font: inherit; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
html.bd-notes .notes-top-tab:hover { background: color-mix(in srgb, var(--section) 48%, var(--bd-bar)); }
html.bd-notes .notes-top-tab[aria-current="page"] { height: 33px; background: color-mix(in srgb, var(--section) 72%, #fff); color: #1f1f24; font-weight: 600; }
html.bd-notes .notes-top-tab:focus-visible { outline: 2px solid var(--bd-accent2); outline-offset: -3px; }
html.bd-notes .notes-top-add { display: grid; flex: 0 0 30px; place-items: center; height: 29px; min-height: 0; margin: 0 0 0 3px; padding: 0; color: var(--bd-ink2); background: none; border: 0; border-radius: 5px; cursor: pointer; }
html.bd-notes .notes-top-add:hover { background: var(--bd-hover); }
}`;

  // A section without a chosen colour gets one from its place in the notebook, so neighbours differ.
  const colourAt = index => COLOURS[((index % COLOURS.length) + COLOURS.length) % COLOURS.length][1];
  const sectionColour = (notebook, section) => section.color || colourAt(notebook.sections.indexOf(section));

  // Which command a key press asks for. The letters follow the OneNote desktop shortcuts.
  function shortcutFor(event) {
    if (!(event.ctrlKey || event.metaKey)) return null;
    const key = event.key.toLowerCase();
    const digit = /^Digit([1-9])$/.exec(event.code || '')?.[1];
    if (event.altKey) return event.shiftKey ? null : ({ 1: 'heading1', 2: 'heading2' }[digit] ?? null);
    if (event.shiftKey) return { e: 'email', n: 'normal' }[key] ?? null;
    return { n: 'newPage', t: 'newSection', e: 'search' }[key] ?? { 1: 'toDo', 2: 'important', 3: 'question' }[digit] ?? null;
  }

  function start({ frame, commands }) {
    const { make, menu, icon } = frame;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const $ = id => document.getElementById(id);
    const bar = make('nav', { className: 'notes-top-tabs' });
    bar.setAttribute('aria-label', 'Sections in this notebook');
    document.querySelector('.notes-editor-panel').prepend(bar);

    const openAt = (event, label, choices) => {
      const spot = event.clientX || event.clientY ? { left: event.clientX, bottom: event.clientY } : event.target.getBoundingClientRect();
      menu({ getBoundingClientRect: () => spot }, label, choices);
    };
    // The colours Notes can keep are the ones in its own lists.
    const colourChoices = (event, label, list, pick) =>
      openAt(
        event,
        label,
        [...$(list).options]
          .filter(option => option.value)
          .map(option => ({ caption: option.text, swatch: option.value, current: option.selected, pick: () => pick(option.value) }))
      );

    const menus = {
      notebook: event => [
        { caption: 'New section', pick: commands.newSection },
        { caption: 'New section group', pick: commands.newSectionGroup },
        { caption: 'New notebook…', pick: commands.newNotebook },
        { caption: 'Rename notebook', pick: commands.renameNotebook },
        {
          caption: 'Notebook colour',
          pick: () => colourChoices(event, 'Notebook colour', 'notes-notebook-color', commands.colourNotebook)
        },
        { caption: 'Open a notebook folder…', pick: commands.openNotebook },
        { caption: 'Delete notebook', pick: commands.deleteNotebook }
      ],
      section: event => [
        { caption: 'New page  (Ctrl+N)', pick: commands.newPage },
        { caption: 'Rename section', pick: commands.renameSection },
        {
          caption: 'Section colour',
          pick: () => colourChoices(event, 'Section colour', 'notes-section-color', commands.colourSection)
        },
        { caption: 'New section', pick: commands.newSection },
        { caption: 'Password…', pick: commands.password },
        { caption: 'Move section…', pick: commands.organise },
        { caption: 'Merge into another section…', pick: commands.mergeSection },
        { caption: 'Template for new pages', pick: commands.sectionTemplate },
        ...(activeNotesSection().protection ? [] : [{ caption: 'Duplicate', pick: commands.duplicateSection }]),
        { caption: 'Delete section', pick: commands.deleteSection }
      ],
      page: () => [
        { caption: 'New page  (Ctrl+N)', pick: commands.newPage },
        { caption: 'New subpage', pick: commands.newSubpage },
        { caption: 'Rename page', pick: commands.renamePage },
        { caption: 'Select page', pick: commands.selectPage },
        { caption: 'Move page up', pick: commands.movePageUp },
        { caption: 'Move page down', pick: commands.movePageDown },
        { caption: 'Move page…', pick: commands.organise },
        { caption: 'Make subpage', pick: commands.makeSubpage },
        { caption: 'Move up a level', pick: commands.raisePage },
        { caption: 'Duplicate', pick: commands.duplicatePage },
        { caption: 'Copy link to page', pick: commands.copyPageLink },
        { caption: 'Email page', pick: commands.email },
        { caption: 'Delete page', pick: commands.deletePage }
      ],
      pages: () => [{ caption: 'New page  (Ctrl+N)', pick: commands.newPage }]
    };

    // A right-click opens the thing first, so the menu always works on what was clicked.
    const follow = (place, selector, kind, empty) =>
      place.addEventListener('contextmenu', event => {
        const item = event.target.closest(selector);
        if (!item && !empty) return;
        event.preventDefault();
        item?.click();
        openAt(event, kind, menus[item ? kind : empty](event));
      });
    const side = document.querySelector('#notes-wrap .notes-sidebar');
    follow($('notes-notebook-list'), 'button', 'notebook');
    follow($('notes-section-list'), 'button', 'section');
    follow(bar, '.notes-top-tab', 'section');
    follow(document.querySelector('.notes-pages'), '#notes-page-list button', 'page', 'pages');
    side.addEventListener('contextmenu', event => {
      if (event.target !== side) return;
      event.preventDefault();
      openAt(event, 'notebook', menus.notebook(event));
    });

    document.addEventListener('keydown', event => {
      if (document.querySelector('dialog[open]')) return;
      const command = shortcutFor(event);
      if (!command) return;
      event.preventDefault();
      event.stopPropagation();
      commands[command]();
    });

    // Draws the tabs again after the notebook changes. The buttons in the side list do the opening.
    function arrange(workspace, notebook, openSection) {
      const list = [...$('notes-section-list').children];
      const shown = notebook.sections
        .filter(section => state.notesSectionGroupId === null || state.notesSectionGroupId === undefined || section.groupId === state.notesSectionGroupId)
        .slice()
        .sort((one, two) => one.order - two.order);
      bar.style.setProperty('--open-section', sectionColour(notebook, openSection));
      const tabs = shown.map((section, index) => {
        const colour = sectionColour(notebook, section);
        list[index]?.style.setProperty('--notes-section-accent', colour);
        const tab = make('button', {
          type: 'button',
          className: 'notes-top-tab',
          text: section.title,
          title: section.title
        });
        tab.style.setProperty('--section', colour);
        if (section === openSection) tab.setAttribute('aria-current', 'page');
        if (section.protection) {
          tab.prepend(icon('lock', 13));
          tab.setAttribute('aria-label', `${section.title}, has a password`);
        }
        tab.addEventListener('click', () => list[index].click());
        tab.addEventListener('dblclick', commands.renameSection);
        return tab;
      });
      const add = make(
        'button',
        {
          type: 'button',
          className: 'notes-top-add',
          title: 'New section (Ctrl+T)'
        },
        [icon('plus', 15)]
      );
      add.setAttribute('aria-label', 'New section');
      add.addEventListener('click', commands.newSection);
      bar.replaceChildren(...tabs, add);
      bar.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      [...$('notes-notebook-list').children].forEach((item, index) => {
        item.style.setProperty('border-left-color', workspace.notebooks[index].color || colourAt(index), 'important');
      });
    }
    return { arrange };
  }

  const api = Object.freeze({
    COLOURS,
    colourAt,
    sectionColour,
    shortcutFor,
    start
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else window.BrightdeskNotesSectionTabs = api;
})();
