'use strict';
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesWorkspace = api;
})(typeof window !== 'undefined' ? window : globalThis, function() {
  const VERSION = 1;
  const makeId = () => `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const clean = value => String(value ?? '').trim().slice(0, 160);
  function createWorkspace(existing = {}) {
    const source = existing && typeof existing === 'object' ? existing : {};
    return { version: VERSION, notebooks: (Array.isArray(source.notebooks) ? source.notebooks : []).map(book => ({
      id: String(book.id || makeId()), title: clean(book.title) || 'Untitled notebook',
      sections: (Array.isArray(book.sections) ? book.sections : []).map(section => ({
        id: String(section.id || makeId()), title: clean(section.title) || 'New section',
        pages: (Array.isArray(section.pages) ? section.pages : []).map(page => ({
          id: String(page.id || makeId()), parentId: page.parentId ? String(page.parentId) : null,
          title: clean(page.title) || 'Untitled page', content: String(page.content || ''),
          tags: Array.isArray(page.tags) ? [...new Set(page.tags.map(clean).filter(Boolean))].slice(0, 30) : [],
          createdAt: page.createdAt || new Date().toISOString(), updatedAt: page.updatedAt || new Date().toISOString()
        }))
      }))
    })) };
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
      const parent = node.page.parentId && nodes.get(node.page.parentId);
      if (parent && parent !== node) parent.children.push(node);
      else roots.push(node);
    }
    const visited = new Set();
    const mark = node => {
      if (visited.has(node.page.id)) return;
      visited.add(node.page.id);
      node.children = node.children.filter(child => !visited.has(child.page.id));
      node.children.forEach(mark);
    };
    roots.forEach(mark);
    for (const node of nodes.values()) if (!visited.has(node.page.id)) roots.push(node);
    return roots;
  }
  return { VERSION, createWorkspace, createNotebook, createSection, createPage, ensureWorkspace, getActivePage, findPage, updatePage, searchPages, buildPageTree };
});
