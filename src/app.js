const $ = (id) => document.getElementById(id);
const t = (key) => window.BrightdeskI18n.t(key);
const defaults = {
  pages: { title: 'Untitled document', html: '' },
  sheets: { title: 'Untitled spreadsheet', cells: Array.from({ length: 20 }, () => Array(12).fill('')) },
  slides: { title: 'Untitled presentation', slides: [{ title: 'Your presentation title', body: 'Add a subtitle or a few words to introduce your idea.' }], current: 0 },
  notes: { title: 'Untitled note', text: '' },
  todo: { title: 'My tasks', tasks: [] },
  lists: { title: 'My lists', lists: [] },
  forms: { title: 'My forms' },
  planner: { title: 'My plans' },
  database: { title: 'My database' },
  loop: { title: 'My workspace' }
};
const configs = {
  pages: { title: 'Brightdesk Pages', heading: 'Make room for your ideas.', desc: 'Write letters, reports and documents.' },
  sheets: { title: 'Brightdesk Sheets', heading: 'Make numbers make sense.', desc: 'Organise information, use formulas and build tables.' },
  slides: { title: 'Brightdesk Decks', heading: 'Bring your ideas to life.', desc: 'Build a presentation one slide at a time.' },
  notes: { title: 'Brightdesk Notes', heading: 'Catch that thought.', desc: 'Keep quick notes and reminders together.' },
  todo: { title: 'Brightdesk To Do', heading: 'Make time for what matters.', desc: 'Plan your day, keep track of tasks and celebrate what you finish.' },
  lists: { title: 'Brightdesk Lists', heading: 'Track the details that matter.', desc: 'Create structured lists, custom columns and records.' },
  forms: { title: 'Brightdesk Forms', heading: 'Ask. Collect. Understand.', desc: 'Create forms and surveys, then review responses.' },
  planner: { title: 'Brightdesk Planner', heading: 'Turn plans into progress.', desc: 'Organise work into buckets, tasks and priorities.' },
  database: { title: 'Brightdesk Database', heading: 'Give your information structure.', desc: 'Build tables, define fields and manage records on your device.' },
  loop: { title: 'Brightdesk Workspace', heading: 'Bring your work together.', desc: 'Create pages, notes, checklists and project information in one place.' }
};
const genericConfigs = Object.fromEntries((window.BrightdeskAppCatalog || []).filter(item => !['pages','sheets','slides','notes'].includes(item.id)).map(item => [item.id, { title: item.name, heading: item.name, desc: item.description }]));
const fullCatalog = window.BrightdeskAppCatalog || [];
const launchAppId = window.brightdesk.launchAppId || null;
const catalog = fullCatalog;
const installableCatalog = catalog.filter(item => item.availability === 'available');
const state = {
  app: launchAppId || 'pages', view: 'workspace', docs: structuredClone(defaults),
  todoView: 'my-day', todoQuery: '',
  selectedCell: { row: 0, col: 0 }, update: null, ribbonTab: 'home',
  installedApps: [], setupComplete: false, firstRunSelection: new Set(installableCatalog.map(item => item.id)),
  slideTheme: 'lavender', focusMode: false, editorZoom: 100, sheetZoom: 100,
  languageCatalog: [], installedLanguagePacks: [], spellCheckerLanguages: [], usesNativeMacSpellChecker: false,
  displayLanguage: 'en-AU', proofingLanguage: 'en-AU',
  installedDictionaries: [], dictionaryCatalogue: [], selectedDictionary: localStorage.getItem('brightdesk-selected-dictionary') || ''
};
const editor = $('editor'), sheetWrap = $('sheet-wrap'), slideWrap = $('slide-wrap'), notesWrap = $('notes-wrap');
const pageLayout = window.BrightdeskPageLayout;
const commonJsonStorage = window.BrightdeskCommonLibs;
if (!commonJsonStorage) throw new Error('Brightdesk common storage helper was not loaded.');

