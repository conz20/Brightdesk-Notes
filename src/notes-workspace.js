'use strict';
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesWorkspace = api;
})(typeof window !== 'undefined' ? window : globalThis, function() {
  const VERSION = 1;
  const id = () => `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const clean = value => String(value ?? '').trim().slice(0, 160);
  function createWorkspace(existing = {}) {
    const source = existing && typeof existing === 'object' ? existing : {};
    const notebooks = Array.isArray(source.notebooks) ? source.notebooks : [];
    const normalized = notebooks.map(book => ({
      id: String(book.id || id()), title: clean(book.title) || 'Untitled notebook',
      sections: (Array.isArray(book.sections) ? book.sections : []).map(section => ({
        id: String(section.id || id()), title: clean(section.title) || 'New section',
        pages: (Array.isArray(section.pages) ? section.pages : []).map(page => ({
          id: String(page.id || id()), parentId: page.parentId ? String(page.parentId) : null,
          title: clean(page.title) || 'Untitled page', content: String(page.content || ''),
          tags: Array.isArray(page.tags) ? page.tags.map(clean).filter(Boolean).slice(0, 30) : [],
          createdAt: page.createdAt || new Date().toISOString(), updatedAt: page.updatedAt || new Date().toISOString()
        }))
      }))
    }));
    return { version: VERSION, notebooks: normalized };
  }
  function createNotebook(workspace, title = 'New notebook') {
    const book = { id: id(), title: clean(title) || 'New notebook', sections: [] };
    workspace.notebooks.push(book); return book;
  }
  function createSection(workspace, notebookId, title = 'New section') {
    const book = workspace.notebooks.find(item => item.id === notebookId);
    if (!book) throw new Error('Notebook not found.');
    const section = { id: id(), title: clean(title) || 'New section', pages: [] };
    book.sections.push(section); return section;
  }
  function createPage(workspace, notebookId, sectionId, title = 'New page', parentId = null) {
    const section = workspace.notebooks.find(book => book.id === notebookId)?.sections.find(item => item.id === sectionId);
    if (!section) throw new Error('Section not found.');
    if (parentId && !section.pages.some(page => page.id === parentId)) throw new Error('Parent page not found in this section.');
    const now = new Date().toISOString();
    const page = { id: id(), parentId, title: clean(title) || 'New page', content: '', tags: [], createdAt: now, updatedAt: now };
    section.pages.push(page); return page;
  }
  function updatePage(workspace, pageId, changes = {}) {
    for (const book of workspace.notebooks) for (const section of book.sections) {
      const page = section.pages.find(item => item.id === pageId);
      if (page) {
        if (Object.hasOwn(changes, 'title')) page.title = clean(changes.title) || 'Untitled page';
        if (Object.hasOwn(changes, 'content')) page.content = String(changes.content ?? '');
        if (Object.hasOwn(changes, 'tags')) page.tags = Array.isArray(changes.tags) ? [...new Set(changes.tags.map(clean).filter(Boolean))].slice(0, 30) : [];
        page.updatedAt = new Date().toISOString(); return page;
      }
    }
    throw new Error('Page not found.');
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
  return { VERSION, createWorkspace, createNotebook, createSection, createPage, updatePage, searchPages };
});
