'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesWorkspace = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const templates = {
    blank: '',
    meeting: '## Attendees\n\n## Agenda\n\n## Decisions\n\n## Actions\n',
    project: '## Goal\n\n## Notes\n\n## Next steps\n',
    daily: '## Priorities\n\n## Notes\n\n## Follow-up\n',
    research: '## Question\n\n## Findings\n\n## Sources\n'
  };

  function createId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function now() {
    return new Date().toISOString();
  }

  function titleValue(value, fallback) {
    const valueText = String(value == null ? '' : value).trim();
    if (!valueText) throw new Error('Enter a name before saving.');
    if (valueText.length > 120) throw new Error('Names must be 120 characters or fewer.');
    return valueText || fallback;
  }

  function makePage(title, content, parentPageId) {
    const stamp = now();
    return {
      id: createId('page'),
      title: title,
      content: String(content == null ? '' : content),
      tags: [],
      parentPageId: parentPageId || null,
      createdAt: stamp,
      updatedAt: stamp
    };
  }

  function makeSection(title) {
    return {
      id: createId('section'),
      title: title,
      pages: [makePage('Quick Notes', '', null)]
    };
  }

  function syncLegacyFields(doc) {
    const page = getCurrentPage(doc);
    doc.title = page.title;
    doc.text = page.content;
    return page;
  }

  function ensureDocument(input) {
    const doc = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
    if (!Array.isArray(doc.notebooks) || doc.notebooks.length === 0) {
      let legacyTitle = String(doc.title || 'Quick Notes');
      if (legacyTitle === 'Untitled note') legacyTitle = 'Quick Notes';
      const notebook = {
        id: createId('notebook'),
        title: 'My Notebook',
        sections: [{
          id: createId('section'),
          title: 'General',
          pages: [makePage(legacyTitle, String(doc.text == null ? '' : doc.text), null)]
        }]
      };
      doc.notebooks = [notebook];
      doc.activeNotebookId = notebook.id;
      doc.activeSectionId = notebook.sections[0].id;
      doc.activePageId = notebook.sections[0].pages[0].id;
    }

    doc.notebooks = doc.notebooks.filter(notebook => notebook && typeof notebook === 'object' && !Array.isArray(notebook));
    if (!doc.notebooks.length) {
      return ensureDocument({ title: doc.title, text: doc.text });
    }

    doc.notebooks.forEach(notebook => {
      if (!notebook.id) notebook.id = createId('notebook');
      notebook.title = String(notebook.title || 'Untitled notebook');
      if (!Array.isArray(notebook.sections)) notebook.sections = [];
      notebook.sections = notebook.sections.filter(section => section && typeof section === 'object' && !Array.isArray(section));
      notebook.sections.forEach(section => {
        if (!section.id) section.id = createId('section');
        section.title = String(section.title || 'Untitled section');
        if (!Array.isArray(section.pages)) section.pages = [];
        section.pages = section.pages.filter(page => page && typeof page === 'object' && !Array.isArray(page));
        section.pages.forEach(page => {
          if (!page.id) page.id = createId('page');
          page.title = String(page.title || 'Untitled page');
          page.content = String(page.content == null ? '' : page.content);
          page.tags = Array.isArray(page.tags) ? page.tags.map(tag => String(tag).trim()).filter(Boolean) : [];
          page.parentPageId = page.parentPageId || null;
          page.createdAt = page.createdAt || now();
          page.updatedAt = page.updatedAt || page.createdAt;
        });
        if (!section.pages.length) section.pages.push(makePage('Quick Notes', '', null));
      });
      if (!notebook.sections.length) notebook.sections.push(makeSection('General'));
    });

    const notebook = doc.notebooks.find(item => item.id === doc.activeNotebookId) || doc.notebooks[0];
    const section = notebook.sections.find(item => item.id === doc.activeSectionId) || notebook.sections[0];
    let page = section.pages.find(item => item.id === doc.activePageId);
    if (!page) page = section.pages.find(item => !item.parentPageId) || section.pages[0];
    doc.activeNotebookId = notebook.id;
    doc.activeSectionId = section.id;
    doc.activePageId = page.id;
    syncLegacyFields(doc);
    return doc;
  }

  function getContext(doc) {
    ensureDocument(doc);
    const notebook = doc.notebooks.find(item => item.id === doc.activeNotebookId);
    const section = notebook.sections.find(item => item.id === doc.activeSectionId);
    const page = section.pages.find(item => item.id === doc.activePageId);
    return { notebook: notebook, section: section, page: page };
  }

  function getCurrentPage(doc) {
    return getContext(doc).page;
  }

  function setActivePage(doc, notebook, section, page) {
    doc.activeNotebookId = notebook.id;
    doc.activeSectionId = section.id;
    doc.activePageId = page.id;
    syncLegacyFields(doc);
    return page;
  }

  function createNotebook(doc, name) {
    ensureDocument(doc);
    const notebook = {
      id: createId('notebook'),
      title: titleValue(name, 'New Notebook'),
      sections: [makeSection('General')]
    };
    doc.notebooks.push(notebook);
    setActivePage(doc, notebook, notebook.sections[0], notebook.sections[0].pages[0]);
    return notebook;
  }

  function createSection(doc, name) {
    const context = getContext(doc);
    const section = makeSection(titleValue(name, 'New Section'));
    context.notebook.sections.push(section);
    setActivePage(doc, context.notebook, section, section.pages[0]);
    return section;
  }

  function createPage(doc, name, options) {
    const context = getContext(doc);
    const config = options && typeof options === 'object' ? options : {};
    const parentId = config.parentPageId || null;
    const parent = parentId ? context.section.pages.find(page => page.id === parentId) : null;
    const safeParentId = parent ? parent.id : null;
    const template = Object.prototype.hasOwnProperty.call(templates, config.template) ? config.template : 'blank';
    const fallback = safeParentId ? 'Untitled subpage' : 'Untitled page';
    const page = makePage(titleValue(name, fallback), templates[template], safeParentId);
    context.section.pages.push(page);
    setActivePage(doc, context.notebook, context.section, page);
    return page;
  }

  function selectPage(doc, notebookId, sectionId, pageId) {
    ensureDocument(doc);
    const notebook = doc.notebooks.find(item => item.id === notebookId);
    if (!notebook) return false;
    const section = notebook.sections.find(item => item.id === sectionId);
    if (!section) return false;
    const page = section.pages.find(item => item.id === pageId);
    if (!page) return false;
    setActivePage(doc, notebook, section, page);
    return true;
  }

  function renameCurrentPage(doc, name) {
    const page = getCurrentPage(doc);
    page.title = titleValue(name, page.title);
    page.updatedAt = now();
    syncLegacyFields(doc);
    return page;
  }

  function updateCurrentPageContent(doc, content) {
    const page = getCurrentPage(doc);
    page.content = String(content == null ? '' : content);
    page.updatedAt = now();
    syncLegacyFields(doc);
    return page;
  }

  function updateCurrentPageTags(doc, tags) {
    const page = getCurrentPage(doc);
    const values = Array.isArray(tags) ? tags : String(tags == null ? '' : tags).split(',');
    const seen = new Set();
    page.tags = values.map(value => String(value).trim()).filter(value => {
      const key = value.toLocaleLowerCase();
      if (!value || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 20);
    page.updatedAt = now();
    return page.tags;
  }

  function deleteCurrentPage(doc) {
    const context = getContext(doc);
    const target = context.page;
    const removed = new Set([target.id]);
    let changed = true;
    while (changed) {
      changed = false;
      context.section.pages.forEach(page => {
        if (page.parentPageId && removed.has(page.parentPageId) && !removed.has(page.id)) {
          removed.add(page.id);
          changed = true;
        }
      });
    }
    context.section.pages = context.section.pages.filter(page => !removed.has(page.id));
    if (!context.section.pages.length) context.section.pages.push(makePage('Quick Notes', '', null));
    const nextPage = context.section.pages.find(page => page.parentPageId === target.parentPageId) || context.section.pages[0];
    setActivePage(doc, context.notebook, context.section, nextPage);
    return removed.size;
  }

  function searchPages(doc, query) {
    ensureDocument(doc);
    const needle = String(query == null ? '' : query).trim().toLocaleLowerCase();
    if (!needle) return [];
    const results = [];
    doc.notebooks.forEach(notebook => notebook.sections.forEach(section => section.pages.forEach(page => {
      const searchable = [page.title, page.content, page.tags.join(' ')].join('\n').toLocaleLowerCase();
      const index = searchable.indexOf(needle);
      if (index < 0) return;
      const source = page.content.replace(/\s+/g, ' ').trim();
      results.push({
        notebook: notebook,
        section: section,
        page: page,
        snippet: source.slice(0, 140)
      });
    })));
    return results;
  }

  function exportPayload(doc, textOverride) {
    const context = getContext(doc);
    return {
      kind: 'notes',
      title: context.page.title,
      text: String(textOverride == null ? context.page.content : textOverride),
      tags: context.page.tags.slice(),
      notebook: context.notebook.title,
      section: context.section.title
    };
  }

  function importDocument(data) {
    const source = data && typeof data === 'object' ? data : {};
    return ensureDocument({
      title: source.title || 'Quick Notes',
      text: source.text || '',
      notebooks: source.notebooks,
      activeNotebookId: source.activeNotebookId,
      activeSectionId: source.activeSectionId,
      activePageId: source.activePageId
    });
  }

  function flattenPages(section) {
    const ordered = [];
    const visited = new Set();
    function append(parentId, depth) {
      section.pages.forEach(page => {
        if ((page.parentPageId || null) !== parentId || visited.has(page.id)) return;
        visited.add(page.id);
        ordered.push({ page: page, depth: depth });
        append(page.id, depth + 1);
      });
    }
    append(null, 0);
    section.pages.forEach(page => {
      if (!visited.has(page.id)) {
        visited.add(page.id);
        ordered.push({ page: page, depth: 0 });
        append(page.id, 1);
      }
    });
    return ordered;
  }

  function button(text, className) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = className || 'notes-tree-item';
    item.textContent = text;
    return item;
  }

  function renderTree(root, doc) {
    const nav = root.querySelector('#notes-tree');
    if (!nav) return;
    nav.replaceChildren();
    const query = root.querySelector('#notes-search').value.trim();
    if (query) {
      const matches = searchPages(doc, query);
      if (!matches.length) {
        const empty = document.createElement('p');
        empty.className = 'notes-tree-empty';
        empty.textContent = 'No pages match that search.';
        nav.append(empty);
        return;
      }
      matches.forEach(match => {
        const item = button(match.page.title, 'notes-tree-item notes-search-result');
        item.dataset.notesPage = match.page.id;
        item.dataset.notebookId = match.notebook.id;
        item.dataset.sectionId = match.section.id;
        const path = document.createElement('small');
        path.textContent = match.notebook.title + ' › ' + match.section.title;
        item.append(path);
        nav.append(item);
      });
      return;
    }

    doc.notebooks.forEach(notebook => {
      const group = document.createElement('section');
      group.className = 'notes-tree-notebook';
      const notebookButton = button('▣  ' + notebook.title, 'notes-tree-heading');
      notebookButton.dataset.notebookId = notebook.id;
      group.append(notebookButton);
      notebook.sections.forEach(section => {
        const sectionButton = button('▸  ' + section.title, 'notes-tree-section');
        sectionButton.dataset.notebookId = notebook.id;
        sectionButton.dataset.sectionId = section.id;
        group.append(sectionButton);
        flattenPages(section).forEach(entry => {
          const pageButton = button('▤  ' + entry.page.title, 'notes-tree-item');
          pageButton.dataset.notesPage = entry.page.id;
          pageButton.dataset.notebookId = notebook.id;
          pageButton.dataset.sectionId = section.id;
          pageButton.style.paddingLeft = String(13 + (entry.depth * 16)) + 'px';
          if (entry.page.id === doc.activePageId) pageButton.classList.add('active');
          if (entry.page.tags.length) {
            const tagLine = document.createElement('small');
            tagLine.textContent = entry.page.tags.join(', ');
            pageButton.append(tagLine);
          }
          group.append(pageButton);
        });
      });
      nav.append(group);
    });
  }

  function updateStatus(root, message) {
    const status = root.querySelector('#notes-local-status');
    if (status) status.textContent = message;
  }

  function refresh(root) {
    const doc = root._notesDocument;
    if (!doc) return;
    renderTree(root, doc);
    const context = getContext(doc);
    const title = document.getElementById('doc-title');
    if (title && document.activeElement !== title) title.value = context.page.title;
    const tags = root.querySelector('#notes-tags');
    if (tags && document.activeElement !== tags) tags.value = context.page.tags.join(', ');
    const editor = root.querySelector('#notes-editor');
    if (editor && document.activeElement !== editor) editor.value = context.page.content;
    const breadcrumb = root.querySelector('#notes-breadcrumb');
    if (breadcrumb) breadcrumb.textContent = context.notebook.title + ' › ' + context.section.title + ' › ' + context.page.title;
  }

  function handleAction(root, action) {
    const doc = root._notesDocument;
    const changed = root._notesOnChange || function () {};
    try {
      const context = getContext(doc);
      if (action === 'new-notebook') {
        const name = window.prompt('Notebook name', 'New Notebook');
        if (name === null) return;
        createNotebook(doc, name);
      } else if (action === 'new-section') {
        const name = window.prompt('Section name', 'New Section');
        if (name === null) return;
        createSection(doc, name);
      } else if (action === 'new-page') {
        const name = window.prompt('Page name', 'Untitled page');
        if (name === null) return;
        const template = root.querySelector('#notes-template').value;
        createPage(doc, name, { template: template });
      } else if (action === 'new-subpage') {
        const name = window.prompt('Subpage name', context.page.title + ' — subpage');
        if (name === null) return;
        createPage(doc, name, { parentPageId: context.page.id });
      } else if (action === 'delete-page') {
        if (!window.confirm('Delete this page and its nested pages?')) return;
        deleteCurrentPage(doc);
      }
      refresh(root);
      changed();
    } catch (error) {
      updateStatus(root, error.message || 'The notebook change could not be saved.');
    }
  }

  function install(root) {
    root.innerHTML = '<div class="notes-notebook-workspace">' +
      '<aside class="notes-notebook-sidebar" aria-label="Notebook navigation">' +
        '<div class="notes-tree-actions">' +
          '<button type="button" class="primary" data-notes-action="new-notebook">New notebook</button>' +
          '<button type="button" class="secondary" data-notes-action="new-section">New section</button>' +
          '<button type="button" class="secondary" data-notes-action="new-page">New page</button>' +
        '</div>' +
        '<label class="notes-search-label" for="notes-search">Search all pages</label>' +
        '<input id="notes-search" class="notes-search-input" type="search" placeholder="Find words, tags or titles" autocomplete="off">' +
        '<label class="notes-template-label" for="notes-template">New page layout</label>' +
        '<select id="notes-template" class="notes-template-select">' +
          '<option value="blank">Blank page</option>' +
          '<option value="meeting">Meeting notes</option>' +
          '<option value="project">Project notes</option>' +
          '<option value="daily">Daily notes</option>' +
          '<option value="research">Research notes</option>' +
        '</select>' +
        '<nav id="notes-tree" class="notes-tree" aria-label="Your notebooks and pages"></nav>' +
      '</aside>' +
      '<section class="notes-page-panel" aria-label="Notebook page">' +
        '<header class="notes-page-header">' +
          '<div><div class="eyebrow">BRIGHTDESK NOTES</div><p id="notes-breadcrumb" class="notes-breadcrumb"></p></div>' +
          '<div class="notes-page-actions">' +
            '<button type="button" class="secondary" data-notes-action="new-subpage">Add subpage</button>' +
            '<button type="button" class="secondary" data-notes-action="delete-page">Delete page</button>' +
          '</div>' +
        '</header>' +
        '<label class="notes-tags-label" for="notes-tags">Page tags <span>Separate tags with commas</span></label>' +
        '<input id="notes-tags" class="notes-tags-input" type="text" maxlength="500" placeholder="For example: project, meeting, idea">' +
        '<textarea id="notes-editor" aria-label="Notes page content" placeholder="Start typing your note…"></textarea>' +
        '<p id="notes-local-status" class="notes-local-status">Your notebooks are saved on this device. Search covers page titles, text and tags.</p>' +
      '</section>' +
    '</div>';

    root.addEventListener('click', event => {
      const target = event.target;
      const actionButton = target.closest('[data-notes-action]');
      if (actionButton) {
        handleAction(root, actionButton.dataset.notesAction);
        return;
      }
      const pageButton = target.closest('[data-notes-page]');
      if (pageButton) {
        const doc = root._notesDocument;
        selectPage(doc, pageButton.dataset.notebookId, pageButton.dataset.sectionId, pageButton.dataset.notesPage);
        refresh(root);
        (root._notesOnChange || function () {})();
        return;
      }
      const sectionButton = target.closest('[data-section-id]');
      if (sectionButton) {
        const doc = root._notesDocument;
        const notebook = doc.notebooks.find(item => item.id === sectionButton.dataset.notebookId);
        const section = notebook && notebook.sections.find(item => item.id === sectionButton.dataset.sectionId);
        if (notebook && section) {
          const page = section.pages.find(item => !item.parentPageId) || section.pages[0];
          setActivePage(doc, notebook, section, page);
          refresh(root);
          (root._notesOnChange || function () {})();
        }
        return;
      }
      const notebookButton = target.closest('[data-notebook-id]');
      if (notebookButton && !notebookButton.dataset.sectionId && !notebookButton.dataset.notesPage) {
        const doc = root._notesDocument;
        const notebook = doc.notebooks.find(item => item.id === notebookButton.dataset.notebookId);
        if (notebook && notebook.sections.length) {
          const section = notebook.sections[0];
          const page = section.pages.find(item => !item.parentPageId) || section.pages[0];
          setActivePage(doc, notebook, section, page);
          refresh(root);
          (root._notesOnChange || function () {})();
        }
      }
    });

    root.addEventListener('input', event => {
      const doc = root._notesDocument;
      if (!doc) return;
      if (event.target.id === 'notes-editor') {
        updateCurrentPageContent(doc, event.target.value);
        const search = root.querySelector('#notes-search');
        if (search && search.value.trim()) renderTree(root, doc);
        (root._notesOnChange || function () {})();
      } else if (event.target.id === 'notes-search') {
        renderTree(root, doc);
      }
    });

    root.addEventListener('change', event => {
      if (event.target.id === 'notes-tags') {
        updateCurrentPageTags(root._notesDocument, event.target.value);
        renderTree(root, root._notesDocument);
        (root._notesOnChange || function () {})();
      }
    });
  }

  function render(root, doc, onChange) {
    ensureDocument(doc);
    if (!root.dataset.notesWorkspaceReady) {
      install(root);
      root.dataset.notesWorkspaceReady = 'true';
    }
    root._notesDocument = doc;
    root._notesOnChange = typeof onChange === 'function' ? onChange : function () {};
    refresh(root);
    return doc;
  }

  return {
    templates: templates,
    ensureDocument: ensureDocument,
    getCurrentPage: getCurrentPage,
    createNotebook: createNotebook,
    createSection: createSection,
    createPage: createPage,
    selectPage: selectPage,
    renameCurrentPage: renameCurrentPage,
    updateCurrentPageContent: updateCurrentPageContent,
    updateCurrentPageTags: updateCurrentPageTags,
    deleteCurrentPage: deleteCurrentPage,
    searchPages: searchPages,
    exportPayload: exportPayload,
    importDocument: importDocument,
    render: render
  };
});