function clone(value) { return commonJsonStorage.cloneJsonValue(value); }
function activeDoc() { return state.docs[state.app]; }
const notesWorkspace = window.BrightdeskNotesWorkspace;
const notesAssets = window.BrightdeskNotesAssets;
if (!notesAssets) throw new Error('Brightdesk Notes attachment storage was not loaded.');
const notesMath = window.BrightdeskNotesMath;
if (!notesMath) throw new Error('Brightdesk Notes equation support was not loaded.');
const notesDiagrams = window.BrightdeskNotesDiagrams;
if (!notesDiagrams) throw new Error('Brightdesk Notes diagram support was not loaded.');
const notesImport = window.BrightdeskNotesImport;
if (!notesImport) throw new Error('Brightdesk Notes import support was not loaded.');
function activeNotePage() { return notesWorkspace.getActivePage(activeDoc()); }
function saveActiveNotePage() { const doc = activeDoc(), page = activeNotePage(); if (page) { page.title = $('doc-title').value || page.title; page.content = safeHtml($('notes-editor').innerHTML); page.tags = $('notes-tags').value.split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 30); doc.title = page.title; doc.text = page.content; notesWorkspace.updatePage(doc.workspace, page.id, { content: page.content, tags: page.tags }); } persist(); }
const NOTES_DRAG_TYPE = 'application/x-brightdesk-notes-item';
function enableNotesDragSource(element, item) {
  element.draggable = true;
  element.addEventListener('dragstart', event => {
    if (!event.dataTransfer) return;
    event.dataTransfer.setData(NOTES_DRAG_TYPE, JSON.stringify(item));
    event.dataTransfer.effectAllowed = 'move';
    element.classList.add('notes-dragging');
  });
  element.addEventListener('dragend', () => element.classList.remove('notes-dragging'));
}
function enableNotesDropTarget(element, target) {
  element.addEventListener('dragover', event => {
    if (!event.dataTransfer || !Array.from(event.dataTransfer.types || []).includes(NOTES_DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    element.classList.add('notes-drop-target');
  });
  element.addEventListener('dragleave', event => {
    if (!element.contains(event.relatedTarget)) element.classList.remove('notes-drop-target');
  });
  element.addEventListener('drop', event => {
    if (!event.dataTransfer) return;
    const raw = event.dataTransfer.getData(NOTES_DRAG_TYPE);
    if (!raw) return;
    event.preventDefault();
    event.stopPropagation();
    element.classList.remove('notes-drop-target');
    let item;
    try { item = JSON.parse(raw); }
    catch { setStatus('That item could not be moved'); return; }
    moveNotesTreeItem(item, target);
  });
}
function moveNotesTreeItem(item, target) {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc);
  try {
    if (item?.type === 'page' && typeof item.pageId === 'string') {
      if (target.type !== 'section' && target.type !== 'page') return;
      const parentId = target.type === 'page' ? target.parentId : null;
      const result = notesWorkspace.movePage(workspace, item.pageId, target.notebookId, target.sectionId, parentId);
      persist(); render();
      setStatus(`Moved ${result.pages.length} page(s) to ${target.bookTitle} · ${target.sectionTitle}`);
      return;
    }
    if (item?.type === 'notebook' && target.type === 'notebook' && typeof item.notebookId === 'string') {
      notesWorkspace.moveNotebook(workspace, item.notebookId, target.notebookId);
      persist(); render(); setStatus(`Moved notebook before ${target.notebookTitle}`);
      return;
    }
    if (item?.type === 'section' && typeof item.sectionId === 'string') {
      if (target.type === 'notebook') {
        const moved = notesWorkspace.moveSection(workspace, item.notebookId, item.sectionId, target.notebookId);
        persist(); render(); setStatus(`Moved section to ${target.notebookTitle}`);
        return;
      }
      if (target.type === 'section') {
        notesWorkspace.moveSection(workspace, item.notebookId, item.sectionId, target.notebookId, target.sectionId);
        persist(); render(); setStatus(`Moved section before ${target.sectionTitle}`);
      }
    }
  } catch (error) {
    setStatus(error.message || 'Could not move this notebook item');
  }
}
function renderNotesWorkspace() {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc), tree = $('notes-tree'), query = $('notes-search').value.trim();
  tree.replaceChildren();
  const openPage = page => {
    saveActiveNotePage();
    doc.activePageId = page.id;
    const found = notesWorkspace.findPage(workspace, page.id);
    doc.title = found.page.title;
    doc.text = found.page.content;
    render();
  };
  const appendPage = (node, depth, parent) => {
    const row = document.createElement('div'); row.className = 'notes-tree-page-row';
    row.style.paddingLeft = `${depth * 16}px`;
    enableNotesDragSource(row, { type: 'page', pageId: node.page.id });
    enableNotesDropTarget(row, { type: 'page', notebookId: notesWorkspace.findPage(workspace, node.page.id).book.id,
      sectionId: notesWorkspace.findPage(workspace, node.page.id).section.id,
      bookTitle: notesWorkspace.findPage(workspace, node.page.id).book.title,
      sectionTitle: notesWorkspace.findPage(workspace, node.page.id).section.title,
      parentId: node.page.id });
    const hasChildren = node.children.length > 0;
    if (hasChildren) {
      const toggle = document.createElement('button'); toggle.type = 'button';
      toggle.className = 'notes-tree-toggle'; toggle.textContent = '▾';
      toggle.setAttribute('aria-label', `Collapse ${node.page.title}`);
      toggle.setAttribute('aria-expanded', 'true');
      row.append(toggle);
      const children = document.createElement('div'); children.className = 'notes-tree-children';
      toggle.addEventListener('click', () => {
        children.hidden = !children.hidden;
        toggle.textContent = children.hidden ? '▸' : '▾';
        toggle.setAttribute('aria-expanded', String(!children.hidden));
        toggle.setAttribute('aria-label', `${children.hidden ? 'Expand' : 'Collapse'} ${node.page.title}`);
      });
      const button = document.createElement('button'); button.type = 'button'; button.className = 'notes-tree-page';
      button.textContent = node.page.title; button.setAttribute('role','treeitem');
      button.setAttribute('aria-current',String(node.page.id === doc.activePageId));
      button.classList.toggle('active', node.page.id === doc.activePageId);
      button.addEventListener('click', () => openPage(node.page));
      const rename = document.createElement('button'); rename.type = 'button'; rename.className = 'notes-tree-manage';
      rename.textContent = 'Rename'; rename.setAttribute('aria-label', `Rename page ${node.page.title}`);
      rename.addEventListener('click', () => renameNotesPage(node.page.id));
      const move = document.createElement('button'); move.type = 'button'; move.className = 'notes-tree-manage';
      move.textContent = 'Move'; move.setAttribute('aria-label', `Move page ${node.page.title} to another section`);
      move.addEventListener('click', () => moveNotesPage(node.page.id));
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'notes-tree-manage notes-tree-delete';
      remove.textContent = 'Delete'; remove.setAttribute('aria-label', `Delete page ${node.page.title}`);
      remove.addEventListener('click', () => deleteNotesPage(node.page.id));
      row.append(button, rename, move, remove); parent.append(row); parent.append(children);
      node.children.forEach(child => appendPage(child, depth + 1, children));
    } else {
      const spacer = document.createElement('span'); spacer.className = 'notes-tree-toggle-spacer'; row.append(spacer);
      const button = document.createElement('button'); button.type = 'button'; button.className = 'notes-tree-page';
      button.textContent = node.page.title; button.setAttribute('role','treeitem');
      button.setAttribute('aria-current',String(node.page.id === doc.activePageId));
      button.classList.toggle('active', node.page.id === doc.activePageId);
      button.addEventListener('click', () => openPage(node.page));
      const rename = document.createElement('button'); rename.type = 'button'; rename.className = 'notes-tree-manage';
      rename.textContent = 'Rename'; rename.setAttribute('aria-label', `Rename page ${node.page.title}`);
      rename.addEventListener('click', () => renameNotesPage(node.page.id));
      const move = document.createElement('button'); move.type = 'button'; move.className = 'notes-tree-manage';
      move.textContent = 'Move'; move.setAttribute('aria-label', `Move page ${node.page.title} to another section`);
      move.addEventListener('click', () => moveNotesPage(node.page.id));
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'notes-tree-manage notes-tree-delete';
      remove.textContent = 'Delete'; remove.setAttribute('aria-label', `Delete page ${node.page.title}`);
      remove.addEventListener('click', () => deleteNotesPage(node.page.id));
      row.append(button, rename, move, remove); parent.append(row);
    }
  };
  const results = query ? notesWorkspace.searchPages(workspace, query) : null;
  workspace.notebooks.forEach(book => {
    const bookHeading = document.createElement('div'); bookHeading.className = 'notes-tree-group';
    enableNotesDragSource(bookHeading, { type: 'notebook', notebookId: book.id });
    enableNotesDropTarget(bookHeading, { type: 'notebook', notebookId: book.id, notebookTitle: book.title });
    const bookTitle = document.createElement('span'); bookTitle.textContent = book.title;
    const renameBook = document.createElement('button'); renameBook.type = 'button'; renameBook.className = 'notes-tree-manage';
    renameBook.textContent = 'Rename'; renameBook.setAttribute('aria-label', `Rename notebook ${book.title}`);
    renameBook.addEventListener('click', () => renameNotesNotebook(book.id));
    const removeBook = document.createElement('button'); removeBook.type = 'button'; removeBook.className = 'notes-tree-manage notes-tree-delete';
    removeBook.textContent = 'Delete'; removeBook.disabled = workspace.notebooks.length <= 1;
    removeBook.setAttribute('aria-label', `Delete notebook ${book.title}`);
    removeBook.title = workspace.notebooks.length <= 1 ? 'Keep at least one notebook' : 'Move this notebook to Recently deleted';
    removeBook.addEventListener('click', () => deleteNotesNotebook(book.id));
    bookHeading.append(bookTitle, renameBook, removeBook); bookHeading.setAttribute('role','group'); tree.append(bookHeading);
    book.sections.forEach(section => {
      const sectionHeading = document.createElement('div'); sectionHeading.className = 'notes-tree-section';
      enableNotesDragSource(sectionHeading, { type: 'section', notebookId: book.id, sectionId: section.id });
      enableNotesDropTarget(sectionHeading, { type: 'section', notebookId: book.id, sectionId: section.id,
        bookTitle: book.title, sectionTitle: section.title });
      const sectionTitle = document.createElement('span'); sectionTitle.textContent = section.title;
      const renameSection = document.createElement('button'); renameSection.type = 'button'; renameSection.className = 'notes-tree-manage';
      renameSection.textContent = 'Rename'; renameSection.setAttribute('aria-label', `Rename section ${section.title}`);
      renameSection.addEventListener('click', () => renameNotesSection(book.id, section.id));
      const moveSectionButton = document.createElement('button'); moveSectionButton.type = 'button'; moveSectionButton.className = 'notes-tree-manage';
      moveSectionButton.textContent = 'Move'; moveSectionButton.setAttribute('aria-label', `Move section ${section.title} to another notebook`);
      moveSectionButton.addEventListener('click', () => moveNotesSection(book.id, section.id));
      const removeSection = document.createElement('button'); removeSection.type = 'button'; removeSection.className = 'notes-tree-manage notes-tree-delete';
      removeSection.textContent = 'Delete'; removeSection.disabled = book.sections.length <= 1;
      removeSection.setAttribute('aria-label', `Delete section ${section.title}`);
      removeSection.title = book.sections.length <= 1 ? 'Keep at least one section in this notebook' : 'Move this section to Recently deleted';
      removeSection.addEventListener('click', () => deleteNotesSection(book.id, section.id));
      sectionHeading.append(sectionTitle, renameSection, moveSectionButton, removeSection); tree.append(sectionHeading);
      if (results) {
        results.filter(item => item.notebookId === book.id && item.sectionId === section.id).forEach(item => {
          appendPage({ page: item.page, children: [] }, 0, tree);
        });
      } else {
        notesWorkspace.buildPageTree(section.pages).forEach(node => appendPage(node, 0, tree));
      }
    });
  });
  renderNotesRecycleBin(workspace);
  const active = activeNotePage(), found = active && notesWorkspace.findPage(workspace, active.id);
  $('notes-page-title').textContent = active?.title || 'Untitled page';
  $('notes-page-location').textContent = found ? `${found.book.title} · ${found.section.title}` : '';
  $('notes-editor').innerHTML = safeHtml(active?.content || ''); $('notes-tags').value = (active?.tags || []).join(', ');
  notesAssets.revokeObjectUrls();
  if (active?.id) notesAssets.hydrate($('notes-editor'), active.id).catch(error => setStatus(error.message || 'Could not load this page attachment.'));
  $('doc-title').value = active?.title || doc.title || 'Untitled page';
  $('notes-add-section').disabled = !found;
  $('notes-add-page').disabled = !found;
}
function renameNotesNotebook(notebookId) {
  const workspace = notesWorkspace.ensureWorkspace(activeDoc());
  const book = workspace.notebooks.find(item => item.id === notebookId);
  if (!book) return;
  const title = window.prompt('Rename notebook:', book.title);
  if (!title || !title.trim()) return;
  book.title = title.trim().slice(0, 160);
  persist(); render(); setStatus('Notebook renamed');
}
function renameNotesSection(notebookId, sectionId) {
  const workspace = notesWorkspace.ensureWorkspace(activeDoc());
  const book = workspace.notebooks.find(item => item.id === notebookId);
  const section = book?.sections.find(item => item.id === sectionId);
  if (!section) return;
  const title = window.prompt('Rename section:', section.title);
  if (!title || !title.trim()) return;
  section.title = title.trim().slice(0, 160);
  persist(); render(); setStatus('Section renamed');
}
function moveNotesSection(notebookId, sectionId) {
  const workspace = notesWorkspace.ensureWorkspace(activeDoc());
  const targets = workspace.notebooks.filter(book => book.id !== notebookId);
  if (!targets.length) { setStatus('Create another notebook before moving a section'); return; }
  const source = workspace.notebooks.find(book => book.id === notebookId);
  const section = source?.sections.find(item => item.id === sectionId);
  if (!section) return;
  const choices = targets.map((book, index) => `${index + 1}. ${book.title}`).join('\\n');
  const selected = window.prompt(`Move "${section.title}" to which notebook?\\n${choices}\\n\\nEnter a number:`, '1');
  if (!selected) return;
  const index = Number(selected) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= targets.length) { setStatus('That notebook number is not in the list'); return; }
  try {
    notesWorkspace.moveSection(workspace, notebookId, sectionId, targets[index].id);
    persist(); render(); setStatus(`Moved section to ${targets[index].title}`);
  } catch (error) { setStatus(error.message || 'Could not move this section'); }
}
function moveNotesPage(pageId) {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc), found = notesWorkspace.findPage(workspace, pageId);
  if (!found) return;
  const targets = workspace.notebooks.flatMap(book => book.sections.map(section => ({ book, section })))
    .filter(target => target.section.id !== found.section.id);
  if (!targets.length) { setStatus('Create another section before moving a page'); return; }
  const choices = targets.map((target, index) => `${index + 1}. ${target.book.title} · ${target.section.title}`).join('\\n');
  const selected = window.prompt(`Move "${found.page.title}" and its subpages to which section?\\n${choices}\\n\\nEnter a number:`, '1');
  if (!selected) return;
  const index = Number(selected) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= targets.length) { setStatus('That section number is not in the list'); return; }
  try {
    const target = targets[index];
    const result = notesWorkspace.movePage(workspace, pageId, target.book.id, target.section.id);
    persist(); render(); setStatus(`Moved ${result.pages.length} page(s) to ${target.book.title} · ${target.section.title}`);
  } catch (error) { setStatus(error.message || 'Could not move this page'); }
}
function renameNotesPage(pageId) {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc), found = notesWorkspace.findPage(workspace, pageId);
  if (!found) return;
  const title = window.prompt('Rename page:', found.page.title);
  if (!title || !title.trim()) return;
  notesWorkspace.updatePage(workspace, pageId, { title: title.trim().slice(0, 160) });
  if (doc.activePageId === pageId) doc.title = found.page.title;
  persist(); render(); setStatus('Page renamed');
}
function selectNotesPageAfterRemoval(doc, workspace, removedPageIds) {
  if (!removedPageIds.has(doc.activePageId)) return;
  let next = workspace.notebooks.flatMap(book => book.sections.flatMap(section => section.pages))
    .find(page => !removedPageIds.has(page.id));
  if (!next) {
    const book = workspace.notebooks[0] || notesWorkspace.createNotebook(workspace, 'My notebook');
    const section = book.sections[0] || notesWorkspace.createSection(workspace, book.id, 'General');
    next = notesWorkspace.createPage(workspace, book.id, section.id, 'New page');
  }
  doc.activePageId = next.id;
  doc.title = next.title;
  doc.text = next.content;
}
function deleteNotesSection(notebookId, sectionId) {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc);
  const book = workspace.notebooks.find(item => item.id === notebookId);
  const section = book?.sections.find(item => item.id === sectionId);
  if (!book || !section) return;
  if (book.sections.length <= 1) { setStatus('Keep at least one section in each notebook'); return; }
  const pageCount = section.pages.length;
  const message = pageCount
    ? `Move the section "${section.title}" and its ${pageCount} page(s) to Recently deleted?`
    : `Move the empty section "${section.title}" to Recently deleted?`;
  if (!window.confirm(message)) return;
  try {
    const entry = notesWorkspace.deleteSection(workspace, notebookId, sectionId);
    selectNotesPageAfterRemoval(doc, workspace, new Set(entry.pages.map(page => page.id)));
    persist(); render(); setStatus('Section moved to Recently deleted');
  } catch (error) { setStatus(error.message || 'Could not delete this section'); }
}
function deleteNotesNotebook(notebookId) {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc);
  const book = workspace.notebooks.find(item => item.id === notebookId);
  if (!book) return;
  if (workspace.notebooks.length <= 1) { setStatus('Keep at least one notebook'); return; }
  const pages = book.sections.flatMap(section => section.pages);
  const pageCount = pages.length, sectionCount = book.sections.length;
  const message = `Move notebook "${book.title}" with ${sectionCount} section(s) and ${pageCount} page(s) to Recently deleted?`;
  if (!window.confirm(message)) return;
  try {
    const entry = notesWorkspace.deleteNotebook(workspace, notebookId);
    selectNotesPageAfterRemoval(doc, workspace, new Set(entry.pages.map(page => page.id)));
    persist(); render(); setStatus('Notebook moved to Recently deleted');
  } catch (error) { setStatus(error.message || 'Could not delete this notebook'); }
}
function deleteNotesPage(pageId) {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc), found = notesWorkspace.findPage(workspace, pageId);
  if (!found) return;
  const pageIds = new Set([pageId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const page of found.section.pages) {
      if (page.parentId && pageIds.has(page.parentId) && !pageIds.has(page.id)) { pageIds.add(page.id); changed = true; }
    }
  }
  const count = pageIds.size;
  if (!window.confirm(`Move "${found.page.title}" and ${count - 1} subpage(s) to Recently deleted?`)) return;
  const entry = notesWorkspace.deletePage(workspace, pageId);
  if (pageIds.has(doc.activePageId)) {
    const remaining = workspace.notebooks.flatMap(book => book.sections.flatMap(section => section.pages));
    let next = remaining[0] || null;
    if (!next) {
      const book = workspace.notebooks.find(item => item.id === entry.notebookId) || workspace.notebooks[0];
      const section = book?.sections.find(item => item.id === entry.sectionId) || book?.sections[0];
      if (book && section) next = notesWorkspace.createPage(workspace, book.id, section.id, 'New page');
    }
    doc.activePageId = next?.id || null;
    doc.title = next?.title || 'Untitled page';
    doc.text = next?.content || '';
  }
  persist(); render(); setStatus('Page moved to Recently deleted');
}
function renderNotesRecycleBin(workspace) {
  const host = $('notes-recycle-bin-items');
  const emptyButton = $('notes-empty-recycle-bin');
  if (!host || !emptyButton) return;
  host.replaceChildren();
  const entries = Array.isArray(workspace.recycleBin) ? workspace.recycleBin : [];
  emptyButton.disabled = entries.length === 0;
  if (!entries.length) {
    const empty = document.createElement('p'); empty.textContent = 'Nothing has been deleted.'; host.append(empty); return;
  }
  entries.forEach(entry => {
    const row = document.createElement('div'); row.className = 'notes-recycle-bin-entry';
    const description = document.createElement('div'); description.className = 'notes-recycle-bin-description';
    const rootPage = entry.pages.find(page => page.id === entry.rootPageId) || entry.pages[0];
    const title = document.createElement('strong');
    title.textContent = entry.kind === 'notebook' ? `Notebook: ${entry.title || 'Untitled notebook'}`
      : entry.kind === 'section' ? `Section: ${entry.title || rootPage?.title || 'Untitled section'}`
      : rootPage?.title || 'Deleted page';
    const sectionCount = entry.kind === 'notebook' ? (entry.sections || []).length : entry.kind === 'section' ? 1 : 0;
    const metaParts = [];
    if (sectionCount) metaParts.push(`${sectionCount} section(s)`);
    metaParts.push(`${entry.pages.length} page(s)`);
    metaParts.push(new Date(entry.deletedAt).toLocaleString());
    const meta = document.createElement('small'); meta.textContent = metaParts.join(' · ');
    description.append(title, meta);
    const actions = document.createElement('div'); actions.className = 'notes-recycle-bin-actions';
    const restore = document.createElement('button'); restore.type = 'button'; restore.className = 'notes-tree-manage';
    restore.textContent = 'Restore'; restore.addEventListener('click', () => restoreNotesRecycleEntry(entry.id));
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'notes-tree-manage notes-tree-delete';
    remove.textContent = 'Delete forever'; remove.addEventListener('click', () => permanentlyDeleteNotesEntry(entry.id));
    actions.append(restore, remove); row.append(description, actions); host.append(row);
  });
}
function restoreNotesRecycleEntry(entryId) {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc);
  const entry = workspace.recycleBin.find(item => item.id === entryId);
  try {
    const page = notesWorkspace.restoreDeletedPage(workspace, entryId);
    if (page) { doc.activePageId = page.id; doc.title = page.title; doc.text = page.content; }
    const message = entry?.kind === 'notebook' ? 'Notebook restored'
      : entry?.kind === 'section' ? 'Section restored' : 'Deleted page restored';
    persist(); render(); setStatus(message);
  } catch (error) { setStatus(error.message || 'Could not restore this item'); }
}
async function permanentlyDeleteNotesEntry(entryId) {
  const workspace = notesWorkspace.ensureWorkspace(activeDoc());
  const entry = workspace.recycleBin.find(item => item.id === entryId);
  const subject = entry?.kind === 'notebook' ? 'this notebook' : entry?.kind === 'section' ? 'this section' : 'these pages';
  if (!entry || !window.confirm(`Permanently delete ${subject}, its pages and their attached files? This cannot be undone.`)) return;
  try {
    for (const page of entry.pages) await notesAssets.deletePageAttachments(page.id);
    notesWorkspace.permanentlyDeletePage(workspace, entryId);
    persist(); render(); setStatus('Deleted content and its attachments permanently removed');
  } catch (error) { setStatus(error.message || 'Could not permanently delete these pages'); }
}
async function emptyNotesRecycleBin() {
  const workspace = notesWorkspace.ensureWorkspace(activeDoc());
  if (!workspace.recycleBin.length || !window.confirm('Permanently delete every page in Recently deleted and all of their attached files? This cannot be undone.')) return;
  try {
    for (const entry of workspace.recycleBin) for (const page of entry.pages) await notesAssets.deletePageAttachments(page.id);
    notesWorkspace.emptyRecycleBin(workspace);
    persist(); render(); setStatus('Recently deleted is empty');
  } catch (error) { setStatus(error.message || 'Could not empty Recently deleted'); }
}
function addNotesNotebook() {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc);
  const title = window.prompt('Notebook name', 'New notebook');
  if (title === null) return;
  const book = notesWorkspace.createNotebook(workspace, title);
  const section = notesWorkspace.createSection(workspace, book.id, 'General');
  const page = notesWorkspace.createPage(workspace, book.id, section.id, 'Welcome');
  doc.activePageId = page.id; doc.title = page.title; doc.text = '';
  persist(); render(); setStatus('Notebook created');
}
function addNotesSection() {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc), found = notesWorkspace.findPage(workspace, doc.activePageId);
  if (!found) return;
  const title = window.prompt('Section name', 'New section');
  if (title === null) return;
  const section = notesWorkspace.createSection(workspace, found.book.id, title);
  const page = notesWorkspace.createPage(workspace, found.book.id, section.id, 'New page');
  doc.activePageId = page.id; doc.title = page.title; doc.text = '';
  persist(); render(); setStatus('Section created');
}
function addNotesPage(parentId = null) { const doc=activeDoc(),workspace=notesWorkspace.ensureWorkspace(doc),found=notesWorkspace.findPage(workspace,doc.activePageId); if(!found)return; const page=notesWorkspace.createPage(workspace,found.book.id,found.section.id,parentId ? 'New subpage' : 'New page',parentId);doc.activePageId=page.id;doc.title=page.title;doc.text='';persist();render(); }
function openNotesPage(pageId) {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc), found = notesWorkspace.findPage(workspace, pageId);
  if (!found) { setStatus('That linked page could not be found'); return; }
  saveActiveNotePage(); doc.activePageId = found.page.id; doc.title = found.page.title; doc.text = found.page.content; render();
}
function linkNotesPage() {
  const doc = activeDoc(), workspace = notesWorkspace.ensureWorkspace(doc), editor = $('notes-editor');
  const pages = workspace.notebooks.flatMap(book => book.sections.flatMap(section => section.pages.map(page => ({...page, location: book.title + ' · ' + section.title}))));
  if (!pages.length) return;
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount || selection.isCollapsed) { setStatus('Select text first, then add the page link'); return; }
  const savedRange = selection.getRangeAt(0).cloneRange();
  const title = window.prompt('Enter the exact title of the page to link to:', pages.map(page => page.title).join(', '));
  if (!title) return;
  const matches = pages.filter(page => page.title.toLocaleLowerCase() === title.trim().toLocaleLowerCase());
  if (matches.length !== 1) { setStatus(matches.length ? 'More than one page has that title; rename one first' : 'No page with that title was found'); return; }
  editor.focus();
  selection.removeAllRanges(); selection.addRange(savedRange);
  document.execCommand('createLink', false, `#notes-page-${encodeURIComponent(matches[0].id)}`);
  saveActiveNotePage();
}
function saveNotesPageVersion() {
  saveActiveNotePage();
  const page = activeNotePage();
  if (!page) return;
  const version = notesWorkspace.savePageVersion(activeDoc().workspace, page.id);
  persist();
  setStatus(`Version saved: ${new Date(version.savedAt).toLocaleString()}`);
}
function showNotesPageHistory() {
  saveActiveNotePage();
  const page = activeNotePage();
  if (!page) return;
  const versions = notesWorkspace.listPageVersions(activeDoc().workspace, page.id);
  if (!versions.length) { setStatus('No saved versions yet. Choose Save version first.'); return; }
  const choices = versions.map((version, index) => `${index + 1}. ${new Date(version.savedAt).toLocaleString()} — ${version.title}`).join('\\n');
  const selected = window.prompt(`Saved page versions (newest first):\\n${choices}\\n\\nEnter a version number to restore, or Cancel:`);
  if (!selected) return;
  const index = Number(selected) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= versions.length) { setStatus('That version number is not in the list'); return; }
  if (!window.confirm('Restore this version? The current page will first be saved as a version.')) return;
  notesWorkspace.restorePageVersion(activeDoc().workspace, page.id, versions[index].id);
  activeDoc().title = page.title; activeDoc().text = page.content;
  persist(); render(); setStatus('Page version restored');
}
function formatNote(command, value = null) { $('notes-editor').focus(); document.execCommand(command, false, value); saveActiveNotePage(); }
function insertNoteHtml(html) { $('notes-editor').focus(); document.execCommand('insertHTML', false, html); saveActiveNotePage(); }
function insertNoteEquation() {
  const source = window.prompt('Enter an equation using a simple TeX format:', '\\frac{a}{b}');
  if (!source) return;
  try {
    insertNoteHtml(notesMath.texToMathML(source));
    setStatus('Equation inserted');
  } catch (error) {
    setStatus(error.message || 'Could not insert this equation');
  }
}
function insertNoteDiagram() {
  const editor = $('notes-editor'), page = activeNotePage();
  if (!page) { setStatus('Open a Notes page before inserting a diagram'); return; }
  const selection = window.getSelection();
  const savedRange = selection && selection.rangeCount && editor.contains(selection.anchorNode)
    ? selection.getRangeAt(0).cloneRange() : null;
  const dialog = document.createElement('dialog'); dialog.className = 'notes-diagram-dialog';
  const heading = document.createElement('h2'); heading.textContent = 'Create a diagram or chart';
  const hint = document.createElement('p'); hint.textContent = 'Choose a sample or write supported Mermaid-style flowchart, pie chart or X/Y chart text. Everything is rendered on this device.';
  const examples = {
    flowchart: 'flowchart TD\nA[Start] --> B[Gather ideas]\nB --> C{Ready?}\nC -->|Yes| D[Done]\nC -->|No| E[Revise]\nE --> B',
    pie: 'pie showData\ntitle "Device share"\n"Desktop" : 55\n"Mobile" : 35\n"Tablet" : 10',
    bar: 'xychart-beta\ntitle "Monthly totals"\nx-axis "Month" [Jan, Feb, Mar, Apr]\ny-axis "Items" 0 --> 100\nbar [18, 34, 58, 82]',
    line: 'xychart-beta\ntitle "Weekly progress"\nx-axis [Mon, Tue, Wed, Thu, Fri]\ny-axis "Progress" 0 --> 100\nline [12, 25, 40, 68, 90]'
  };
  const exampleRow = document.createElement('label'); exampleRow.className = 'notes-diagram-example';
  exampleRow.append(document.createTextNode('Example '));
  const examplePicker = document.createElement('select'); examplePicker.setAttribute('aria-label', 'Diagram or chart example');
  [['flowchart','Flowchart'],['pie','Pie chart'],['bar','Bar chart'],['line','Line chart']].forEach(([value,label]) => {
    const option = document.createElement('option'); option.value = value; option.textContent = label; examplePicker.append(option);
  });
  exampleRow.append(examplePicker);
  const source = document.createElement('textarea'); source.className = 'notes-diagram-source';
  source.setAttribute('aria-label', 'Diagram or chart source'); source.spellcheck = false;
  source.value = examples.flowchart;
  const previewHeading = document.createElement('h3'); previewHeading.textContent = 'Preview';
  const preview = document.createElement('div'); preview.className = 'notes-diagram-preview';
  const previewImage = document.createElement('img'); previewImage.alt = 'Diagram or chart preview';
  preview.append(previewImage);
  const tools = document.createElement('div'); tools.className = 'notes-diagram-actions';
  const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'secondary'; cancel.textContent = 'Cancel';
  const draw = document.createElement('button'); draw.type = 'button'; draw.className = 'secondary'; draw.textContent = 'Preview';
  const insert = document.createElement('button'); insert.type = 'button'; insert.className = 'primary'; insert.textContent = 'Insert';
  insert.disabled = true;
  tools.append(cancel, draw, insert);
  examplePicker.addEventListener('change', () => { source.value = examples[examplePicker.value]; setPreview(); });
  dialog.append(heading, hint, exampleRow, source, previewHeading, preview, tools);
  document.body.append(dialog);
  let renderedSvg = '', previewUrl = '';
  const setPreview = () => {
    try {
      renderedSvg = notesDiagrams.flowchartToSvg(source.value);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(new Blob([renderedSvg], { type: 'image/svg+xml;charset=utf-8' }));
      previewImage.src = previewUrl; insert.disabled = false;
      setStatus('Diagram or chart preview ready');
    } catch (error) {
      renderedSvg = ''; insert.disabled = true;
      setStatus(error.message || 'Could not draw this diagram or chart');
    }
  };
  draw.addEventListener('click', setPreview);
  source.addEventListener('input', () => { insert.disabled = true; renderedSvg = ''; });
  cancel.addEventListener('click', () => dialog.close());
  const cleanup = () => { if (previewUrl) URL.revokeObjectURL(previewUrl); dialog.remove(); };
  dialog.addEventListener('close', cleanup, { once: true });
  dialog.addEventListener('cancel', event => { event.preventDefault(); dialog.close(); });
  insert.addEventListener('click', async () => {
    if (!renderedSvg) return;
    insert.disabled = true; insert.textContent = 'Inserting…';
    let svgUrl = '';
    try {
      svgUrl = URL.createObjectURL(new Blob([renderedSvg], { type: 'image/svg+xml;charset=utf-8' }));
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('The diagram preview could not be converted to an image.'));
        image.src = svgUrl;
      });
      const scale = Math.min(1, 4096 / image.naturalWidth, 4096 / image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image conversion is not available in this environment.');
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not save the diagram or chart image.')), 'image/png'));
      const file = new File([blob], 'Brightdesk-Notes-Diagram.png', { type: 'image/png' });
      await insertNotesAssetFile(page, file, true, savedRange);
      dialog.close(); setStatus('Diagram or chart inserted and saved on this device');
    } catch (error) {
      insert.disabled = false; insert.textContent = 'Insert diagram';
      setStatus(error.message || 'Could not insert this flowchart');
    } finally {
      if (svgUrl) URL.revokeObjectURL(svgUrl);
    }
  });
  dialog.showModal();
  setPreview();
}
function setStatus(message) { $('save-status').textContent = message; }
function persist() {
  try { commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-docs-v3', state.docs); setStatus('Saved on this device'); }
  catch (error) { setStatus('Could not save locally'); console.error(error); }
}
function loadLocal() {
  try {
    const stored = commonJsonStorage.readJsonValue(localStorage, 'brightdesk-docs-v3', {
      fallbackKeys: ['brightdesk-docs-v2'],
      fallbackValue: null
    });
    if (stored && typeof stored === 'object') state.docs = { ...clone(defaults), ...stored };
    const appSetup = commonJsonStorage.readJsonValue(localStorage, 'brightdesk-app-setup-v1', { fallbackValue: null });
    if (appSetup && Array.isArray(appSetup.installedApps)) {
      state.installedApps = launchAppId ? [launchAppId] : appSetup.installedApps.filter(id => installableCatalog.some(item => item.id === id));
      state.setupComplete = launchAppId ? true : appSetup.setupComplete === true && state.installedApps.length > 0;
    } else {
      // Fresh installs start with every app that is already bundled in Brightdesk.
      // Users should not have to complete a second app-selection wizard after setup.
      state.installedApps = launchAppId ? [launchAppId] : installableCatalog.map(item => item.id);
      state.setupComplete = state.installedApps.length > 0;
      if (!launchAppId) saveAppSetup();
    }
    if (launchAppId) { state.app = launchAppId; state.view = 'workspace'; }
    else if (!state.setupComplete) state.view = 'manager';
    else if (!installedApp(state.app)) state.app = state.installedApps[0] || 'pages';
    state.displayLanguage = localStorage.getItem('brightdesk-display-language') || 'en-AU';
    state.proofingLanguage = localStorage.getItem('brightdesk-proofing-language') || state.displayLanguage;
  } catch (error) { console.warn('Local project or app settings could not be read.', error); state.view = 'manager'; }
}
function saveAppSetup() {
  commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-app-setup-v1', { installedApps: state.installedApps, setupComplete: state.setupComplete });
}
function installedApp(id) { return state.installedApps.includes(id); }
function appLabel(id) { return catalog.find(item => item.id === id)?.name || id; }

function safeHtml(html) {
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const allowed = new Set(['P','DIV','H1','H2','H3','STRONG','B','EM','I','U','S','STRIKE','DEL','CODE','PRE','UL','OL','LI','BLOCKQUOTE','BR','SPAN','TABLE','THEAD','TBODY','TFOOT','TR','TD','TH','HR','A','IMG','INPUT','MATH','MROW','MI','MN','MO','MTEXT','MFRAC','MSQRT','MROOT','MSUP','MSUB','MSUBSUP','MSPACE']);
  const walk = (node) => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const tagName = String(child.tagName || '').toUpperCase();
        if (!allowed.has(tagName)) { child.replaceWith(document.createTextNode(child.textContent || '')); return; }
        if (tagName === 'INPUT' && !(child.getAttribute('type') === 'checkbox' && child.getAttribute('data-note-task') === 'true')) {
          child.replaceWith(document.createTextNode(''));
          return;
        }
        [...child.attributes].forEach(attr => {
          const isCell = tagName === 'TD' || tagName === 'TH';
          const isSpan = isCell && (attr.name === 'colspan' || attr.name === 'rowspan') && /^[1-9]\d{0,2}$/.test(attr.value) && Number(attr.value) <= 100;
          const isNotesPageLink = tagName === 'A' && attr.name === 'href' && /^#notes-page-[a-zA-Z0-9%_-]{1,160}$/.test(attr.value);
          const isExternalLink = tagName === 'A' && attr.name === 'href' && /^https?:\/\//i.test(attr.value);
          const isAssetId = ['A','IMG'].includes(tagName) && attr.name === 'data-note-asset-id' && /^note-asset-[a-z0-9-]{8,80}$/i.test(attr.value);
          const isAssetName = tagName === 'A' && attr.name === 'data-note-asset-name' && attr.value.length <= 180;
          const isImageAlt = tagName === 'IMG' && attr.name === 'alt' && attr.value.length <= 500;
          const isTaskType = tagName === 'INPUT' && attr.name === 'type' && attr.value === 'checkbox';
          const isTaskMarker = tagName === 'INPUT' && attr.name === 'data-note-task' && attr.value === 'true';
          const isTaskChecked = tagName === 'INPUT' && attr.name === 'checked';
          const isTaskLabel = tagName === 'INPUT' && attr.name === 'aria-label' && attr.value.length <= 120;
          const isTaskEditable = tagName === 'INPUT' && attr.name === 'contenteditable' && attr.value === 'false';
          if (!isSpan && !isNotesPageLink && !isExternalLink && !isAssetId && !isAssetName && !isImageAlt && !isTaskType && !isTaskMarker && !isTaskChecked && !isTaskLabel && !isTaskEditable) child.removeAttribute(attr.name);
        });
        walk(child);
      } else if (child.nodeType !== Node.TEXT_NODE) child.remove();
    });
  };
  walk(parsed.body); return parsed.body.innerHTML;
}
function letter(n) { let result = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result; return result; }
function cellRaw(row, col) { return String(activeDoc().cells?.[row]?.[col] ?? ''); }
function cellNumeric(row, col) { return window.BrightdeskFormula.calculateCell(activeDoc().cells || [], row, col); }
function colIndex(label) { return window.BrightdeskFormula.columnIndex(label); }
const ribbonTabs = {
  pages: ['home', 'insert', 'layout', 'review', 'view'],
  sheets: ['home', 'insert', 'formulas', 'data', 'view'],
  slides: ['home', 'insert', 'design', 'slideShow', 'view'],
  notes: ['home', 'insert', 'view']
};
function ribbonGroup(toolbar, label) {
  const group = document.createElement('div'); group.className = 'ribbon-group';
  const commands = document.createElement('div'); commands.className = 'ribbon-command-row';
  const caption = document.createElement('span'); caption.className = 'ribbon-group-label'; caption.textContent = label;
  group.append(commands, caption); toolbar.append(group); return commands;
}
function renderRibbonTabs() {
  const tabs = $('ribbon-tabs'); tabs.innerHTML = '';
  (ribbonTabs[state.app] || ['home']).forEach(tabKey => {
    const tab = t(`ribbon.${tabKey}`);
    const button = document.createElement('button'); button.className = 'ribbon-tab'; button.textContent = tab;
    button.setAttribute('role', 'tab'); button.setAttribute('aria-selected', String(state.ribbonTab === tabKey));
    button.classList.toggle('active', state.ribbonTab === tabKey);
    button.addEventListener('click', () => { state.ribbonTab = tabKey; renderToolbar(); }); tabs.append(button);
  });
}
function renderToolbar() {
  const toolbar = $('toolbar'); toolbar.innerHTML = ''; renderRibbonTabs();
  const label = (key) => t(`common.${key}`);
  const group = (key) => ribbonGroup(toolbar, label(key));
  const addButton = (container, label, action, title = label) => {
    const button = document.createElement('button'); button.className = 'tool'; button.textContent = label; button.title = title;
    button.addEventListener('click', action); container.append(button); return button;
  };
  const app = state.app, tab = state.ribbonTab;
  if (app === 'pages') {
    if (tab === 'home') {
      const font = group('text');
      [[label('bold'),'bold'],[label('italic'),'italic'],[label('underline'),'underline'],[label('heading1'),'heading'],[label('heading2'),'subheading']].forEach(([label, cmd]) => addButton(font, label, () => {
        editor.focus(); if (cmd === 'heading') document.execCommand('formatBlock', false, 'H1'); else if (cmd === 'subheading') document.execCommand('formatBlock', false, 'H2'); else document.execCommand(cmd); persist();
      }, label));
      const para = group('paragraph');
      addButton(para, label('bullets'), () => { editor.focus(); document.execCommand('insertUnorderedList'); persist(); });
      addButton(para, label('numbering'), () => { editor.focus(); document.execCommand('insertOrderedList'); persist(); });
      addButton(para, label('quote'), () => { editor.focus(); document.execCommand('formatBlock', false, 'BLOCKQUOTE'); persist(); });
      const edit = group('editing');
      addButton(edit, label('undo'), () => { editor.focus(); document.execCommand('undo'); persist(); });
      addButton(edit, label('redo'), () => { editor.focus(); document.execCommand('redo'); persist(); });
      addButton(group('export'), label('pdf'), exportPdf, 'Export as PDF');
    } else if (tab === 'insert') {
      const insert = group('tools');
      addButton(insert, label('table'), () => { editor.focus(); document.execCommand('insertHTML', false, '<table><tbody><tr><td> </td><td> </td></tr><tr><td> </td><td> </td></tr></tbody></table><p></p>'); persist(); });
      addButton(insert, label('horizontalLine'), () => { editor.focus(); document.execCommand('insertHorizontalRule'); persist(); });
      addButton(insert, label('date'), () => { editor.focus(); document.execCommand('insertText', false, new Date().toLocaleDateString()); persist(); });
    } else if (tab === 'layout') {
      const layout = group('paragraph');
      [[label('alignLeft'),'justifyLeft'],[label('centre'),'justifyCenter'],[label('alignRight'),'justifyRight'],[label('justify'),'justifyFull']].forEach(([label, command]) => addButton(layout, label, () => { editor.focus(); document.execCommand(command); persist(); }));
      const page = group('Page setup');
      const addPageSelect = (caption, key, options) => {
        const wrap = document.createElement('label'); wrap.className = 'page-setting'; wrap.textContent = caption;
        const select = document.createElement('select'); select.className = 'page-setting-select'; select.setAttribute('aria-label', caption);
        options.forEach(([value, text]) => { const option = document.createElement('option'); option.value = value; option.textContent = text; select.append(option); });
        const current = pageLayout.normalizePageLayout(activeDoc().pageSettings || {}); select.value = current[key];
        select.addEventListener('change', () => { const next = pageLayout.normalizePageLayout({ ...activeDoc().pageSettings, [key]: select.value }); activeDoc().pageSettings = next; applyPageLayout(); persist(); });
        wrap.append(select); page.append(wrap);
      };
      addPageSelect('Paper', 'size', [['A4','A4'],['Letter','US Letter'],['Legal','US Legal']]);
      addPageSelect('Orientation', 'orientation', [['portrait','Portrait'],['landscape','Landscape']]);
      addPageSelect('Margins', 'margin', [['normal','Normal'],['narrow','Narrow'],['moderate','Moderate'],['wide','Wide']]);
    } else if (tab === 'review') {
      const review = group('proofing');
      addButton(review, label('wordCount'), () => { const count = (editor.innerText.trim().match(/\S+/g) || []).length; setStatus(`${count} ${t('common.words')}`); });
      addButton(review, label('spellCheck'), () => { editor.spellcheck = !editor.spellcheck; setStatus(`Spell check ${editor.spellcheck ? 'on' : 'off'}`); });
    } else {
      const view = group('zoom');
      addButton(view, label('zoomOut'), () => changeEditorZoom(-10)); addButton(view, '100%', () => { state.editorZoom = 100; applyEditorZoom(); }); addButton(view, label('zoomIn'), () => changeEditorZoom(10));
      addButton(view, label('focusMode'), () => { state.focusMode = !state.focusMode; $('workspace').classList.toggle('focus-mode', state.focusMode);
    $('workspace').classList.toggle('todo-mode', isTodo); });
    }
  } else if (app === 'sheets') {
    if (tab === 'home') {
      const cell = group('cell');
      const ref = document.createElement('span'); ref.className = 'cell-ref'; ref.textContent = `${letter(state.selectedCell.col)}${state.selectedCell.row + 1}`; cell.append(ref);
      const formula = document.createElement('input'); formula.id = 'formula-input'; formula.className = 'formula-input'; formula.placeholder = label('enterValue'); formula.value = cellRaw(state.selectedCell.row, state.selectedCell.col);
      formula.addEventListener('change', () => { setCell(state.selectedCell.row, state.selectedCell.col, formula.value); refreshSheetValues(); }); cell.append(formula);
      const grid = group('cells'); addButton(grid, `+ ${label('row')}`, () => addSheetRow()); addButton(grid, `+ ${label('column')}`, () => addSheetColumn());
    } else if (tab === 'insert') {
      const insert = group('tools'); addButton(insert, label('newRow'), addSheetRow); addButton(insert, label('newColumn'), addSheetColumn);
    } else if (tab === 'formulas') {
      const fn = group('functions');
      ['SUM','AVERAGE','MIN','MAX','COUNT'].forEach(name => addButton(fn, name, () => insertColumnFormula(name), `Insert ${name} formula for the selected column`));
    } else if (tab === 'data') {
      const data = group('sort');
      addButton(data, label('sortAZ'), () => sortSheetColumn(false)); addButton(data, label('sortZA'), () => sortSheetColumn(true));
    } else {
      const view = group('zoom');
      addButton(view, label('zoomOut'), () => changeSheetZoom(-10)); addButton(view, `${state.sheetZoom}%`, () => { state.sheetZoom = 100; applySheetZoom(); }); addButton(view, label('zoomIn'), () => changeSheetZoom(10));
    }
  } else if (app === 'slides') {
    if (tab === 'home') {
      const slides = group('slides'); addButton(slides, label('newSlide'), addSlide); addButton(slides, label('duplicate'), duplicateSlide); addButton(slides, label('delete'), deleteSlide);
    } else if (tab === 'insert') {
      const insert = group('slideContent'); addButton(insert, label('titleSlide'), () => addSlideWithContent('Title', 'Add a subtitle')); addButton(insert, label('textSlide'), () => addSlideWithContent('New section', 'Add your points here'));
    } else if (tab === 'design') {
      const design = group('themes');
      [['Lavender','lavender'],['Midnight','midnight'],['Paper','paper']].forEach(([label, theme]) => addButton(design, label, () => setSlideTheme(theme)));
    } else if (tab === 'slideShow') {
      const show = group('startPresentation'); addButton(show, label('fromCurrentSlide'), presentSlides);
    } else {
      const view = group('zoom'); addButton(view, label('fitSlide'), () => { slideWrap.scrollTop = 0; setStatus('Slide fitted to workspace'); });
      addButton(view, label('slideCount'), () => setStatus(`${activeDoc().slides.length} slides`));
    }
  } else if (app === 'notes') {
    if (tab === 'home') {
      const note = group('text');
      [['Bold','bold'],['Italic','italic'],['Underline','underline'],['Strikethrough','strikeThrough']].forEach(([caption,command]) => addButton(note, caption, () => formatNote(command)));
      addButton(note, 'Heading', () => formatNote('formatBlock','H2'));
      addButton(note, 'Bullets', () => formatNote('insertUnorderedList'));
      addButton(note, 'Numbering', () => formatNote('insertOrderedList'));
      addButton(note, 'Quote', () => formatNote('formatBlock','BLOCKQUOTE'));
      addButton(note, 'Code block', () => formatNote('formatBlock','PRE'));
      addButton(note, 'Undo', () => formatNote('undo')); addButton(note, 'Redo', () => formatNote('redo'));
      const files = group('note'); addButton(files, label('exportNote'), exportCurrent);
      addButton(files, 'Delete page', () => { const page = activeNotePage(); if (page) deleteNotesPage(page.id); });
      addButton(files, 'Add checklist', () => insertNoteHtml('<p><input type="checkbox" data-note-task="true" contenteditable="false" aria-label="Mark task complete"> New task</p>'));
      addButton(files, 'Insert table', () => insertNoteHtml('<table><tbody><tr><td> </td><td> </td></tr><tr><td> </td><td> </td></tr></tbody></table><p></p>'));
      addButton(files, label('clearNote'), () => { if (confirm('Clear this page?')) { $('notes-editor').replaceChildren(); saveActiveNotePage(); } });
    } else if (tab === 'insert') {
      const insert = group('tools');
      addButton(insert, 'Link to page', linkNotesPage);
      addButton(insert, 'Import page', importNotesPageFile, 'Import Markdown, plain text or HTML into the current page');
      addButton(insert, 'Insert image', () => insertNoteAsset(true), 'Insert a PNG, JPEG, GIF or WebP image stored on this device');
      addButton(insert, 'Attach file', () => insertNoteAsset(false), 'Attach a file stored on this device (maximum 25 MB)');
      addButton(insert, 'Draw', openNotesDrawingCanvas, 'Draw with a mouse, trackpad or pen and insert it as a local image');
      addButton(insert, 'Equation', insertNoteEquation, 'Insert an offline MathML equation using a TeX subset');
      addButton(insert, 'Diagram', insertNoteDiagram, 'Create an offline flowchart from simple text');
      addButton(insert, label('date'), () => insertNoteText(new Date().toLocaleDateString()));
      addButton(insert, label('divider'), () => insertNoteText('\n\n---\n\n'));
      addButton(insert, label('checklistItem'), () => insertNoteHtml('<p><input type="checkbox" data-note-task="true" contenteditable="false" aria-label="Mark task complete"> New task</p>'));
    } else {
      const view = group('zoom'); addButton(view, 'Save version', saveNotesPageVersion); addButton(view, 'Page history', showNotesPageHistory); addButton(view, label('focusMode'), () => { state.focusMode = !state.focusMode; $('workspace').classList.toggle('focus-mode', state.focusMode); });
    }
  } else if (genericConfigs[app]) {
    const tools = group('tools');
    addButton(tools, 'New section', () => { editor.focus(); document.execCommand('insertHTML', false, '<h2>New section</h2><p>Start writing here.</p>'); persist(); });
    addButton(tools, 'Checklist', () => { editor.focus(); document.execCommand('insertHTML', false, '<p>☐ Task</p>'); persist(); });
    addButton(tools, 'Date', () => { editor.focus(); document.execCommand('insertText', false, new Date().toLocaleDateString()); persist(); });
    addButton(tools, 'Export PDF', exportPdf, 'Export the current Brightdesk module document as PDF');
  }
  if (state.installedDictionaries.length) {
    const dictionaryTools = ribbonGroup(toolbar, 'Dictionary');
    addButton(dictionaryTools, 'Check spelling', checkCurrentDocumentSpelling, 'Check this document with the selected open-source dictionary');
  }
}
function addSheetRow() { const cells = activeDoc().cells; cells.push(Array(cells[0]?.length || 12).fill('')); renderSheet(); persist(); }
function addSheetColumn() { activeDoc().cells.forEach(row => row.push('')); renderSheet(); persist(); }
function insertColumnFormula(name) {
  const { row, col } = state.selectedCell; const column = letter(col);
  const start = row > 0 ? 1 : 2; const end = row > 0 ? row : Math.max(6, row + 6);
  const value = `=${name}(${column}${start}:${column}${end})`; setCell(row, col, value); renderSheet();
}
function sortSheetColumn(descending) {
  const col = state.selectedCell.col;
  activeDoc().cells.sort((a, b) => {
    const av = String(a[col] ?? '').toLocaleLowerCase(), bv = String(b[col] ?? '').toLocaleLowerCase();
    const an = Number(av), bn = Number(bv);
    const result = av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn) ? an - bn : av.localeCompare(bv);
    return descending ? -result : result;
  }); renderSheet(); persist();
}
function applyPageLayout() {
  if (!pageLayout || state.app !== 'pages') return;
  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  activeDoc().pageSettings = settings;
  Object.assign(editor.style, pageLayout.getPageStyle(settings));
  editor.style.maxWidth = 'calc(100% - 40px)';
}
function changeEditorZoom(delta) { state.editorZoom = Math.max(70, Math.min(160, state.editorZoom + delta)); applyEditorZoom(); }
function applyEditorZoom() { editor.style.fontSize = `${14 * state.editorZoom / 100}px`; setStatus(`Document zoom ${state.editorZoom}%`); }
function changeSheetZoom(delta) { state.sheetZoom = Math.max(70, Math.min(160, state.sheetZoom + delta)); applySheetZoom(); }
function applySheetZoom() { sheetWrap.style.zoom = `${state.sheetZoom}%`; setStatus(`Sheet zoom ${state.sheetZoom}%`); }
function insertNoteText(value) { const input = $('notes-editor'); input.focus(); document.execCommand('insertText', false, value); saveActiveNotePage(); }
async function insertNotesAssetFile(page, file, imagesOnly, savedRange = null) {
  const editor = $('notes-editor');
  const asset = await notesAssets.addAttachment(page.id, file, { imagesOnly });
  editor.focus();
  const range = savedRange && editor.contains(savedRange.commonAncestorContainer)
    ? savedRange : document.createRange();
  if (!savedRange || !editor.contains(savedRange.commonAncestorContainer)) {
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  const node = document.createElement(imagesOnly ? 'img' : 'a');
  node.setAttribute('data-note-asset-id', asset.id);
  if (imagesOnly) {
    node.alt = asset.name;
  } else {
    node.setAttribute('data-note-asset-name', asset.name);
    node.textContent = asset.name;
  }
  range.deleteContents();
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  const currentSelection = window.getSelection();
  currentSelection.removeAllRanges();
  currentSelection.addRange(range);
  saveActiveNotePage();
  await notesAssets.hydrate(editor, page.id);
  setStatus(imagesOnly ? 'Image added to this page and saved on this device' : 'Attachment added to this page and saved on this device');
}
async function importNotesPageFile() {
  const page = activeNotePage();
  if (!page) { setStatus('Open a Notes page before importing a file'); return; }
  const picker = document.createElement('input');
  picker.type = 'file'; picker.accept = '.md,.markdown,.txt,.html,.htm,text/markdown,text/plain,text/html'; picker.hidden = true;
  document.body.append(picker);
  picker.addEventListener('change', async () => {
    const file = picker.files && picker.files[0];
    if (!file) { picker.remove(); return; }
    try {
      if (file.size > notesImport.MAX_IMPORT_CHARS) throw new Error('Imported note files must be 2 MB or smaller.');
      const extension = file.name.split('.').pop().toLowerCase();
      const source = await file.text();
      let content;
      if (extension === 'md' || extension === 'markdown') {
        content = notesImport.markdownToHtml(source);
      } else if (extension === 'txt') {
        content = notesImport.textToHtml(source);
      } else if (extension === 'html' || extension === 'htm') {
        const parsed = new DOMParser().parseFromString(source, 'text/html');
        parsed.querySelectorAll('script,style,iframe,object,embed,form,link,meta,svg').forEach(element => element.remove());
        parsed.querySelectorAll('img').forEach(image => {
          const label = document.createTextNode(image.alt ? `[Image: ${image.alt}]` : '[Image]');
          image.replaceWith(label);
        });
        content = safeHtml(parsed.body.innerHTML);
      } else {
        throw new Error('Choose a Markdown (.md), text (.txt) or HTML (.html) file.');
      }
      if (!window.confirm('Replace the current page content with the imported file?')) return;
      page.content = safeHtml(content);
      $('notes-editor').innerHTML = page.content;
      saveActiveNotePage();
      await notesAssets.hydrate($('notes-editor'), page.id);
      setStatus(`Imported ${file.name} into this page`);
    } catch (error) {
      setStatus(error.message || 'Could not import this note file');
    } finally {
      picker.remove();
    }
  }, { once: true });
  picker.addEventListener('cancel', () => picker.remove(), { once: true });
  picker.click();
}
function insertNoteAsset(imagesOnly = false) {
  const editor = $('notes-editor');
  const page = activeNotePage();
  if (!page) { setStatus('Open a Notes page before adding an attachment'); return; }
  const selection = window.getSelection();
  const savedRange = selection && selection.rangeCount && editor.contains(selection.anchorNode)
    ? selection.getRangeAt(0).cloneRange() : null;
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = imagesOnly ? 'image/png,image/jpeg,image/gif,image/webp' : '';
  picker.hidden = true;
  document.body.append(picker);
  picker.addEventListener('change', async () => {
    const file = picker.files && picker.files[0];
    if (!file) { picker.remove(); return; }
    try {
      await insertNotesAssetFile(page, file, imagesOnly, savedRange);
    } catch (error) {
      setStatus(error.message || 'Could not add this attachment');
    } finally {
      picker.remove();
    }
  }, { once: true });
  picker.addEventListener('cancel', () => picker.remove(), { once: true });
  picker.click();
}
function openNotesDrawingCanvas() {
  const editor = $('notes-editor');
  const page = activeNotePage();
  if (!page) { setStatus('Open a Notes page before drawing'); return; }
  const selection = window.getSelection();
  const savedRange = selection && selection.rangeCount && editor.contains(selection.anchorNode)
    ? selection.getRangeAt(0).cloneRange() : null;
  const dialog = document.createElement('dialog');
  dialog.className = 'notes-drawing-dialog';
  const heading = document.createElement('h2'); heading.textContent = 'Draw on your page';
  const hint = document.createElement('p'); hint.textContent = 'Use your mouse, trackpad or pen. Your drawing is saved as an image on this device.';
  const tools = document.createElement('div'); tools.className = 'notes-drawing-tools';
  const colourLabel = document.createElement('label'); colourLabel.textContent = 'Pen colour ';
  const colour = document.createElement('input'); colour.type = 'color'; colour.value = '#202338'; colourLabel.append(colour);
  const widthLabel = document.createElement('label'); widthLabel.textContent = 'Pen size ';
  const width = document.createElement('input'); width.type = 'range'; width.min = '1'; width.max = '28'; width.value = '4'; widthLabel.append(width);
  const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'secondary'; clear.textContent = 'Clear';
  tools.append(colourLabel, widthLabel, clear);
  const canvas = document.createElement('canvas'); canvas.className = 'notes-drawing-canvas';
  canvas.width = 1400; canvas.height = 760; canvas.setAttribute('aria-label', 'Drawing area');
  const context = canvas.getContext('2d');
  if (!context) { setStatus('Drawing is not available in this environment'); return; }
  const paintBackground = () => { context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height); };
  paintBackground();
  let drawing = false;
  let lastPoint = null;
  const point = event => {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height };
  };
  canvas.addEventListener('pointerdown', event => {
    drawing = true; lastPoint = point(event);
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drawing || !lastPoint) return;
    const next = point(event);
    context.beginPath(); context.moveTo(lastPoint.x, lastPoint.y); context.lineTo(next.x, next.y);
    context.strokeStyle = colour.value; context.lineCap = 'round'; context.lineJoin = 'round';
    context.lineWidth = Number(width.value) * (event.pointerType === 'pen' && event.pressure > 0 ? Math.max(0.35, event.pressure) : 1);
    context.stroke(); lastPoint = next;
  });
  const stopDrawing = () => { drawing = false; lastPoint = null; };
  canvas.addEventListener('pointerup', stopDrawing);
  canvas.addEventListener('pointercancel', stopDrawing);
  canvas.addEventListener('lostpointercapture', stopDrawing);
  clear.addEventListener('click', paintBackground);
  const actions = document.createElement('div'); actions.className = 'notes-drawing-actions';
  const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'secondary'; cancel.textContent = 'Cancel';
  const save = document.createElement('button'); save.type = 'button'; save.className = 'primary'; save.textContent = 'Insert drawing';
  actions.append(cancel, save);
  dialog.append(heading, hint, tools, canvas, actions);
  document.body.append(dialog);
  const cleanup = () => dialog.remove();
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', cleanup, { once: true });
  save.addEventListener('click', async () => {
    save.disabled = true; save.textContent = 'Saving…';
    try {
      const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not create the drawing image.')), 'image/png'));
      const file = new File([blob], 'Brightdesk-Notes-Drawing.png', { type: 'image/png' });
      await insertNotesAssetFile(page, file, true, savedRange);
      dialog.close();
      setStatus('Drawing inserted and saved on this device');
    } catch (error) {
      save.disabled = false; save.textContent = 'Insert drawing';
      setStatus(error.message || 'Could not save the drawing');
    }
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); dialog.close(); });
  dialog.showModal();
}
function addSlideWithContent(title, body) { activeDoc().slides.push({ title, body }); activeDoc().current = activeDoc().slides.length - 1; renderSlides(); renderToolbar(); persist(); }
function setSlideTheme(theme) { state.slideTheme = theme; renderSlides(); setStatus(`${theme[0].toUpperCase()}${theme.slice(1)} theme selected`); }
function setCell(row,col,value) { while (activeDoc().cells.length <= row) activeDoc().cells.push([]); while (activeDoc().cells[row].length <= col) activeDoc().cells[row].push(''); activeDoc().cells[row][col]=value; persist(); }
function refreshSheetValues() {
  sheetWrap.querySelectorAll('input.grid-cell').forEach(input => {
    if (document.activeElement === input) return;
    const row = Number(input.dataset.row), col = Number(input.dataset.col);
    input.value = String(cellNumeric(row, col));
  });
  const formula = $('formula-input');
  if (formula && document.activeElement !== formula) formula.value = cellRaw(state.selectedCell.row, state.selectedCell.col);
}
function renderSheet() {
  const rows = activeDoc().cells || (activeDoc().cells = clone(defaults.sheets.cells));
  const maxCols = Math.max(12, ...rows.map(r=>r.length));
  const table = document.createElement('table'); table.className='sheet';
  const thead = document.createElement('thead'), head = document.createElement('tr'); const corner=document.createElement('th'); corner.textContent=''; head.append(corner);
  for(let c=0;c<maxCols;c++){const th=document.createElement('th');th.textContent=letter(c);head.append(th);} thead.append(head); table.append(thead);
  const tbody=document.createElement('tbody');
  rows.forEach((row,r)=>{const tr=document.createElement('tr'),th=document.createElement('th');th.textContent=String(r+1);tr.append(th);
    for(let c=0;c<maxCols;c++){const td=document.createElement('td'),input=document.createElement('input');input.className='grid-cell';input.value=String(cellNumeric(r,c));input.dataset.row=r;input.dataset.col=c;input.setAttribute('aria-label',`${letter(c)}${r+1}`);input.lang=state.proofingLanguage;
      input.addEventListener('focus',()=>{state.selectedCell={row:r,col:c};renderToolbar();});
      input.addEventListener('change',()=>{setCell(r,c,input.value);refreshSheetValues();});
      input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();setCell(r,c,input.value);const next=sheetWrap.querySelector(`input[data-row="${r+1}"][data-col="${c}"]`);next?.focus();refreshSheetValues();}});td.append(input);tr.append(td);}
    tbody.append(tr);
  }); table.append(tbody); sheetWrap.innerHTML=''; sheetWrap.append(table);
}
function renderSlides() {
  const doc=activeDoc(); if(!Array.isArray(doc.slides)||!doc.slides.length)doc.slides=[{title:t('common.newSlide'),body:''}];
  doc.current=Math.min(Math.max(0,doc.current||0),doc.slides.length-1); const slide=doc.slides[doc.current];
  slideWrap.innerHTML='';
  const stage=document.createElement('div');stage.className=`slide-stage theme-${state.slideTheme}`;
  const title=document.createElement('textarea');title.className='slide-title';title.value=slide.title||'';title.setAttribute('aria-label','Slide title');title.lang=state.proofingLanguage;
  const body=document.createElement('textarea');body.className='slide-body';body.value=slide.body||'';body.setAttribute('aria-label','Slide text');body.lang=state.proofingLanguage;
  title.addEventListener('input',()=>{slide.title=title.value;persist();});body.addEventListener('input',()=>{slide.body=body.value;persist();});
  stage.append(title,body);
  const controls=document.createElement('div');controls.className='slide-controls';
  const prev=document.createElement('button');prev.textContent='← Previous';prev.disabled=doc.current===0;prev.onclick=()=>{doc.current--;renderSlides();renderToolbar();};
  const count=document.createElement('span');count.textContent=`Slide ${doc.current+1} of ${doc.slides.length}`;
  const next=document.createElement('button');next.textContent='Next →';next.disabled=doc.current===doc.slides.length-1;next.onclick=()=>{doc.current++;renderSlides();renderToolbar();};
  controls.append(prev,count,next);slideWrap.append(stage,controls);
}
function addSlide(){activeDoc().slides.push({title:`Slide ${activeDoc().slides.length+1}`,body:''});activeDoc().current=activeDoc().slides.length-1;renderSlides();renderToolbar();persist();}
function duplicateSlide(){const d=activeDoc(),copy=clone(d.slides[d.current]);d.slides.splice(d.current+1,0,copy);d.current++;renderSlides();renderToolbar();persist();}
function deleteSlide(){const d=activeDoc();if(d.slides.length===1){alert('A presentation needs at least one slide.');return;}d.slides.splice(d.current,1);d.current=Math.max(0,d.current-1);renderSlides();renderToolbar();persist();}
function presentSlides() {
  const d = activeDoc();
  let i = d.current;
  const overlay = document.createElement('div');
  overlay.className = 'presentation-overlay bd-motion-overlay';
  overlay.dataset.state = 'closed';

  const slide = document.createElement('div');
  slide.className = 'presentation-slide';
  const title = document.createElement('h1');
  const body = document.createElement('p');
  const footer = document.createElement('div');
  footer.className = 'presentation-footer';
  footer.textContent = 'Click or press an arrow key to move · Esc to exit';
  slide.append(title, body, footer);
  overlay.append(slide);
  document.body.append(overlay);

  const draw = () => {
    title.textContent = d.slides[i].title;
    body.textContent = d.slides[i].body;
  };

  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    overlay.dataset.state = 'closed';
    document.removeEventListener('keydown', key);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      overlay.remove();
      return;
    }

    const finish = event => {
      if (event.target !== overlay || event.propertyName !== 'opacity') return;
      overlay.removeEventListener('transitionend', finish);
      overlay.remove();
    };
    overlay.addEventListener('transitionend', finish);
    window.setTimeout(() => {
      overlay.removeEventListener('transitionend', finish);
      overlay.remove();
    }, 240);
  };

  const key = event => {
    if (event.key === 'Escape') {
      close();
    } else if (event.key === 'ArrowRight') {
      i = Math.min(d.slides.length - 1, i + 1);
      draw();
    } else if (event.key === 'ArrowLeft') {
      i = Math.max(0, i - 1);
      draw();
    }
  };

  requestAnimationFrame(() => {
    if (!closing && overlay.isConnected) overlay.dataset.state = 'open';
  });
  overlay.addEventListener('click', () => {
    if (closing || overlay.dataset.state !== 'open') return;
    i = Math.min(d.slides.length - 1, i + 1);
    draw();
  });
  document.addEventListener('keydown', key);
  draw();
}
function todoTasks() { return Array.isArray(activeDoc().tasks) ? activeDoc().tasks : (activeDoc().tasks = []); }
function saveTodoTasks() { persist(); $('todo-status').textContent = 'Saved on this device'; }
function replaceTodoTask(id, patch) {
  const tasks = todoTasks();
  const index = tasks.findIndex(task => task.id === id);
  if (index < 0) return;
  tasks[index] = window.BrightdeskTodoService.updateTask(tasks[index], patch);
  saveTodoTasks(); renderTodoWorkspace();
}
function renderTodoWorkspace() {
  const view = state.todoView || 'my-day';
  const titles = { 'my-day': 'My Day', important: 'Important', planned: 'Planned', tasks: 'Tasks', completed: 'Completed' };
  const descriptions = { 'my-day': 'Focus on what you want to get done today.', important: 'Keep your most important tasks close.', planned: 'See tasks that have a due date.', tasks: 'Everything you still need to do.', completed: 'Look back at what you have finished.' };
  $('todo-view-title').textContent = titles[view] || 'Tasks';
  $('todo-view-description').textContent = descriptions[view] || descriptions.tasks;
  $('todo-search').value = state.todoQuery || '';
  document.querySelectorAll('[data-todo-view]').forEach(button => button.classList.toggle('active', button.dataset.todoView === view));
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const tasks = window.BrightdeskTodoService.filterTasks(todoTasks(), { view, query: state.todoQuery, today });
  $('todo-task-count').textContent = `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`;
  const list = $('todo-task-list'); list.innerHTML = '';
  if (!tasks.length) {
    const empty = document.createElement('div'); empty.className = 'todo-empty';
    const heading = document.createElement('b'); heading.textContent = state.todoQuery ? 'No matching tasks' : (view === 'completed' ? 'Nothing completed yet' : 'All clear for now');
    const message = document.createElement('p'); message.textContent = state.todoQuery ? 'Try another search.' : (view === 'my-day' ? 'Add a task above to start your day.' : 'Tasks that match this view will appear here.');
    empty.append(heading, message); list.append(empty); return;
  }
  tasks.forEach(task => {
    const card = document.createElement('article'); card.className = 'todo-task-card'; card.setAttribute('role','listitem');
    const main = document.createElement('div'); main.className = 'todo-task-main';
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = task.completed; check.className = 'todo-complete'; check.setAttribute('aria-label', task.completed ? `Restore ${task.title}` : `Complete ${task.title}`);
    check.addEventListener('change', () => { const tasksNow = todoTasks(); const i = tasksNow.findIndex(item => item.id === task.id); if (i >= 0) { tasksNow[i] = window.BrightdeskTodoService.setCompleted(tasksNow[i], check.checked); saveTodoTasks(); renderTodoWorkspace(); } });
    const textWrap = document.createElement('div'); textWrap.className = 'todo-task-text';
    const title = document.createElement('b'); title.className = task.completed ? 'completed' : ''; title.textContent = task.title;
    textWrap.append(title);
    if (task.notes) { const notes = document.createElement('p'); notes.textContent = task.notes; textWrap.append(notes); }
    const meta = document.createElement('div'); meta.className = 'todo-task-meta';
    if (task.dueDate) { const due = document.createElement('span'); due.textContent = `Due ${new Date(`${task.dueDate}T12:00:00`).toLocaleDateString()}`; if (!task.completed && task.dueDate < today) due.classList.add('overdue'); meta.append(due); }
    if (task.priority !== 'normal') { const priority = document.createElement('span'); priority.className = `todo-priority ${task.priority}`; priority.textContent = `${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority`; meta.append(priority); }
    if (task.myDay) { const day = document.createElement('span'); day.textContent = 'My Day'; meta.append(day); }
    if (meta.childNodes.length) textWrap.append(meta);
    main.append(check, textWrap); card.append(main);
    const actions = document.createElement('div'); actions.className = 'todo-task-actions';
    const important = document.createElement('button'); important.type = 'button'; important.className = task.important ? 'todo-icon-button selected' : 'todo-icon-button'; important.textContent = task.important ? '★' : '☆'; important.title = task.important ? 'Remove from Important' : 'Mark as Important'; important.setAttribute('aria-label', important.title); important.addEventListener('click', () => replaceTodoTask(task.id, { important: !task.important })); actions.append(important);
    const myDay = document.createElement('button'); myDay.type = 'button'; myDay.className = 'todo-icon-button'; myDay.textContent = task.myDay ? '−' : '+'; myDay.title = task.myDay ? 'Remove from My Day' : 'Add to My Day'; myDay.setAttribute('aria-label', myDay.title); myDay.addEventListener('click', () => replaceTodoTask(task.id, { myDay: !task.myDay })); actions.append(myDay);
    const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'todo-text-button'; edit.textContent = 'Edit'; edit.addEventListener('click', () => { const form = card.querySelector('.todo-edit-form'); if (form) { form.hidden = !form.hidden; return; } const editForm = document.createElement('form'); editForm.className = 'todo-edit-form';
      const titleInput = document.createElement('input'); titleInput.type = 'text'; titleInput.maxLength = 240; titleInput.required = true; titleInput.value = task.title; titleInput.setAttribute('aria-label','Task title');
      const notesInput = document.createElement('textarea'); notesInput.value = task.notes || ''; notesInput.placeholder = 'Add notes'; notesInput.setAttribute('aria-label','Task notes');
      const dueInput = document.createElement('input'); dueInput.type = 'date'; dueInput.value = task.dueDate || ''; dueInput.setAttribute('aria-label','Due date');
      const priorityInput = document.createElement('select'); priorityInput.setAttribute('aria-label','Priority'); [['low','Low'],['normal','Normal'],['high','High']].forEach(([value,label]) => { const option = document.createElement('option'); option.value=value; option.textContent=label; priorityInput.append(option); }); priorityInput.value=task.priority;
      const save = document.createElement('button'); save.type='submit'; save.className='primary small-action'; save.textContent='Save'; const cancel = document.createElement('button'); cancel.type='button'; cancel.className='secondary small-action'; cancel.textContent='Cancel'; cancel.addEventListener('click',()=>editForm.remove());
      editForm.append(titleInput,notesInput,dueInput,priorityInput,save,cancel); editForm.addEventListener('submit',event=>{event.preventDefault();try{replaceTodoTask(task.id,{title:titleInput.value,notes:notesInput.value,dueDate:dueInput.value,priority:priorityInput.value});}catch(error){$('todo-status').textContent=error.message;}}); card.append(editForm); titleInput.focus(); }); actions.append(edit);
    const remove = document.createElement('button'); remove.type='button'; remove.className='todo-text-button danger'; remove.textContent='Delete'; remove.addEventListener('click',()=>{if(!window.confirm(`Delete “${task.title}”?`))return; activeDoc().tasks=window.BrightdeskTodoService.deleteTask(todoTasks(),task.id); saveTodoTasks(); renderTodoWorkspace();}); actions.append(remove);
    card.append(actions); list.append(card);
  });
}
function createTodoTask(event) {
  event.preventDefault();
  try {
    const input = $('todo-new-title');
    const task = window.BrightdeskTodoService.createTask({ title: input.value, myDay: state.todoView === 'my-day' });
    todoTasks().push(task); saveTodoTasks(); input.value = ''; renderTodoWorkspace(); input.focus();
  } catch (error) { $('todo-status').textContent = error.message; }
}

