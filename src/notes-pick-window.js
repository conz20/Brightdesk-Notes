// Several pages at once: Ctrl or Command picks one more, Shift picks everything between, and one menu moves, copies or deletes them.
(() => {
  'use strict';

  const OWNER = 'local-owner';
  const $ = id => document.getElementById(id);
  const service = window.BrightdeskNotesService;
  const say = words => window.BrightdeskFrame.showMessage(words);
  let picked = new Set();
  let last = null;

  const buttons = () => [...$('notes-page-list').querySelectorAll('button[data-page-id]')];
  const order = () => buttons().map(button => button.dataset.pageId);

  // Marks the picked pages. Pages that left this section are no longer picked.
  function show() {
    const here = new Set(activeNotesSection()?.pages.map(page => page.id));
    picked = new Set([...picked].filter(id => here.has(id)));
    for (const button of buttons()) {
      if (picked.size) button.setAttribute('aria-pressed', String(picked.has(button.dataset.pageId)));
      else button.removeAttribute('aria-pressed');
    }
  }

  function pick(ids) {
    picked = new Set(ids);
    show();
    if (picked.size > 1) say(`${picked.size} pages`);
  }

  function toggle(id) {
    // The open page belongs to the first pick, as it does in a list of files.
    const next = new Set(picked.size ? picked : [activeNotesPage().id]);
    if (next.has(id) && next.size > 1) next.delete(id);
    else next.add(id);
    last = id;
    pick(next);
  }

  function pickTo(id) {
    const all = order();
    const start = all.indexOf(last && all.includes(last) ? last : activeNotesPage().id);
    const end = all.indexOf(id);
    pick(all.slice(Math.min(start, end), Math.max(start, end) + 1));
  }

  // In the order of the list, so moved pages stay in that order.
  const ids = () => order().filter(id => picked.has(id));

  function done(message) {
    const workspace = getNotesWorkspace();
    const section = activeNotesSection();
    if (!section.pages.length)
      service.createPage(activeNotesNotebook(), section.id, {
        title: 'New page'
      });
    if (!section.pages.some(page => page.id === workspace.activePageId)) workspace.activePageId = section.pages[0].id;
    picked.clear();
    persist();
    renderNotesWorkspace();
    if (message) say(message);
  }

  const otherSections = () => activeNotesNotebook().sections.filter(section => section !== activeNotesSection() && !section.protection);

  function move() {
    const { make, dialog } = window.BrightdeskFrame;
    const notebook = activeNotesNotebook();
    const places = otherSections();
    const list = make(
      'select',
      { className: 'notes-merge-list' },
      places.map(section => make('option', { value: section.id, text: section.title }))
    );
    const count = picked.size;
    dialog({
      title: `${count} pages`,
      content: [make('label', {}, ['Move page to section', list])],
      action: 'Move page',
      onAction: () => {
        try {
          saveActiveNotesPage();
          service.movePages(notebook, ids(), list.value, OWNER);
        } catch (error) {
          return error.message;
        }
        done(`${count} pages are now in ${places.find(section => section.id === list.value).title}`);
      }
    });
  }

  function remove() {
    const { dialog } = window.BrightdeskFrame;
    dialog({
      title: `${picked.size} pages`,
      content: [],
      action: 'Delete',
      onAction: () => {
        try {
          saveActiveNotesPage();
          service.recyclePages(activeNotesNotebook(), ids(), OWNER);
        } catch (error) {
          return error.message;
        }
        done();
        void syncNotesReminders();
      }
    });
  }

  async function duplicate() {
    await window.BrightdeskNotesPage.duplicate('page', ids());
    picked.clear();
    show();
  }

  function openMenu(event, id) {
    const spot = event.clientX || event.clientY ? { left: event.clientX, bottom: event.clientY } : event.target.getBoundingClientRect();
    const forAll = [
      ...(otherSections().length ? [{ caption: 'Move page', pick: move }] : []),
      { caption: 'Duplicate', pick: () => void duplicate() },
      { caption: 'Delete', pick: remove }
    ];
    window.BrightdeskFrame.menu({ getBoundingClientRect: () => spot }, 'Pages', [
      ...(picked.has(id) ? [] : [{ caption: 'Select page', pick: () => toggle(id) }]),
      ...(picked.size > 1 ? forAll : []),
      { caption: 'Clear selection', pick: () => pick([]) }
    ]);
  }

  // Pages in a section with a password are handled one at a time, because deleting them is for good.
  const canPick = () => !activeNotesSection()?.protection && !window.BrightdeskNotesLock.refuse();

  function start() {
    const list = $('notes-page-list');
    const idAt = event => event.target.closest?.('button[data-page-id]')?.dataset.pageId;
    list.addEventListener(
      'click',
      event => {
        const id = idAt(event);
        if (!id) return;
        const isPick = event.ctrlKey || event.metaKey || event.shiftKey;
        if (!isPick || !canPick()) {
          picked.clear();
          last = id;
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (event.shiftKey) pickTo(id);
        else toggle(id);
      },
      true
    );
    list.addEventListener(
      'contextmenu',
      event => {
        const id = idAt(event);
        // With one page picked, that page still has its own menu.
        if (!id || !picked.size || (picked.size === 1 && picked.has(id))) return;
        event.preventDefault();
        event.stopPropagation();
        openMenu(event, id);
      },
      true
    );
    list.addEventListener('keydown', event => {
      const id = idAt(event);
      if (!id) return;
      const withControl = event.ctrlKey || event.metaKey;
      if (withControl && event.key === ' ' && canPick()) toggle(id);
      else if (withControl && event.key.toLowerCase() === 'a' && canPick()) pick(order());
      else if (event.key === 'Escape' && picked.size) pick([]);
      else if (event.key === 'Delete' && picked.size > 1) remove();
      else return;
      event.preventDefault();
      event.stopPropagation();
    });
  }

  // The first pick can also start from the menu of a page, for a person without a keyboard.
  const begin = () => {
    if (!canPick()) return;
    pick([activeNotesPage().id]);
    last = activeNotesPage().id;
  };

  start();
  window.BrightdeskNotesPick = Object.freeze({ show, begin });
})();
