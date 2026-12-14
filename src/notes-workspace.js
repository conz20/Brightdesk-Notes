'use strict';
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesWorkspace = api;
})(typeof window !== 'undefined' ? window : globalThis, function() {
  const VERSION = 1;
  const makeId = () => `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const clean = value => String(value ?? '').trim().slice(0, 160);
  function normalizePage(page = {}) {
    return {
      id: String(page.id || makeId()), parentId: page.parentId ? String(page.parentId) : null,
      title: clean(page.title) || 'Untitled page', content: String(page.content || ''),
      tags: Array.isArray(page.tags) ? [...new Set(page.tags.map(clean).filter(Boolean))].slice(0, 30) : [],
      history: Array.isArray(page.history) ? page.history.slice(0, 50).map(version => ({
        id: String(version.id || makeId()), title: clean(version.title) || 'Untitled page',
        content: String(version.content || ''), tags: Array.isArray(version.tags) ? [...new Set(version.tags.map(clean).filter(Boolean))].slice(0, 30) : [],
        savedAt: version.savedAt || new Date().toISOString()
      })) : [],
      createdAt: page.createdAt || new Date().toISOString(), updatedAt: page.updatedAt || new Date().toISOString()
    };
  }
  function createWorkspace(existing = {}) {
    const source = existing && typeof existing === 'object' ? existing : {};
    return { version: VERSION, notebooks: (Array.isArray(source.notebooks) ? source.notebooks : []).map(book => ({
      id: String(book.id || makeId()), title: clean(book.title) || 'Untitled notebook',
      sections: (Array.isArray(book.sections) ? book.sections : []).map(section => ({
        id: String(section.id || makeId()), title: clean(section.title) || 'New section',
        pages: (Array.isArray(section.pages) ? section.pages : []).map(normalizePage)
      }))
    })),
      recycleBin: (Array.isArray(source.recycleBin) ? source.recycleBin : []).map(entry => ({
        id: String(entry.id || makeId()),
        kind: ['section', 'notebook'].includes(entry.kind) ? entry.kind : 'page',
        title: clean(entry.title),
        notebookId: String(entry.notebookId || ''),
        notebookTitle: clean(entry.notebookTitle),
        sectionId: String(entry.sectionId || ''),
        rootPageId: String(entry.rootPageId || entry.pages?.[0]?.id || ''),
        deletedAt: entry.deletedAt || new Date().toISOString(),
        pages: (Array.isArray(entry.pages) ? entry.pages : []).map(normalizePage),
        sections: (Array.isArray(entry.sections) ? entry.sections : []).map(section => ({
          id: String(section.id || makeId()), title: clean(section.title) || 'New section',
          pages: (Array.isArray(section.pages) ? section.pages : []).map(normalizePage)
        }))
      })).filter(entry => entry.pages.length > 0 || ['section', 'notebook'].includes(entry.kind))
    };
  }
  function createNotebook(workspace, title = 'New notebook') {
    const book = { id: makeId(), title: clean(title) || 'New notebook', sections: [] };
    workspace.notebooks.push(book); return book;
  }
  function createSection(workspace, notebookId, title = 'New section') {
    const book = workspace.notebooks.find(item => item.id === notebookId);
    if (!book) throw new Error('Notebook not found.');
    const section = { id: makeId(), title: clean(title) || 'New section', pages: [] };
    book.sections.push(section); return section;
  }
  function createPage(workspace, notebookId, sectionId, title = 'New page', parentId = null) {
    const section = workspace.notebooks.find(book => book.id === notebookId)?.sections.find(item => item.id === sectionId);
    if (!section) throw new Error('Section not found.');
    if (parentId && !section.pages.some(page => page.id === parentId)) throw new Error('Parent page not found in this section.');
    const now = new Date().toISOString();
    const page = { id: makeId(), parentId, title: clean(title) || 'New page', content: '', tags: [], createdAt: now, updatedAt: now };
    section.pages.push(page); return page;
  }
  function ensureWorkspace(document) {
    if (!document.workspace || typeof document.workspace !== 'object') document.workspace = createWorkspace();
    else document.workspace = createWorkspace(document.workspace);
    let book = document.workspace.notebooks[0];
    if (!book) book = createNotebook(document.workspace, 'My notebook');
    let section = book.sections[0];
    if (!section) section = createSection(document.workspace, book.id, 'General');
    let page = section.pages.find(item => item.id === document.activePageId) || section.pages[0];
    if (!page) {
      page = createPage(document.workspace, book.id, section.id, document.title || 'Quick note');
      page.content = String(document.text || '');
    } else if (document.text && !page.content) {
      page.content = String(document.text);
    }
    document.activePageId = page.id;
    document.text = page.content;
    return document.workspace;
  }
  function getActivePage(document) {
    const workspace = ensureWorkspace(document);
    for (const book of workspace.notebooks) for (const section of book.sections) {
      const page = section.pages.find(item => item.id === document.activePageId);
      if (page) return page;
    }
    return null;
  }
  function findPage(workspace, pageId) {
    for (const book of workspace.notebooks) for (const section of book.sections) {
      const page = section.pages.find(item => item.id === pageId);
      if (page) return { book, section, page };
    }
    return null;
  }
  function updatePage(workspace, pageId, changes = {}) {
    const found = findPage(workspace, pageId);
    if (!found) throw new Error('Page not found.');
    if (Object.hasOwn(changes, 'title')) found.page.title = clean(changes.title) || 'Untitled page';
    if (Object.hasOwn(changes, 'content')) found.page.content = String(changes.content ?? '');
    if (Object.hasOwn(changes, 'tags')) found.page.tags = Array.isArray(changes.tags) ? [...new Set(changes.tags.map(clean).filter(Boolean))].slice(0, 30) : [];
    found.page.updatedAt = new Date().toISOString();
    return found.page;
  }
  function savePageVersion(workspace, pageId) {
    const found = findPage(workspace, pageId);
    if (!found) throw new Error('Page not found.');
    if (!Array.isArray(found.page.history)) found.page.history = [];
    const current = { title: found.page.title, content: found.page.content, tags: [...found.page.tags] };
    const previous = found.page.history[0];
    if (previous && previous.title === current.title && previous.content === current.content && JSON.stringify(previous.tags || []) === JSON.stringify(current.tags)) return previous;
    const version = { id: makeId(), ...current, savedAt: new Date().toISOString() };
    found.page.history.unshift(version);
    found.page.history = found.page.history.slice(0, 50);
    return version;
  }
  function listPageVersions(workspace, pageId) {
    const found = findPage(workspace, pageId);
    if (!found) throw new Error('Page not found.');
    if (!Array.isArray(found.page.history)) found.page.history = [];
    return found.page.history.map(version => ({ ...version, tags: [...(version.tags || [])] }));
  }
  function restorePageVersion(workspace, pageId, versionId) {
    const found = findPage(workspace, pageId);
    if (!found) throw new Error('Page not found.');
    const version = (found.page.history || []).find(item => item.id === versionId);
    if (!version) throw new Error('Page version not found.');
    const snapshot = { title: version.title, content: version.content, tags: [...(version.tags || [])] };
    savePageVersion(workspace, pageId);
    updatePage(workspace, pageId, snapshot);
    return found.page;
  }
  function deletePage(workspace, pageId) {
    const found = findPage(workspace, pageId);
    if (!found) throw new Error('Page not found.');
    const removedIds = new Set([pageId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const page of found.section.pages) {
        if (page.parentId && removedIds.has(page.parentId) && !removedIds.has(page.id)) {
          removedIds.add(page.id); changed = true;
        }
      }
    }
    const removed = found.section.pages.filter(page => removedIds.has(page.id)).map(page => ({ ...page, tags: [...(page.tags || [])] }));
    found.section.pages = found.section.pages.filter(page => !removedIds.has(page.id));
    if (!Array.isArray(workspace.recycleBin)) workspace.recycleBin = [];
    const entry = {
      id: makeId(), notebookId: found.book.id, sectionId: found.section.id,
      rootPageId: found.page.id, deletedAt: new Date().toISOString(), pages: removed
    };
    workspace.recycleBin.unshift(entry);
    return entry;
  }
  function clonePages(pages) {
    return (Array.isArray(pages) ? pages : []).map(page => normalizePage(page));
  }
  function deleteSection(workspace, notebookId, sectionId) {
    const book = workspace.notebooks.find(item => item.id === notebookId);
    if (!book) throw new Error('Notebook not found.');
    const index = book.sections.findIndex(item => item.id === sectionId);
    if (index < 0) throw new Error('Section not found.');
    if (book.sections.length <= 1) throw new Error('Cannot delete the last section in a notebook. Add another section or delete the notebook.');
    const section = book.sections[index];
    const pages = clonePages(section.pages);
    const entry = {
      id: makeId(), kind: 'section', title: section.title,
      notebookId: book.id, notebookTitle: book.title, sectionId: section.id,
      rootPageId: pages[0]?.id || '', deletedAt: new Date().toISOString(), pages
    };
    book.sections.splice(index, 1);
    workspace.recycleBin.unshift(entry);
    return entry;
  }
  function deleteNotebook(workspace, notebookId) {
    const index = workspace.notebooks.findIndex(item => item.id === notebookId);
    if (index < 0) throw new Error('Notebook not found.');
    if (workspace.notebooks.length <= 1) throw new Error('Cannot delete the last notebook. Create another notebook first.');
    const book = workspace.notebooks[index];
    const sections = book.sections.map(section => ({
      id: section.id, title: section.title, pages: clonePages(section.pages)
    }));
    const pages = sections.flatMap(section => section.pages);
    const entry = {
      id: makeId(), kind: 'notebook', title: book.title,
      notebookId: book.id, notebookTitle: book.title, rootPageId: pages[0]?.id || '',
      deletedAt: new Date().toISOString(), pages, sections
    };
    workspace.notebooks.splice(index, 1);
    workspace.recycleBin.unshift(entry);
    return entry;
  }
  function assertRestoredPageIdsAreAvailable(workspace, pages) {
    const existingIds = new Set(workspace.notebooks.flatMap(book => book.sections.flatMap(section => section.pages.map(page => page.id))));
    const restoredIds = new Set();
    for (const page of pages) {
      if (existingIds.has(page.id) || restoredIds.has(page.id)) throw new Error('A page with this saved identity already exists.');
      restoredIds.add(page.id);
    }
  }
  function pageSubtreeIds(pages, rootId) {
    const ids = new Set([rootId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const page of pages) {
        if (page.parentId && ids.has(page.parentId) && !ids.has(page.id)) {
          ids.add(page.id);
          changed = true;
        }
      }
    }
    return ids;
  }
  function movePage(workspace, pageId, targetNotebookId, targetSectionId, newParentId = null) {
    const found = findPage(workspace, pageId);
    if (!found) throw new Error('Page not found.');
    const targetBook = workspace.notebooks.find(book => book.id === targetNotebookId);
    if (!targetBook) throw new Error('Destination notebook not found.');
    const targetSection = targetBook.sections.find(section => section.id === targetSectionId);
    if (!targetSection) throw new Error('Destination section not found.');
    const ids = pageSubtreeIds(found.section.pages, pageId);
    if (newParentId && ids.has(newParentId)) throw new Error('A page cannot be moved inside its own subpage tree.');
    if (newParentId && !targetSection.pages.some(page => page.id === newParentId)) {
      throw new Error('The destination parent page was not found in that section.');
    }
    if (targetSection !== found.section) {
      const existingIds = new Set(targetSection.pages.map(page => page.id));
      if ([...ids].some(id => existingIds.has(id))) throw new Error('The destination section already contains a page with the same identity.');
    }
    const moved = found.section.pages.filter(page => ids.has(page.id));
    if (!moved.length) throw new Error('The selected page tree could not be moved.');
    found.section.pages = found.section.pages.filter(page => !ids.has(page.id));
    found.page.parentId = newParentId || null;
    found.page.updatedAt = new Date().toISOString();
    targetSection.pages.push(...moved);
    return { notebook: targetBook, section: targetSection, page: found.page, pages: moved };
  }
  function moveNotebook(workspace, notebookId, beforeNotebookId = null) {
    const index = workspace.notebooks.findIndex(book => book.id === notebookId);
    if (index < 0) throw new Error('Notebook not found.');
    if (beforeNotebookId === notebookId) return workspace.notebooks[index];
    if (beforeNotebookId && !workspace.notebooks.some(book => book.id === beforeNotebookId)) {
      throw new Error('The destination notebook was not found.');
    }
    const [book] = workspace.notebooks.splice(index, 1);
    const targetIndex = beforeNotebookId
      ? workspace.notebooks.findIndex(item => item.id === beforeNotebookId)
      : workspace.notebooks.length;
    workspace.notebooks.splice(targetIndex < 0 ? workspace.notebooks.length : targetIndex, 0, book);
    return book;
  }
  function moveSection(workspace, notebookId, sectionId, targetNotebookId, beforeSectionId = null) {
    const sourceBook = workspace.notebooks.find(book => book.id === notebookId);
    if (!sourceBook) throw new Error('Source notebook not found.');
    const targetBook = workspace.notebooks.find(book => book.id === targetNotebookId);
    if (!targetBook) throw new Error('Destination notebook not found.');
    const index = sourceBook.sections.findIndex(section => section.id === sectionId);
    if (index < 0) throw new Error('Section not found.');
    const section = sourceBook.sections[index];
    if (beforeSectionId === sectionId && sourceBook === targetBook) return section;
    if (sourceBook !== targetBook && targetBook.sections.some(item => item.id === sectionId)) {
      throw new Error('The destination notebook already contains a section with the same identity.');
    }
    if (beforeSectionId && !targetBook.sections.some(item => item.id === beforeSectionId)) {
      throw new Error('The destination position was not found.');
    }
    sourceBook.sections.splice(index, 1);
    const targetIndex = beforeSectionId
      ? targetBook.sections.findIndex(item => item.id === beforeSectionId)
      : targetBook.sections.length;
    targetBook.sections.splice(targetIndex < 0 ? targetBook.sections.length : targetIndex, 0, section);
    return section;
  }
  function restoreDeletedPage(workspace, entryId) {
    const index = (workspace.recycleBin || []).findIndex(entry => entry.id === entryId);
    if (index < 0) throw new Error('Deleted page not found.');
    const entry = workspace.recycleBin[index];
    if (entry.kind === 'notebook') {
      const restoredSections = (entry.sections || []).map(section => ({
        id: section.id, title: clean(section.title) || 'New section', pages: clonePages(section.pages)
      }));
      assertRestoredPageIdsAreAvailable(workspace, restoredSections.flatMap(section => section.pages));
      const book = workspace.notebooks.find(item => item.id === entry.notebookId);
      const existingSectionIds = new Set();
      for (const existing of workspace.notebooks) for (const section of existing.sections) existingSectionIds.add(section.id);
      if (restoredSections.some(section => existingSectionIds.has(section.id)) ||
          new Set(restoredSections.map(section => section.id)).size !== restoredSections.length) {
        throw new Error('A section with this saved identity already exists.');
      }
      if (book) {
        if (book.title !== (clean(entry.title) || 'Recovered notebook')) {
          throw new Error('A different notebook is already using this saved identity.');
        }
        book.sections.push(...restoredSections);
      } else {
        workspace.notebooks.push({
          id: entry.notebookId || makeId(),
          title: clean(entry.title) || 'Recovered notebook',
          sections: restoredSections
        });
      }
      workspace.recycleBin.splice(index, 1);
      return restoredSections.flatMap(section => section.pages).find(page => page.id === entry.rootPageId) ||
        restoredSections.flatMap(section => section.pages)[0] || null;
    }
    if (entry.kind === 'section') {
      let book = workspace.notebooks.find(item => item.id === entry.notebookId);
      if (!book) {
        book = { id: entry.notebookId || makeId(), title: clean(entry.notebookTitle) || 'Recovered notes', sections: [] };
        workspace.notebooks.push(book);
      }
      if (book.sections.some(section => section.id === entry.sectionId)) throw new Error('A section with this saved identity already exists.');
      const pages = clonePages(entry.pages);
      assertRestoredPageIdsAreAvailable(workspace, pages);
      const section = {
        id: entry.sectionId || makeId(), title: clean(entry.title) || 'Recovered pages', pages
      };
      book.sections.push(section);
      workspace.recycleBin.splice(index, 1);
      return pages.find(page => page.id === entry.rootPageId) || pages[0] || null;
    }
    const book = workspace.notebooks.find(item => item.id === entry.notebookId) || workspace.notebooks[0] || createNotebook(workspace, 'Recovered notes');
    const section = book.sections.find(item => item.id === entry.sectionId) || book.sections[0] || createSection(workspace, book.id, 'Recovered pages');
    const pages = clonePages(entry.pages);
    assertRestoredPageIdsAreAvailable(workspace, pages);
    const restoredIds = new Set(pages.map(page => page.id));
    for (const page of pages) {
      if (page.id === entry.rootPageId && page.parentId && !restoredIds.has(page.parentId) &&
          !workspace.notebooks.some(item => item.sections.some(group => group.pages.some(candidate => candidate.id === page.parentId)))) {
        page.parentId = null;
      }
    }
    section.pages.push(...pages);
    workspace.recycleBin.splice(index, 1);
    return pages.find(page => page.id === entry.rootPageId) || pages[0] || null;
  }
  function permanentlyDeletePage(workspace, entryId) {
    if (!Array.isArray(workspace.recycleBin)) workspace.recycleBin = [];
    const index = workspace.recycleBin.findIndex(entry => entry.id === entryId);
    if (index < 0) return false;
    workspace.recycleBin.splice(index, 1);
    return true;
  }
  function emptyRecycleBin(workspace) {
    const count = Array.isArray(workspace.recycleBin) ? workspace.recycleBin.length : 0;
    workspace.recycleBin = [];
    return count;
  }
  function searchPages(workspace, query) {
    const term = String(query || '').trim().toLocaleLowerCase();
    if (!term) return [];
    const results = [];
    for (const book of workspace.notebooks) for (const section of book.sections) for (const page of section.pages) {
      const haystack = [page.title, page.content.replace(/<[^>]*>/g, ' '), ...(page.tags || [])].join(' ').toLocaleLowerCase();
      if (haystack.includes(term)) results.push({ notebookId: book.id, notebook: book.title, sectionId: section.id, section: section.title, page });
    }
    return results;
  }
  function buildPageTree(pages) {
    const nodes = new Map((Array.isArray(pages) ? pages : []).map(page => [page.id, { page, children: [] }]));
    const roots = [];
    for (const node of nodes.values()) {
      let parentId = node.page.parentId;
      let cyclic = false;
      const chain = new Set([node.page.id]);
      while (parentId && nodes.has(parentId)) {
        if (chain.has(parentId)) { cyclic = true; break; }
        chain.add(parentId);
        parentId = nodes.get(parentId).page.parentId;
      }
      const parent = node.page.parentId && nodes.get(node.page.parentId);
      if (parent && parent !== node && !cyclic) parent.children.push(node);
      else roots.push(node);
    }
    return roots;
  }
  return { VERSION, createWorkspace, createNotebook, createSection, createPage, ensureWorkspace, getActivePage, findPage, updatePage, savePageVersion, listPageVersions, restorePageVersion, deletePage, deleteSection, deleteNotebook, movePage, moveSection, moveNotebook, restoreDeletedPage, permanentlyDeletePage, emptyRecycleBin, searchPages, buildPageTree };
});