let selectedListId = null;
let listQuery = '';
let listStatusFilter = '';
function allLists() { const doc = activeDoc(); if (!Array.isArray(doc.lists)) doc.lists = []; return doc.lists; }
function currentList() { return allLists().find(list => list.id === selectedListId) || null; }
function saveLists() { persist(); const status = $('lists-status'); if (status) status.textContent = 'Saved on this device'; }
function renderListsWorkspace() {
  const lists = allLists();
  if (!selectedListId || !lists.some(list => list.id === selectedListId)) selectedListId = lists[0]?.id || null;
  const sidebar = $('lists-sidebar-items'); sidebar.innerHTML = '';
  lists.forEach(list => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'lists-side-item' + (list.id === selectedListId ? ' active' : '');
    button.textContent = list.title; button.addEventListener('click', () => { selectedListId = list.id; renderListsWorkspace(); }); sidebar.append(button);
  });
  const list = currentList();
  $('lists-empty').hidden = Boolean(list);
  $('lists-detail').hidden = !list;
  if (!list) { $('lists-title').textContent = 'Your lists'; $('lists-record-count').textContent = '0 records'; return; }
  $('lists-title').textContent = list.title;
  $('lists-description').textContent = list.description || 'Keep your records organised in one place.';
  const filtered = window.BrightdeskListsService.filterItems(list, { query: listQuery, status: listStatusFilter });
  $('lists-record-count').textContent = `${filtered.length} of ${list.items.length} records`;
  const table = $('lists-table'); table.innerHTML = '';
  const head = document.createElement('thead'), headRow = document.createElement('tr');
  list.columns.forEach(column => { const th = document.createElement('th'); th.textContent = column.name; headRow.append(th); });
  const actionsHead = document.createElement('th'); actionsHead.textContent = 'Actions'; headRow.append(actionsHead); head.append(headRow); table.append(head);
  const body = document.createElement('tbody');
  filtered.forEach(item => {
    const tr = document.createElement('tr');
    list.columns.forEach(column => { const td = document.createElement('td'); td.textContent = item.values[column.id] || '—'; tr.append(td); });
    const actions = document.createElement('td');
    const edit = document.createElement('button'); edit.type='button'; edit.className='lists-row-action'; edit.textContent='Edit'; edit.addEventListener('click',()=>openListRecordForm(item)); actions.append(edit);
    const remove = document.createElement('button'); remove.type='button'; remove.className='lists-row-action danger'; remove.textContent='Delete'; remove.addEventListener('click',()=>{if(!confirm('Delete this record?'))return;const next=window.BrightdeskListsService.deleteItem(list,item.id);replaceCurrentList(next);}); actions.append(remove);
    tr.append(actions); body.append(tr);
  });
  if (!filtered.length) { const tr=document.createElement('tr'),td=document.createElement('td'); td.colSpan=list.columns.length+1; td.className='lists-no-records'; td.textContent=listQuery||listStatusFilter?'No records match these filters.':'No records yet. Add your first record above.'; tr.append(td); body.append(tr); }
  table.append(body);
  const columnSelect=$('lists-sort-column'); columnSelect.innerHTML='';
  list.columns.forEach(column=>{const option=document.createElement('option');option.value=column.id;option.textContent=column.name;columnSelect.append(option);});
}
function replaceCurrentList(next) { const lists=allLists(),i=lists.findIndex(item=>item.id===next.id); if(i>=0)lists[i]=next; saveLists(); renderListsWorkspace(); }
function createBrightdeskList(event) {
  event.preventDefault();
  try { const title=$('lists-new-name').value; const description=$('lists-new-description').value; const list=window.BrightdeskListsService.createList({title,description}); allLists().push(list); selectedListId=list.id; $('lists-new-list-form').reset(); saveLists(); renderListsWorkspace(); }
  catch(error) { $('lists-status').textContent=error.message; }
}
function openListRecordForm(item=null) {
  const list=currentList(); if(!list)return;
  const form=$('lists-record-form'); form.innerHTML='';
  list.columns.forEach(column=>{
    const label=document.createElement('label'); label.className='lists-field'; label.textContent=column.name;
    let input;
    if(column.type==='choice'){input=document.createElement('select');(column.options||[]).forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=value;input.append(option);});}
    else {input=document.createElement('input');input.type=column.type==='date'?'date':'text';}
    input.name=column.id; input.value=item?.values?.[column.id]||''; if(column.required)input.required=true; label.append(input); form.append(label);
  });
  const save=document.createElement('button');save.type='submit';save.className='primary';save.textContent=item?'Save changes':'Add record';form.append(save);
  const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='Cancel';cancel.addEventListener('click',()=>{form.hidden=true;});form.append(cancel);
  form.dataset.itemId=item?.id||'';form.hidden=false;
}
function saveListRecord(event) {
  event.preventDefault();const list=currentList();if(!list)return;
  try { const values={};list.columns.forEach(column=>{values[column.id]=$('lists-record-form').elements.namedItem(column.id)?.value||'';});
    const itemId=$('lists-record-form').dataset.itemId;
    const next=itemId?window.BrightdeskListsService.updateItem(list,itemId,{values}):window.BrightdeskListsService.addItem(list,{values});
    $('lists-record-form').hidden=true;replaceCurrentList(next);
  } catch(error) {$('lists-status').textContent=error.message;}
}
function addBrightdeskListColumn(event) {
  event.preventDefault();const list=currentList();if(!list)return;
  try { const name=$('lists-column-name').value;const type=$('lists-column-type').value;const options=$('lists-column-options').value.split(',').map(v=>v.trim()).filter(Boolean);
    const next=window.BrightdeskListsService.addColumn(list,{name,type,options});$('lists-column-form').reset();replaceCurrentList(next);
  } catch(error) {$('lists-status').textContent=error.message;}
}
function renameCurrentList() { const list=currentList();if(!list)return;const title=prompt('List name',list.title);if(title===null)return;try{replaceCurrentList(window.BrightdeskListsService.renameList(list,title));}catch(error){$('lists-status').textContent=error.message;} }
function deleteCurrentList() { const list=currentList();if(!list||!confirm(`Delete the list “${list.title}” and all its records?`))return;const lists=allLists();activeDoc().lists=lists.filter(item=>item.id!==list.id);selectedListId=null;saveLists();renderListsWorkspace(); }

