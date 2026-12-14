'use strict';

(function attachNotesRecovery(root, factory) {
  const notesService = typeof module === 'object' && module.exports
    ? require('./notes-service')
    : root.BrightdeskNotesService;
  const api = factory(notesService);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesRecovery = api;
})(typeof window !== 'undefined' ? window : globalThis, function(NotesService) {
  const MAX_RECOVERY_ITEMS = 1000;
  const MAX_PAGE_DEPTH = 32;

  function requiredWorkspace(workspace) {
    if (!workspace || typeof workspace !== 'object' || !Array.isArray(workspace.notebooks)) {
      throw new Error('The Notes workspace is invalid.');
    }
    return workspace;
  }

  function recoveryBin(workspace, create = false) {
    requiredWorkspace(workspace);
    if (!Array.isArray(workspace.recoveryBin)) {
      if (!create) return [];
      workspace.recoveryBin = [];
    }
    return workspace.recoveryBin;
  }

  function readOptions(options = {}) {
    return {
      now: typeof options.now === 'function' ? options.now : () => new Date().toISOString(),
      createId: typeof options.createId === 'function' ? options.createId : () => {
        if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
          return globalThis.crypto.randomUUID();
        }
        throw new Error('A secure ID generator is required for Recently deleted.');
      }
    };
  }

  function requiredActor(actorId) {
    if (typeof actorId !== 'string' || !actorId.trim()) {
      throw new Error('A local Notes identity is required for this action.');
    }
    return actorId.trim();
  }

  function findNotebook(workspace, notebookId) {
    return workspace.notebooks.find(notebook => notebook.id === notebookId) || null;
  }

  function findSection(notebook, sectionId) {
    return (notebook?.sections || []).find(section => section.id === sectionId) || null;
  }

  function findPage(notebook, pageId) {
    for (const section of notebook?.sections || []) {
      const page = (section.pages || []).find(item => item.id === pageId);
      if (page) return { section, page };
    }
    return null;
  }

  function notebookIdentitySet(notebook) {
    const identifiers = new Set();
    if (notebook?.id) identifiers.add(notebook.id);
    for (const group of notebook?.sectionGroups || []) if (group?.id) identifiers.add(group.id);
    for (const section of notebook?.sections || []) {
      if (section?.id) identifiers.add(section.id);
      for (const page of section?.pages || []) {
        if (page?.id) identifiers.add(page.id);
        for (const version of page?.versions || []) if (version?.id) identifiers.add(version.id);
        for (const attachment of page?.attachments || []) if (attachment?.id) identifiers.add(attachment.id);
      }
    }
    return identifiers;
  }

  function assertNoContentIdCollisions(existingIds, content, includeGroup = false) {
    const ids = [];
    if (content?.id) ids.push(content.id);
    if (includeGroup && content?.group?.id) ids.push(content.group.id);
    for (const section of content?.sections || []) if (section?.id) ids.push(section.id);
    const pages = content?.pages || content?.sections?.flatMap(section => section.pages || []) || [];
    for (const page of pages) {
      if (page?.id) ids.push(page.id);
      for (const version of page?.versions || []) if (version?.id) ids.push(version.id);
      for (const attachment of page?.attachments || []) if (attachment?.id) ids.push(attachment.id);
    }
    for (const id of ids) {
      if (existingIds.has(id)) throw new Error('Restoration would create a duplicate notebook ID. Resolve the conflict before restoring.');
      existingIds.add(id);
    }
  }

  function assertMayEdit(notebook, actorId, type, id) {
    if (!NotesService || typeof NotesService.can !== 'function' ||
        !NotesService.can(notebook, actorId, 'edit', { type, id })) {
      throw new Error('You do not have permission to move this content to Recently deleted.');
    }
  }

  function assertNotebookOwner(notebook, actorId) {
    if (!NotesService || typeof NotesService.getEffectiveRole !== 'function' ||
        NotesService.getEffectiveRole(notebook, actorId, { type: 'notebook' }) !== 'owner') {
      throw new Error('Only a notebook Owner can delete the notebook.');
    }
  }

  function assertRoom(workspace) {
    if (recoveryBin(workspace, true).length >= MAX_RECOVERY_ITEMS) {
      throw new Error(`Recently deleted can hold no more than ${MAX_RECOVERY_ITEMS} items. Permanently delete an item before deleting more content.`);
    }
  }

  function addRecoveryItem(workspace, item) {
    assertRoom(workspace);
    const bin = recoveryBin(workspace, true);
    if (bin.some(existing => existing.id === item.id)) {
      throw new Error('A Recently deleted item with this ID already exists.');
    }
    bin.push(item);
    return item;
  }

  function resequence(items) {
    items.forEach((item, index) => { item.order = index; });
  }

  function findPageTree(section, rootPageId) {
    const pages = Array.isArray(section?.pages) ? section.pages : [];
    const rootIndex = pages.findIndex(page => page.id === rootPageId);
    if (rootIndex < 0) throw new Error('The page to delete could not be found.');

    const byParent = new Map();
    for (const page of pages) {
      const parentId = page.parentPageId || null;
      if (!byParent.has(parentId)) byParent.set(parentId, []);
      byParent.get(parentId).push(page);
    }

    const found = new Set();
    const queue = [{ page: pages[rootIndex], depth: 0 }];
    while (queue.length) {
      const current = queue.shift();
      if (found.has(current.page.id)) throw new Error('The page hierarchy contains a cycle or duplicate relationship.');
      if (current.depth > MAX_PAGE_DEPTH) throw new Error('The page hierarchy exceeds the 32-level limit.');
      found.add(current.page.id);
      for (const child of byParent.get(current.page.id) || []) {
        queue.push({ page: child, depth: current.depth + 1 });
      }
    }

    const entries = pages
      .map((page, index) => ({ index, page }))
      .filter(entry => found.has(entry.page.id));
    return { root: pages[rootIndex], rootIndex, entries };
  }

  function createItem(type, origin, data, actorId, options) {
    return {
      id: options.createId(),
      type,
      deletedAt: options.now(),
      deletedBy: actorId,
      origin,
      data
    };
  }

  function trashPage(workspace, notebookId, sectionId, pageId, actorId, inputOptions = {}) {
    requiredWorkspace(workspace);
    const actor = requiredActor(actorId);
    const notebook = findNotebook(workspace, notebookId);
    if (!notebook) throw new Error('The notebook could not be found.');
    const section = findSection(notebook, sectionId);
    if (!section) throw new Error('The section could not be found.');
    const tree = findPageTree(section, pageId);

    for (const entry of tree.entries) {
      assertMayEdit(notebook, actor, 'page', entry.page.id);
    }

    const options = readOptions(inputOptions);
    const item = createItem('page', {
      notebookId,
      notebookTitle: notebook.title,
      sectionId,
      sectionTitle: section.title,
      notebookIndex: workspace.notebooks.indexOf(notebook),
      sectionIndex: notebook.sections.indexOf(section),
      rootIndex: tree.rootIndex,
      rootParentPageId: tree.root.parentPageId || null,
      pageIndexes: tree.entries.map(entry => entry.index)
    }, {
      rootPageId: pageId,
      pages: tree.entries.map(entry => entry.page)
    }, actor, options);

    addRecoveryItem(workspace, item);
    const removedIds = new Set(tree.entries.map(entry => entry.page.id));
    section.pages = section.pages.filter(page => !removedIds.has(page.id));
    resequence(section.pages);
    if (section.pages.length === 0) {
      NotesService.createPage(notebook, section.id, { title: 'New page' }, { now: options.now, createId: options.createId });
    }
    const timestamp = options.now();
    section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;

    if (removedIds.has(workspace.activePageId)) {
      workspace.activePageId = section.pages[0]?.id || null;
    }
    return item;
  }

  function trashSection(workspace, notebookId, sectionId, actorId, inputOptions = {}) {
    requiredWorkspace(workspace);
    const actor = requiredActor(actorId);
    const notebook = findNotebook(workspace, notebookId);
    if (!notebook) throw new Error('The notebook could not be found.');
    const section = findSection(notebook, sectionId);
    if (!section) throw new Error('The section could not be found.');

    assertMayEdit(notebook, actor, 'section', sectionId);
    for (const page of section.pages || []) {
      assertMayEdit(notebook, actor, 'page', page.id);
    }

    const options = readOptions(inputOptions);
    const sectionIndex = notebook.sections.indexOf(section);
    const item = createItem('section', {
      notebookId,
      notebookTitle: notebook.title,
      sectionId,
      sectionTitle: section.title,
      notebookIndex: workspace.notebooks.indexOf(notebook),
      sectionIndex,
      sectionGroup: (notebook.sectionGroups || []).find(group => group.id === section.groupId) || null
    }, { section }, actor, options);

    addRecoveryItem(workspace, item);
    notebook.sections.splice(sectionIndex, 1);
    resequence(notebook.sections);
    if (notebook.sections.length === 0) {
      const replacement = NotesService.createSection(notebook, { title: 'General' }, { now: options.now, createId: options.createId });
      NotesService.createPage(notebook, replacement.id, { title: 'New page' }, { now: options.now, createId: options.createId });
    }
    const timestamp = options.now();
    notebook.updatedAt = timestamp;

    if (workspace.activeSectionId === sectionId) {
      const replacement = notebook.sections[0] || null;
      workspace.activeSectionId = replacement?.id || null;
      workspace.activePageId = replacement?.pages?.[0]?.id || null;
    }
    return item;
  }

  function trashNotebook(workspace, notebookId, actorId, inputOptions = {}) {
    requiredWorkspace(workspace);
    const actor = requiredActor(actorId);
    const notebook = findNotebook(workspace, notebookId);
    if (!notebook) throw new Error('The notebook could not be found.');
    assertNotebookOwner(notebook, actor);

    const options = readOptions(inputOptions);
    const notebookIndex = workspace.notebooks.indexOf(notebook);
    const item = createItem('notebook', {
      notebookId,
      notebookTitle: notebook.title,
      notebookIndex
    }, { notebook }, actor, options);

    addRecoveryItem(workspace, item);
    workspace.notebooks.splice(notebookIndex, 1);
    resequence(workspace.notebooks);
    if (workspace.notebooks.length === 0) {
      const replacement = NotesService.createNotesWorkspace({
        ownerId: actor,
        notebookTitle: 'New notebook',
        pageTitle: 'New page',
        now: options.now,
        createId: options.createId
      });
      workspace.notebooks.push(replacement.notebooks[0]);
    }
    if (workspace.activeNotebookId === notebookId) {
      const replacement = workspace.notebooks[0] || null;
      workspace.activeNotebookId = replacement?.id || null;
      workspace.activeSectionId = replacement?.sections?.[0]?.id || null;
      workspace.activePageId = replacement?.sections?.[0]?.pages?.[0]?.id || null;
    }
    return item;
  }

  function list(workspace) {
    return recoveryBin(workspace).slice().sort((left, right) => {
      const a = Date.parse(left.deletedAt) || 0;
      const b = Date.parse(right.deletedAt) || 0;
      return b - a;
    });
  }

  function getItem(workspace, itemId) {
    return recoveryBin(workspace).find(item => item.id === itemId) || null;
  }

  function assertItemOwner(item, actorId) {
    if (!item || item.deletedBy !== actorId) {
      throw new Error('You do not have permission to change this Recently deleted item.');
    }
  }

  function allPagesForItem(item) {
    if (item?.type === 'page') return Array.isArray(item.data?.pages) ? item.data.pages : [];
    if (item?.type === 'section') return Array.isArray(item.data?.section?.pages) ? item.data.section.pages : [];
    if (item?.type === 'notebook') {
      return (item.data?.notebook?.sections || []).flatMap(section => section.pages || []);
    }
    return [];
  }

  function getAttachments(item) {
    if (!item || !['page', 'section', 'notebook'].includes(item.type)) return [];
    const seen = new Set();
    const attachments = [];
    for (const page of allPagesForItem(item)) {
      for (const attachment of page.attachments || []) {
        if (!attachment || typeof attachment.id !== 'string' || !attachment.id || seen.has(attachment.id)) continue;
        seen.add(attachment.id);
        attachments.push(attachment);
      }
    }
    return attachments;
  }

  function removeItem(workspace, item) {
    const bin = recoveryBin(workspace);
    const index = bin.findIndex(value => value.id === item.id);
    if (index < 0) throw new Error('The Recently deleted item is no longer available.');
    bin.splice(index, 1);
    return item;
  }

  function restoreNotebook(workspace, item, options) {
    const notebook = item.data.notebook;
    if (!notebook || typeof notebook.id !== 'string') throw new Error('The deleted notebook data is invalid.');
    const existingIds = new Set();
    for (const activeNotebook of workspace.notebooks) {
      for (const id of notebookIdentitySet(activeNotebook)) existingIds.add(id);
    }
    assertNoContentIdCollisions(existingIds, {
      id: notebook.id,
      sections: notebook.sections || []
    });
    for (const group of notebook.sectionGroups || []) {
      if (existingIds.has(group.id)) throw new Error('Restoration would create a duplicate notebook ID. Resolve the conflict before restoring.');
      existingIds.add(group.id);
    }
    const index = Math.max(0, Math.min(item.origin.notebookIndex, workspace.notebooks.length));
    workspace.notebooks.splice(index, 0, notebook);
    resequence(workspace.notebooks);
    workspace.activeNotebookId = notebook.id;
    workspace.activeSectionId = notebook.sections?.[0]?.id || null;
    workspace.activePageId = notebook.sections?.[0]?.pages?.[0]?.id || null;
    notebook.updatedAt = options.now();
    return notebook;
  }

  function restoreSection(workspace, item, options) {
    const notebook = findNotebook(workspace, item.origin.notebookId);
    if (!notebook) throw new Error('Restore the notebook first; the original notebook is not currently available.');
    if (!item.data?.section || typeof item.data.section.id !== 'string' || !Array.isArray(item.data.section.pages)) {
      throw new Error('The deleted section data is invalid.');
    }
    const existingIds = notebookIdentitySet(notebook);
    assertNoContentIdCollisions(existingIds, item.data.section);
    assertMayEdit(notebook, item.deletedBy, 'notebook', notebook.id);
    const groupId = item.data.section.groupId || null;
    if (groupId && !(notebook.sectionGroups || []).some(group => group.id === groupId)) {
      const savedGroup = item.origin.sectionGroup;
      if (!savedGroup || savedGroup.id !== groupId) {
        throw new Error('The original section group is no longer available; restore cannot preserve the section location.');
      }
      if (existingIds.has(savedGroup.id)) {
        throw new Error('Restoration would create a duplicate notebook ID. Resolve the conflict before restoring.');
      }
      notebook.sectionGroups = Array.isArray(notebook.sectionGroups) ? notebook.sectionGroups : [];
      const groupIndex = Math.max(0, Math.min(Number(savedGroup.order) || 0, notebook.sectionGroups.length));
      notebook.sectionGroups.splice(groupIndex, 0, savedGroup);
      resequence(notebook.sectionGroups);
    }
    const index = Math.max(0, Math.min(item.origin.sectionIndex, notebook.sections.length));
    notebook.sections.splice(index, 0, item.data.section);
    resequence(notebook.sections);
    const timestamp = options.now();
    notebook.updatedAt = timestamp;
    item.data.section.updatedAt = timestamp;
    workspace.activeNotebookId = notebook.id;
    workspace.activeSectionId = item.data.section.id;
    workspace.activePageId = item.data.section.pages?.[0]?.id || null;
    return item.data.section;
  }

  function restorePage(workspace, item, options) {
    const notebook = findNotebook(workspace, item.origin.notebookId);
    if (!notebook) throw new Error('Restore the notebook first; the original notebook is not currently available.');
    const section = findSection(notebook, item.origin.sectionId);
    if (!section) throw new Error('Restore the original section first; it is not currently available.');
    assertMayEdit(notebook, item.deletedBy, 'section', section.id);

    const pages = item.data.pages;
    if (!Array.isArray(pages) || !pages.length || !pages.some(page => page.id === item.data.rootPageId)) {
      throw new Error('The deleted page data is invalid.');
    }
    const existingIds = notebookIdentitySet(notebook);
    for (const page of pages) {
      if (existingIds.has(page.id)) {
        throw new Error('Restoration would create a duplicate notebook ID. Resolve the conflict before restoring.');
      }
      existingIds.add(page.id);
      for (const version of page.versions || []) {
        if (existingIds.has(version.id)) {
          throw new Error('Restoration would create a duplicate notebook ID. Resolve the conflict before restoring.');
        }
        existingIds.add(version.id);
      }
      for (const attachment of page.attachments || []) {
        if (existingIds.has(attachment.id)) {
          throw new Error('Restoration would create a duplicate notebook ID. Resolve the conflict before restoring.');
        }
        existingIds.add(attachment.id);
      }
    }
    const root = pages.find(page => page.id === item.data.rootPageId);
    const parentId = item.origin.rootParentPageId || null;
    if (parentId) {
      const parent = findPage(notebook, parentId);
      if (!parent || parent.section.id !== section.id) {
        const parentInRecovery = recoveryBin(workspace).some(candidate =>
          candidate.id !== item.id && allPagesForItem(candidate).some(page => page.id === parentId));
        if (parentInRecovery) throw new Error('Restore the parent page first, then restore this subpage.');
        throw new Error('The original parent page is no longer available; the page cannot be restored without losing its hierarchy.');
      }
    }
    const entries = pages.map((page, index) => ({
      page,
      index: Number.isInteger(item.origin.pageIndexes?.[index]) ? item.origin.pageIndexes[index] : item.origin.rootIndex + index
    })).sort((left, right) => left.index - right.index);

    for (const entry of entries) {
      const index = Math.max(0, Math.min(entry.index, section.pages.length));
      section.pages.splice(index, 0, entry.page);
    }
    resequence(section.pages);
    const timestamp = options.now();
    section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    workspace.activeNotebookId = notebook.id;
    workspace.activeSectionId = section.id;
    workspace.activePageId = item.data.rootPageId;
    return root;
  }

  function restore(workspace, itemId, actorId, inputOptions = {}) {
    requiredWorkspace(workspace);
    const actor = requiredActor(actorId);
    const item = getItem(workspace, itemId);
    assertItemOwner(item, actor);
    const options = readOptions(inputOptions);
    let restored;

    if (item.type === 'notebook') restored = restoreNotebook(workspace, item, options);
    else if (item.type === 'section') restored = restoreSection(workspace, item, options);
    else if (item.type === 'page') restored = restorePage(workspace, item, options);
    else throw new Error('This Recently deleted item type is not supported.');

    removeItem(workspace, item);
    return restored;
  }

  function permanentlyDelete(workspace, itemId, actorId) {
    requiredWorkspace(workspace);
    const actor = requiredActor(actorId);
    const item = getItem(workspace, itemId);
    assertItemOwner(item, actor);
    return removeItem(workspace, item);
  }

  return Object.freeze({
    MAX_RECOVERY_ITEMS,
    list,
    getItem,
    getAttachments,
    trashPage,
    trashSection,
    trashNotebook,
    restore,
    permanentlyDelete
  });
});