function renderGenericWorkspace() {
  const doc = activeDoc();
  editor.hidden = false; sheetWrap.hidden = true; slideWrap.hidden = true; notesWrap.hidden = true;
  editor.contentEditable = 'true';
  editor.innerHTML = safeHtml(doc.html || `<h2>${escapeHtml(genericConfigs[state.app]?.heading || state.app)}</h2><p>${escapeHtml(genericConfigs[state.app]?.desc || 'Work locally in Brightdesk.')}</p><p></p>`);
  editor.oninput = () => { doc.html = editor.innerHTML; persist(); };
}

function renderAppManager() {
  const grid = $('app-manager-grid'); grid.innerHTML = '';
  $('manager-title').textContent = state.setupComplete ? t('manager.manageTitle') : t('manager.chooseTitle');
  $('manager-description').textContent = state.setupComplete
    ? t('manager.manageDesc')
    : t('manager.chooseDesc');
  $('manager-note').textContent = t('manager.note');
  $('finish-app-setup').textContent = state.setupComplete ? t('manager.done') : t('manager.installSelected');
  catalog.forEach(item => {
    const canInstall = item.availability === 'available';
    const selected = state.firstRunSelection.has(item.id);
    const isInstalled = installedApp(item.id);
    const card = document.createElement('article'); card.className = 'app-card';
    const preview = document.createElement('img'); preview.className = 'app-preview'; preview.src = `assets/apps/${item.id}.svg`; preview.alt = `${item.name} example screen`;
    const header = document.createElement('div'); header.className = 'app-card-header';
    let icon;
    if (item.id === 'notes') {
      icon = document.createElement('img');
      icon.className = 'app-icon-image app-card-app-icon';
      icon.src = 'branding/icons/notes.svg';
      icon.alt = `${item.name} icon`;
      icon.width = 48; icon.height = 48;
    } else {
      icon = document.createElement('span');
      icon.className = `app-icon ${item.className}`;
      icon.textContent = item.icon;
    }
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = item.subtitle;
    heading.append(name, subtitle); header.append(icon, heading);
    const description = document.createElement('p'); description.textContent = item.description;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const version = document.createElement('span'); version.className = 'module-version'; version.textContent = `Module ${item.moduleVersion}`;
    footer.append(version);
    if (!canInstall) {
      const comingSoon = document.createElement('span'); comingSoon.className = 'app-state'; comingSoon.textContent = 'In development'; footer.append(comingSoon);
    } else if (!state.setupComplete) {
      const label = document.createElement('label'); label.className = 'app-select-label';
      const check = document.createElement('input'); check.type = 'checkbox'; check.checked = selected; check.addEventListener('change', () => {
        if (check.checked) state.firstRunSelection.add(item.id); else state.firstRunSelection.delete(item.id);
        renderAppManager();
      });
      label.append(check, document.createTextNode(` ${t('manager.includeApp')}`)); footer.append(label);
    } else {
      const action = document.createElement('button'); action.className = isInstalled ? 'secondary small-action' : 'primary small-action';
      action.textContent = isInstalled ? t('manager.remove') : t('manager.install');
      action.addEventListener('click', () => toggleAppInstall(item.id)); footer.append(action);
      const stateTag = document.createElement('span'); stateTag.className = isInstalled ? 'app-state installed' : 'app-state'; stateTag.textContent = isInstalled ? t('manager.inWorkspace') : t('manager.notInstalled');
      footer.append(stateTag);
    }

    card.append(preview, header, description, footer); grid.append(card);
  });
}
function toggleAppInstall(id) {
  if (!installableCatalog.some(item => item.id === id) || launchAppId) return;
  if (installedApp(id)) {
    if (state.installedApps.length === 1) { alert('Keep at least one product in your Brightdesk workspace.'); return; }
    state.installedApps = state.installedApps.filter(appId => appId !== id);
    if (state.app === id) { state.app = state.installedApps[0]; state.ribbonTab = 'home'; }
  } else { state.installedApps.push(id); }
  saveAppSetup(); render();
}
function completeAppSetup() {
  const selected = [...state.firstRunSelection].filter(id => installableCatalog.some(item => item.id === id));
  if (!selected.length) { alert('Choose at least one product.'); return; }
  state.installedApps = selected; state.setupComplete = true; state.app = selected[0]; state.view = 'workspace';
  saveAppSetup(); render();
}

function installedPack(code) { return state.installedLanguagePacks.find(pack => pack.code === code) || null; }
function proofingPack() { return installedPack(state.proofingLanguage) || installedPack(state.displayLanguage) || installedPack('en-AU'); }
function updateDocumentLanguage() {
  const lang = state.proofingLanguage || state.displayLanguage || 'en-AU';
  editor.lang = lang; $('notes-editor').lang = lang;
  sheetWrap.querySelectorAll('input').forEach(input => { input.lang = lang; });
  slideWrap.querySelectorAll('textarea').forEach(input => { input.lang = lang; });
}
function syncAppNavigation() {
  const host = $('dynamic-app-nav'); if (!host) return;
  host.innerHTML = '';
  catalog.filter(item => !['pages','sheets','slides','notes'].includes(item.id) && installedApp(item.id)).forEach(item => {
    const button=document.createElement('button'); button.className='nav'; button.dataset.app=item.id;
    const icon=document.createElement('span'); icon.className=`app-icon ${item.className}`; icon.textContent=item.icon;
    const label=document.createElement('span'); const name=document.createElement('b'); name.textContent=item.name; const sub=document.createElement('small'); sub.textContent=item.subtitle;
    label.append(name,sub); button.append(icon,label);
    button.addEventListener('click',()=>setApp(item.id)); host.append(button);
  });
}

async function refreshLanguageData() {
  const data = await window.brightdesk.listLanguagePacks();
  state.languageCatalog = data.available || [];
  state.installedLanguagePacks = data.installed || [];
  state.spellCheckerLanguages = data.spellCheckerLanguages || [];
  state.usesNativeMacSpellChecker = data.usesNativeMacSpellChecker === true;
  if (!installedPack(state.displayLanguage)) state.displayLanguage = 'en-AU';
  if (!installedPack(state.proofingLanguage)) state.proofingLanguage = state.displayLanguage;
  window.BrightdeskI18n.setPacks(state.installedLanguagePacks, state.displayLanguage);
  updateDocumentLanguage();
  try { await window.brightdesk.setProofingLanguage(state.proofingLanguage); } catch (error) { console.warn('Could not configure the proofing dictionary.', error); }
  localStorage.setItem('brightdesk-display-language', state.displayLanguage);
  localStorage.setItem('brightdesk-proofing-language', state.proofingLanguage);
}
function languageCard(pack, installed) {
  const card = document.createElement('article'); card.className = 'app-card language-card';
  const header = document.createElement('div'); header.className = 'app-card-header';
  const icon = document.createElement('span'); icon.className = 'language-code-mark'; icon.textContent = pack.code.split('-')[0].toUpperCase();
  const heading = document.createElement('div'); heading.className = 'app-card-heading';
  const name = document.createElement('b'); name.textContent = pack.name;
  const subtitle = document.createElement('small'); subtitle.textContent = `${pack.nativeName} · ${pack.code}`;
  heading.append(name, subtitle); header.append(icon, heading);
  const description = document.createElement('p'); description.textContent = installed ? t('language.installed') : t('language.install');
  const footer = document.createElement('div'); footer.className = 'app-card-footer';
  const stateLabel = document.createElement('span'); stateLabel.className = installed ? 'app-state installed' : 'app-state';
  stateLabel.textContent = pack.code === 'en-AU' ? 'Default · protected' : (installed ? 'Installed · protected' : ''); footer.append(stateLabel);
  if (installed) {
    // Installed language resources are bundled catalogue data and remain read-only.
  } else {
    const install = document.createElement('button'); install.className = 'primary small-action'; install.textContent = t('language.install');
    install.addEventListener('click', () => installLanguagePack(pack.code)); footer.append(install);
  }
  card.append(header, description, footer); return card;
}
function renderLanguageManager() {
  const installedGrid = $('installed-language-grid'), availableGrid = $('available-language-grid');
  installedGrid.innerHTML = ''; availableGrid.innerHTML = '';
  const display = $('display-language'), proofing = $('proofing-language');
  display.innerHTML = ''; proofing.innerHTML = '';
  const displayPlaceholder = document.createElement('option'); displayPlaceholder.value = ''; displayPlaceholder.textContent = t('language.selectDisplay'); display.append(displayPlaceholder);
  const proofingPlaceholder = document.createElement('option'); proofingPlaceholder.value = ''; proofingPlaceholder.textContent = t('language.selectProofing'); proofing.append(proofingPlaceholder);
  for (const pack of state.installedLanguagePacks) {
    const displayOption = document.createElement('option'); displayOption.value = pack.code; displayOption.textContent = `${pack.nativeName} (${pack.code})`; display.append(displayOption);
    const proofingOption = document.createElement('option'); proofingOption.value = pack.code; proofingOption.textContent = `${pack.nativeName} (${pack.code})`; proofing.append(proofingOption);
    installedGrid.append(languageCard(pack, true));
  }
  display.value = state.displayLanguage; proofing.value = state.proofingLanguage;
  const installedCodes = new Set(state.installedLanguagePacks.map(pack => pack.code));
  state.languageCatalog.filter(pack => !installedCodes.has(pack.code)).forEach(pack => availableGrid.append(languageCard(pack, false)));
  if (!availableGrid.children.length) {
    const empty = document.createElement('p'); empty.className = 'language-empty'; empty.textContent = t('language.allInstalled'); availableGrid.append(empty);
  }
  $('proofing-status').textContent = state.usesNativeMacSpellChecker ? t('language.proofingNative') : (state.spellCheckerLanguages.includes(proofingPack()?.proofingCode || state.proofingLanguage) ? t('language.proofingSupported') : t('language.proofingUnavailable'));
  window.BrightdeskI18n.localizeStaticElements($('language-manager'));
  renderDictionaryManager();
}
async function refreshDictionaries() {
  const [installed, catalogue] = await Promise.all([
    window.brightdesk.listDictionaries(),
    window.brightdesk.listDictionaryCatalogue()
  ]);
  state.installedDictionaries = installed;
  state.dictionaryCatalogue = catalogue;
  if (!state.installedDictionaries.some(item => item.locale === state.selectedDictionary)) {
    const matching = state.installedDictionaries.find(item => item.locale.toLowerCase() === state.proofingLanguage.toLowerCase());
    state.selectedDictionary = matching?.locale || state.installedDictionaries[0]?.locale || '';
  }
  localStorage.setItem('brightdesk-selected-dictionary', state.selectedDictionary);
}
function renderDictionaryManager() {
  const grid = $('installed-dictionary-grid');
  const select = $('proofing-dictionary');
  if (!grid || !select) return;
  grid.innerHTML = ''; select.innerHTML = '';
  const placeholder = document.createElement('option'); placeholder.value = '';
  placeholder.textContent = state.installedDictionaries.length ? 'Choose a spelling dictionary' : 'No dictionaries installed';
  select.append(placeholder);
  for (const item of state.installedDictionaries) {
    const option = document.createElement('option'); option.value = item.locale;
    option.textContent = `${item.nativeName} (${item.locale})`; select.append(option);
    const card = document.createElement('article'); card.className = 'app-card language-card';
    const header = document.createElement('div'); header.className = 'app-card-header';
    const mark = document.createElement('span'); mark.className = 'language-code-mark'; mark.textContent = item.locale.split('-')[0].toUpperCase();
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = `${item.nativeName} · ${item.locale}`;
    heading.append(name, subtitle); header.append(mark, heading);
    const description = document.createElement('p'); description.textContent = `Licence: ${item.license} · Engine: ${item.engine}`;
    const source = document.createElement('small'); source.className = 'dictionary-source'; source.textContent = `Source: ${item.sourceUrl}`;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const status = document.createElement('span'); status.className = 'app-state installed'; status.textContent = 'Installed · protected'; footer.append(status);
    card.append(header, description, source, footer); grid.append(card);
  }
  select.value = state.selectedDictionary;
  $('dictionary-status').textContent = state.installedDictionaries.length
    ? `${state.installedDictionaries.length} spelling dictionary/dictionaries installed and available offline. The built-in OS spell checker remains available too.`
    : 'No additional dictionaries are installed. The built-in OS spell checker remains available; additional dictionary files are supplied only through official Brightdesk updates.';
  renderAvailableDictionaryCatalogue();
  renderToolbar();
}

function renderAvailableDictionaryCatalogue() {
  const grid = $('available-dictionary-grid');
  const search = $('dictionary-search');
  const count = $('dictionary-catalogue-count');
  if (!grid || !search || !count) return;
  const query = search.value.trim().toLocaleLowerCase();
  const matching = state.dictionaryCatalogue.filter(item =>
    `${item.name} ${item.nativeName} ${item.locale} ${item.license}`.toLocaleLowerCase().includes(query)
  );
  const visible = query ? matching.slice(0, 30) : matching.slice(0, 18);
  grid.innerHTML = '';
  count.textContent = query
    ? `${matching.length} matching catalogue entries${matching.length > visible.length ? ` · showing first ${visible.length}` : ''}`
    : `Showing ${visible.length} of ${matching.length} catalogue entries. Search to find more.`;

  for (const item of visible) {
    const card = document.createElement('article'); card.className = 'app-card language-card';
    const header = document.createElement('div'); header.className = 'app-card-header';
    const mark = document.createElement('span'); mark.className = 'language-code-mark'; mark.textContent = item.locale.split('-')[0].toUpperCase();
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = `${item.nativeName} · ${item.locale}`;
    heading.append(name, subtitle); header.append(mark, heading);
    const description = document.createElement('p'); description.textContent = `Licence: ${item.license} · Compatibility: Hunspell subset; advanced rules may need review`;
    const source = document.createElement('small'); source.className = 'dictionary-source'; source.textContent = `Source: ${item.upstream} · revision ${item.upstreamRevision.slice(0, 8)}`;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const status = document.createElement('span'); status.className = item.installed ? 'app-state installed' : 'app-state';
    status.textContent = item.installed ? 'Installed' : 'Not included in this build'; footer.append(status);
    card.append(header, description, source, footer); grid.append(card);
  }
  if (!visible.length) {
    const empty = document.createElement('p'); empty.className = 'language-empty'; empty.textContent = 'No dictionaries match that search.'; grid.append(empty);
  }
}

function currentDocumentText() {
  if (state.app === 'pages') return editor.innerText || '';
  if (state.app === 'notes') return $('notes-editor').innerText || '';
  if (state.app === 'slides') return (activeDoc().slides || []).map(slide => `${slide.title || ''}\n${slide.body || ''}`).join('\n');
  if (state.app === 'sheets') return (activeDoc().cells || []).flat().filter(value => !String(value ?? '').startsWith('=')).map(value => String(value ?? '')).join('\n');
  return '';
}
async function checkCurrentDocumentSpelling() {
  const locale = state.selectedDictionary;
  if (!locale) { $('dictionary-status').textContent = 'Choose or install a spelling dictionary first.'; return; }
  try {
    const result = await window.brightdesk.checkSpelling({ locale, text: currentDocumentText() });
    const issues = result.misspellings || [];
    $('dictionary-status').textContent = issues.length
      ? `${issues.length} possible misspelling(s) found using ${locale}.`
      : `No possible misspellings found using ${locale}.`;
    if (!issues.length) { alert(`Spelling check complete. No possible misspellings were found using ${locale}.`); return; }
    const lines = issues.slice(0, 40).map(item => `${item.word} (${item.occurrences})${item.suggestions.length ? ` — Suggestions: ${item.suggestions.join(', ')}` : ''}`);
    const extra = issues.length > 40 ? `\n…and ${issues.length - 40} more.` : '';
    const capped = result.truncated ? '\nOnly the first 200 unique words are shown.' : '';
    alert(`Possible spelling issues (${locale}):\n\n${lines.join('\n')}${extra}${capped}\n\nThis check reports suggestions only; it does not change your document.`);
  } catch (error) { $('dictionary-status').textContent = `Spell check failed: ${error.message}`; }
}
async function openLanguageManager() {
  state.view = 'languages';
  try { await refreshLanguageData(); await refreshDictionaries(); } catch (error) { console.error(error); $('language-status').textContent = error.message; }
  render();
}
async function installLanguagePack(code) {
  try {
    await window.brightdesk.installLanguagePack(code);
    await refreshLanguageData(); render(); $('language-status').textContent = t('language.packInstalled');
  } catch (error) { $('language-status').textContent = error.message; }
}
async function changeDisplayLanguage(code) {
  if (!installedPack(code)) return;
  state.displayLanguage = code; localStorage.setItem('brightdesk-display-language', code);
  window.BrightdeskI18n.setPacks(state.installedLanguagePacks, code);
  render();
}
async function changeProofingLanguage(code) {
  if (!installedPack(code)) return;
  state.proofingLanguage = code; localStorage.setItem('brightdesk-proofing-language', code); updateDocumentLanguage();
  const languageBase = code.split('-')[0].toLowerCase();
  const matchingDictionary = state.installedDictionaries.find(item => item.locale.toLowerCase() === code.toLowerCase()) ||
    state.installedDictionaries.find(item => item.locale.split('-')[0].toLowerCase() === languageBase);
  state.selectedDictionary = matchingDictionary ? matchingDictionary.locale : '';
  localStorage.setItem('brightdesk-selected-dictionary', state.selectedDictionary);
  const dictionarySelect = $('proofing-dictionary');
  if (dictionarySelect) dictionarySelect.value = state.selectedDictionary;
  try {
    const result = await window.brightdesk.setProofingLanguage(code);
    $('proofing-status').textContent = state.usesNativeMacSpellChecker ? t('language.proofingNative') : (result?.supported ? t('language.proofingSupported') : t('language.proofingUnavailable'));
  } catch (error) { $('proofing-status').textContent = error.message; }
}

function render() {
  window.BrightdeskI18n.localizeStaticElements();
  document.querySelectorAll('.nav[data-app]').forEach(btn => {
    const appId = btn.dataset.app;
    const name = btn.querySelector('b'); if (name) name.textContent = t(`apps.${appId}`);
  });
  const manager = state.view === 'manager';
  const languages = state.view === 'languages';
  $('app-manager').hidden = !manager; $('language-manager').hidden = !languages;
  $('workspace').hidden = manager || languages; $('welcome').hidden = manager || languages || ['todo','lists','forms','planner','database','loop'].includes(state.app);
  $('app-title').textContent = manager ? t('sidebar.getApps') : (languages ? t('language.title') : (catalog.find(item => item.id === state.app)?.name || state.app));
  $('top-actions').hidden = manager || languages;
  if (manager) {
    $('save-status').textContent = t('manager.manageTitle'); renderAppManager();
  } else if (languages) {
    $('save-status').textContent = t('language.title'); renderLanguageManager();
  } else {
    const configKey = state.app;
    const coreWelcome = ['pages','sheets','slides','notes'].includes(configKey); $('welcome-title').textContent = coreWelcome ? t(`welcome.${configKey}Heading`) : (genericConfigs[configKey]?.heading || configKey); $('welcome-desc').textContent = coreWelcome ? t(`welcome.${configKey}Desc`) : (genericConfigs[configKey]?.desc || '');
    editor.setAttribute('data-placeholder', t('common.startTyping'));
    const doc = activeDoc();
    $('doc-title').value = doc.title || defaults[state.app].title;
    const isTodo = state.app === 'todo';
    const isLists = state.app === 'lists';
    const isForms = state.app === 'forms';
    const isPlanner = state.app === 'planner';
    const isDatabase = state.app === 'database';
    const isWorkspace = state.app === 'loop';
    $('todo-wrap').hidden = !isTodo; $('lists-wrap').hidden = !isLists; $('forms-wrap').hidden = !isForms; $('planner-wrap').hidden = !isPlanner; $('database-wrap').hidden = !isDatabase; $('workspace-app-wrap').hidden = !isWorkspace;
    $('open-button').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('save-project').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('export-button').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace;
    document.querySelector('.document-bar').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('ribbon-tabs').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('toolbar').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace;
    editor.hidden = !['pages'].includes(state.app); sheetWrap.hidden = state.app !== 'sheets'; slideWrap.hidden = state.app !== 'slides'; notesWrap.hidden = !['notes'].includes(state.app);
    editor.innerHTML = state.app === 'pages' ? safeHtml(doc.html) : '';
    if (state.app === 'pages') applyPageLayout(); else editor.removeAttribute('style');
    if (state.app === 'notes') renderNotesWorkspace(); else $('notes-editor').innerHTML = '';
    updateDocumentLanguage();
    if (state.app === 'sheets') renderSheet(); if (state.app === 'slides') renderSlides();
    if (isTodo) renderTodoWorkspace();
    else if (isLists) renderListsWorkspace();
    else if (isForms) window.BrightdeskFormsUI.render();
    else if (isPlanner) window.BrightdeskPlannerUI.render();
    else if (isDatabase) window.BrightdeskDatabaseUI.render();
    else if (isWorkspace) window.BrightdeskWorkspaceUI.render();
    else if (!['pages','sheets','slides','notes'].includes(state.app)) renderGenericWorkspace();
    renderToolbar();
    $('workspace').classList.toggle('focus-mode', state.focusMode);
  }
  syncAppNavigation();
  document.querySelectorAll('.nav[data-app]').forEach(btn => {
    const visible = launchAppId ? btn.dataset.app === launchAppId : installedApp(btn.dataset.app); btn.hidden = !visible; btn.classList.toggle('active', !manager && !languages && btn.dataset.app === state.app);
  });
  $('manage-apps').hidden = Boolean(launchAppId);
  $('manage-apps').classList.toggle('active', manager);
  $('manage-languages').classList.toggle('active', languages);
}
function collectDocxBlocks() {
  const blocks=[];
  const walk=(el,type='paragraph')=>{
    if(el.nodeType===Node.TEXT_NODE){if(el.textContent.trim())blocks.push({type,text:el.textContent.trim()});return;}
    if(el.nodeType!==Node.ELEMENT_NODE)return;
    const tag=el.tagName.toLowerCase();const blockType=tag==='h1'?'h1':tag==='h2'?'h2':tag==='li'?'li':type;
    if(['p','div','h1','h2','h3','li','blockquote'].includes(tag)){
      const runs=[];const run=(node,style={})=>{if(node.nodeType===Node.TEXT_NODE){if(node.textContent)runs.push({text:node.textContent,...style});}else if(node.nodeType===Node.ELEMENT_NODE){const next={...style,bold:style.bold||['b','strong'].includes(node.tagName.toLowerCase()),italic:style.italic||['i','em'].includes(node.tagName.toLowerCase()),underline:style.underline||node.tagName.toLowerCase()==='u'};node.childNodes.forEach(n=>run(n,next));}};
      el.childNodes.forEach(n=>run(n));const text=runs.map(r=>r.text).join('').trim();if(text)blocks.push({type:blockType,text,bold:runs.length>0&&runs.every(r=>r.bold),italic:runs.length>0&&runs.every(r=>r.italic),underline:runs.length>0&&runs.every(r=>r.underline)});
    } else el.childNodes.forEach(n=>walk(n,type));
  };
  editor.childNodes.forEach(n=>walk(n));return blocks;
}
function exportPayload(){
  const doc=activeDoc(),title=$('doc-title').value||'Brightdesk file';doc.title=title;
  if(state.app==='pages')return {kind:'pages',title,html:editor.innerHTML,blocks:collectDocxBlocks()};
  if(state.app==='sheets')return {kind:'sheets',title,rows:doc.cells||[]};
  if(state.app==='slides')return {kind:'slides',title,slides:doc.slides||[]};
  return {kind:'notes',title,text:$('notes-editor').innerText||'',workspace:doc.workspace,activePageId:doc.activePageId};
}
async function exportCurrent(){try{const result=await window.brightdesk.exportFile(exportPayload());if(result?.canceled)return;setStatus('Exported successfully');}catch(error){alert(`Export failed: ${error.message}`);}}
async function exportPdf(){try{const result=await window.brightdesk.exportPdf({title:$('doc-title').value});if(!result?.canceled)setStatus('PDF exported');}catch(error){alert(`PDF export failed: ${error.message}`);}}
async function importProject(data){
  if (launchAppId && data?.kind && data.kind !== launchAppId) throw new Error(`This Brightdesk ${appLabel(launchAppId)} installation opens ${appLabel(launchAppId)} files only.`);
  if(data?.docs && typeof data.docs === 'object'){
    await notesAssets.importAll(Array.isArray(data.notesAssets) ? data.notesAssets : [], { replace: true });
    state.docs={...clone(defaults),...data.docs};
    for (const id of Object.keys(configs)) if (!state.docs[id] || typeof state.docs[id] !== 'object') state.docs[id] = clone(defaults[id]);
    const preferred = configs[state.app] ? state.app : 'pages';
    const target = state.setupComplete && installedApp(preferred) ? preferred : 'pages';
    if (!state.setupComplete || !installedApp(target)) { state.installedApps = [target]; state.setupComplete = true; }
    state.app = target; state.view = 'workspace'; state.ribbonTab = 'home'; state.focusMode = false;
    saveAppSetup(); return;
  }
  const kind=data?.kind;if(!configs[kind])throw new Error('This file could not be imported.');
  if (!installedApp(kind)) { state.installedApps.push(kind); state.setupComplete = true; saveAppSetup(); }
  if(kind==='pages')state.docs.pages={title:data.title||'Imported document',html:data.html?safeHtml(data.html):`<p>${escapeHtml(data.text||'')}</p>`};
  if(kind==='sheets')state.docs.sheets={title:data.title||'Imported spreadsheet',cells:(data.cells||[]).map(row=>row.map(v=>String(v??'')))};
  if(kind==='slides')state.docs.slides={title:data.title||'Imported presentation',slides:data.slides||clone(defaults.slides.slides),current:0};
  if(kind==='notes')state.docs.notes={title:data.title||'Imported note',text:data.text||'',workspace:data.workspace||null,activePageId:data.activePageId||null};
  state.app=kind; state.ribbonTab='home';
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
async function openFile(){try{const data=await window.brightdesk.openFile();if(!data)return;await importProject(data);persist();render();setStatus('File opened');}catch(error){alert(`Could not open file: ${error.message}`);}}
function collectNotesAssetIds() {
  const doc = state.docs.notes;
  if (!doc) return [];
  const workspace = notesWorkspace.createWorkspace(doc.workspace || {});
  const pages = workspace.notebooks.flatMap(book => book.sections.flatMap(section => section.pages))
    .concat(workspace.recycleBin.flatMap(entry => entry.pages || []));
  const contents = [String(doc.text || '')];
  for (const page of pages) {
    contents.push(String(page.content || ''));
    for (const version of (Array.isArray(page.history) ? page.history : [])) contents.push(String(version.content || ''));
  }
  const references = new Set();
  const pattern = /data-note-asset-id\\s*=\\s*["'](note-asset-[a-z0-9-]{8,80})["']/gi;
  for (const html of contents) {
    let match;
    while ((match = pattern.exec(html))) references.add(match[1]);
    pattern.lastIndex = 0;
  }
  return [...references];
}
async function saveProject(){
  try {
    if (state.app === 'notes') saveActiveNotePage();
    const referencedAssets = collectNotesAssetIds();
    await notesAssets.pruneUnreferenced(referencedAssets);
    const notesAssetsBackup = await notesAssets.exportAll();
    const result = await window.brightdesk.saveProject({ title: $('doc-title').value, docs: state.docs, notesAssets: notesAssetsBackup });
    if (!result?.canceled) setStatus('Project and Notes attachments saved');
  } catch (error) { alert(`Could not save project: ${error.message}`); }
}
function setApp(app){if((launchAppId && app !== launchAppId) || !(configs[app] || genericConfigs[app]) || !installedApp(app))return;state.app=app;state.view='workspace';state.ribbonTab='home';render();persist();}

document.querySelectorAll('.nav[data-app]').forEach(btn=>btn.addEventListener('click',()=>setApp(btn.dataset.app)));
$('manage-apps').addEventListener('click',()=>{if (launchAppId) return; state.view='manager';render();});
$('manage-languages').addEventListener('click',openLanguageManager);
$('display-language').addEventListener('change',event=>changeDisplayLanguage(event.target.value));
$('proofing-language').addEventListener('change',event=>changeProofingLanguage(event.target.value));
$('dictionary-search').addEventListener('input',renderAvailableDictionaryCatalogue);
$('proofing-dictionary').addEventListener('change',event=>{state.selectedDictionary=event.target.value;localStorage.setItem('brightdesk-selected-dictionary',state.selectedDictionary);renderToolbar();});
$('check-current-document').addEventListener('click',checkCurrentDocumentSpelling);
$('back-to-apps').addEventListener('click',()=>{state.view=state.setupComplete?'workspace':'manager';render();});
$('finish-app-setup').addEventListener('click',()=>{if(state.setupComplete){state.view='workspace';render();}else completeAppSetup();});
$('doc-title').addEventListener('change',()=>{activeDoc().title=$('doc-title').value;persist();});
editor.addEventListener('input',()=>{activeDoc().html=editor.innerHTML;persist();});
$('notes-editor').addEventListener('input',saveActiveNotePage);
$('notes-editor').addEventListener('change', event => {
  const task = event.target.closest('input[type="checkbox"][data-note-task="true"]');
  if (!task || !$('notes-editor').contains(task)) return;
  task.toggleAttribute('checked', task.checked);
  saveActiveNotePage();
});
$('notes-editor').addEventListener('click', event => {
  const link = event.target.closest('a[href^="#notes-page-"]');
  if (!link) return;
  event.preventDefault();
  const pageId = decodeURIComponent(link.getAttribute('href').slice('#notes-page-'.length));
  openNotesPage(pageId);
});
$('notes-tags').addEventListener('change',saveActiveNotePage);
$('notes-search').addEventListener('input',renderNotesWorkspace);
$('notes-add-notebook').addEventListener('click',addNotesNotebook);
$('notes-add-section').addEventListener('click',addNotesSection);
$('notes-add-page').addEventListener('click',()=>addNotesPage());
$('notes-add-subpage').addEventListener('click',()=>addNotesPage(activeDoc().activePageId));
$('notes-empty-recycle-bin').addEventListener('click',emptyNotesRecycleBin);
$('doc-title').addEventListener('change',()=>{if(state.app==='notes'){const page=activeNotePage();if(page){page.title=$('doc-title').value||'Untitled page';activeDoc().title=page.title;renderNotesWorkspace();persist();}}});
$('todo-create-form').addEventListener('submit', createTodoTask);
$('todo-search').addEventListener('input', event => { state.todoQuery = event.target.value; renderTodoWorkspace(); });
document.querySelectorAll('[data-todo-view]').forEach(button => button.addEventListener('click', () => { state.todoView = button.dataset.todoView; renderTodoWorkspace(); }));
$('lists-new-list-form').addEventListener('submit', createBrightdeskList);
$('lists-record-form').addEventListener('submit', saveListRecord);
$('lists-add-record').addEventListener('click',()=>openListRecordForm());
$('lists-column-form').addEventListener('submit',addBrightdeskListColumn);
$('lists-search').addEventListener('input',event=>{listQuery=event.target.value;renderListsWorkspace();});
$('lists-status-filter').addEventListener('change',event=>{listStatusFilter=event.target.value;renderListsWorkspace();});
$('lists-sort-button').addEventListener('click',()=>{const list=currentList();if(!list)return;const sorted=window.BrightdeskListsService.sortItems(list.items,$('lists-sort-column').value,$('lists-sort-direction').value);list.items=sorted;saveLists();renderListsWorkspace();});
$('lists-rename').addEventListener('click',renameCurrentList);
$('lists-delete').addEventListener('click',deleteCurrentList);
$('lists-column-type').addEventListener('change',()=>{$('lists-column-options-wrap').hidden=$('lists-column-type').value!=='choice';});
$('export-button').addEventListener('click',exportCurrent);$('open-button').addEventListener('click',openFile);$('save-project').addEventListener('click',saveProject);
function setUpdateMessage(message, loading = false) {
  const msg = $('update-message');
  msg.hidden = false;
  if (!loading) {
    msg.textContent = message;
    return;
  }
  const spinner = document.createElement('span');
  spinner.className = 'bd-motion-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  spinner.textContent = '◌';
  msg.replaceChildren(spinner, document.createTextNode(' ' + message));
}

$('updates-button').addEventListener('click', async () => {
  setUpdateMessage(t('common.updateChecking'), true);
  try {
    const result = await window.brightdesk.checkForUpdates();
    if (!result?.ok) setUpdateMessage(result?.message || 'Update checks are not configured yet.');
  } catch (error) {
    setUpdateMessage(`Update check failed: ${error.message}`);
  }
});
window.brightdesk.onUpdateState?.(updateState => {
  const loading = updateState.status === 'checking' || updateState.status === 'downloading';
  setUpdateMessage(updateState.message || t('common.updateActionFailed'), loading);

  const addActionButton = (label, action, workingLabel) => {
    const button = document.createElement('button');
    button.className = 'text-button';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
      button.disabled = true;
      button.textContent = workingLabel;
      try {
        const result = await action();
        if (result?.ok === false) throw new Error(result.message || t('common.updateActionFailed'));
      } catch (error) {
        button.disabled = false;
        button.textContent = label;
        const detail = document.createElement('span');
        detail.textContent = error.message || t('common.updateActionFailed');
        $('update-message').append(' ', detail);
      }
    });
    $('update-message').append(' ', button);
  };

  if (updateState.status === 'available') {
    addActionButton(t('common.updateDownload'), () => window.brightdesk.downloadUpdate(), t('common.updateDownloadStarting'));
  }
  if (updateState.status === 'downloaded') {
    addActionButton(t('common.updateInstall'), () => window.brightdesk.installUpdate(), t('common.updateInstallStarting'));
  }
});
loadLocal();$('platform').textContent=`Brightdesk desktop · ${window.brightdesk.platform}`;
(async()=>{
  try {
    const version = await window.brightdesk.getVersion();
    if (version) { $('version-label').textContent = `Version ${version}`; $('footer-version').textContent = `Brightdesk ${version}`; }
  } catch (error) { console.warn('The desktop version could not be read.', error); }
  try { await refreshLanguageData(); } catch(error) { console.error('Language packs could not be loaded.',error); }
  try { await refreshDictionaries(); } catch(error) { console.error('Spelling dictionaries could not be loaded.',error); }
  render();
})();
