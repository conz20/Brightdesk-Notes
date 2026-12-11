'use strict';

const SCHEMA_VERSION = 1;
const ROLE_ORDER = Object.freeze({ viewer: 1, editor: 2, owner: 3 });
const VALID_RESOURCE_TYPES = new Set(['notebook', 'section', 'page']);
const MAX_TITLE_LENGTH = 200;

function defaultId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  throw new Error('A secure ID generator is required to create Notes content.');
}

function readOptions(options = {}) {
  return {
    now: typeof options.now === 'function' ? options.now : () => new Date().toISOString(),
    createId: typeof options.createId === 'function' ? options.createId : defaultId
  };
}

function requiredText(value, label, limit = MAX_TITLE_LENGTH) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is required.`);
  const result = value.trim();
  if (result.length > limit) throw new Error(`${label} must be ${limit} characters or fewer.`);
  return result;
}

function createPageRecord(input, order, options) {
  const now = options.now();
  return {
    id: options.createId(),
    title: requiredText(input.title || 'Untitled page', 'Page title'),
    content: typeof input.content === 'string' ? input.content : '',
    format: input.format === 'html' ? 'html' : 'text',
    parentPageId: input.parentPageId || null,
    tags: Array.isArray(input.tags) ? input.tags : [],
    order,
    createdAt: now,
    updatedAt: now,
    permissions: []
  };
}

function createNotesWorkspace({ ownerId, notebookTitle = 'My notebook', sectionTitle = 'General', pageTitle = 'Quick note', initialContent = '', now, createId } = {}) {
  const principalId = requiredText(ownerId, 'Owner identity', 256);
  const options = readOptions({ now, createId });
  const timestamp = options.now();
  const notebookId = options.createId();
  const sectionId = options.createId();
  const page = createPageRecord({ title: pageTitle, content: initialContent }, 0, options);
  const section = {
    id: sectionId,
    title: requiredText(sectionTitle, 'Section title'),
    order: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
    permissions: [],
    pages: [page]
  };
  const notebook = {
    id: notebookId,
    title: requiredText(notebookTitle, 'Notebook title'),
    createdAt: timestamp,
    updatedAt: timestamp,
    permissions: [{ principalId, role: 'owner', createdAt: timestamp }],
    sections: [section]
  };
  return {
    schemaVersion: SCHEMA_VERSION,
    activeNotebookId: notebookId,
    activeSectionId: sectionId,
    activePageId: page.id,
    notebooks: [notebook]
  };
}

function migrateNotesDocument(document, options = {}) {
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    throw new Error('The existing Notes document is invalid.');
  }
  if (Array.isArray(document.notebooks) && document.schemaVersion === SCHEMA_VERSION) return document;
  if (Array.isArray(document.notebooks)) {
    return { ...document, schemaVersion: SCHEMA_VERSION };
  }
  const workspace = createNotesWorkspace({
    ownerId: options.ownerId || 'local-owner',
    notebookTitle: options.notebookTitle || 'My notebook',
    sectionTitle: 'General',
    pageTitle: typeof document.title === 'string' && document.title.trim() ? document.title : 'Quick note',
    initialContent: typeof document.text === 'string' ? document.text : '',
    now: options.now,
    createId: options.createId
  });
  return { ...document, ...workspace, legacyTextMigrated: true };
}

function findSection(notebook, sectionId) {
  if (!notebook || !Array.isArray(notebook.sections)) return null;
  return notebook.sections.find(section => section.id === sectionId) || null;
}

function findPageLocation(notebook, pageId) {
  for (const section of notebook?.sections || []) {
    const page = section.pages?.find(item => item.id === pageId);
    if (page) return { section, page };
  }
  return null;
}

function getPage(notebook, pageId) {
  return findPageLocation(notebook, pageId)?.page || null;
}

function createSection(notebook, input = {}, options = {}) {
  if (!notebook || !Array.isArray(notebook.sections)) throw new Error('The target notebook is invalid.');
  const config = readOptions(options);
  const timestamp = config.now();
  const section = {
    id: config.createId(),
    title: requiredText(input.title, 'Section title'),
    order: notebook.sections.length,
    createdAt: timestamp,
    updatedAt: timestamp,
    permissions: [],
    pages: []
  };
  notebook.sections.push(section);
  notebook.updatedAt = timestamp;
  return section;
}

function createPage(notebook, sectionId, input = {}, options = {}) {
  const section = findSection(notebook, sectionId);
  if (!section) throw new Error('The target section could not be found.');
  const parentPageId = input.parentPageId || null;
  if (parentPageId) {
    const parent = findPageLocation(notebook, parentPageId);
    if (!parent || parent.section.id !== sectionId) {
      throw new Error('The parent page must belong to the same section.');
    }
  }
  const config = readOptions(options);
  const page = createPageRecord({ ...input, parentPageId }, section.pages.length, config);
  section.pages.push(page);
  section.updatedAt = config.now();
  notebook.updatedAt = section.updatedAt;
  return page;
}

function setPageTags(notebook, pageId, tags, actorId) {
  if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) {
    throw new Error('You do not have permission to change page tags.');
  }
  if (!Array.isArray(tags)) throw new Error('Page tags must be a list.');
  if (tags.length > 20) throw new Error('A page can have no more than 20 tags.');
  const normalised = [];
  const seen = new Set();
  for (const value of tags) {
    if (typeof value !== 'string') throw new Error('Each page tag must be text.');
    const tag = value.trim();
    if (!tag) continue;
    if (tag.length > 32) throw new Error('Page tags must be 32 characters or fewer.');
    const key = tag.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      normalised.push(tag);
    }
  }
  const location = findPageLocation(notebook, pageId);
  if (!location) throw new Error('The target page could not be found.');
  location.page.tags = normalised;
  const timestamp = new Date().toISOString();
  location.page.updatedAt = timestamp;
  location.section.updatedAt = timestamp;
  notebook.updatedAt = timestamp;
  return normalised;
}

function renameSection(notebook, sectionId, title, actorId) {
  if (!can(notebook, actorId, 'edit', { type: 'section', id: sectionId })) {
    throw new Error('You do not have permission to rename this section.');
  }
  const section = findSection(notebook, sectionId);
  if (!section) throw new Error('The target section could not be found.');
  section.title = requiredText(title, 'Section title');
  section.updatedAt = new Date().toISOString();
  notebook.updatedAt = section.updatedAt;
  return section;
}

function removePage(notebook, pageId, actorId) {
  if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) {
    throw new Error('You do not have permission to delete this page.');
  }
  const location = findPageLocation(notebook, pageId);
  if (!location) throw new Error('The target page could not be found.');
  if (location.section.pages.some(page => page.parentPageId === pageId)) {
    throw new Error('Delete or move this page’s child pages first.');
  }
  location.section.pages = location.section.pages.filter(page => page.id !== pageId);
  location.section.pages.forEach((page, index) => { page.order = index; });
  const timestamp = new Date().toISOString();
  location.section.updatedAt = timestamp;
  notebook.updatedAt = timestamp;
  return true;
}

function permissionList(notebook, resource) {
  const type = resource?.type || 'notebook';
  if (!VALID_RESOURCE_TYPES.has(type)) throw new Error('Unsupported permission resource type.');
  if (type === 'notebook') return [notebook.permissions || []];
  if (type === 'section') {
    const section = findSection(notebook, resource.id);
    if (!section) throw new Error('The permission section could not be found.');
    return [notebook.permissions || [], section.permissions || []];
  }

  const location = findPageLocation(notebook, resource.id);
  if (!location) throw new Error('The permission page could not be found.');
  const ancestors = [];
  let current = location.page;
  const seen = new Set();
  while (current) {
    if (seen.has(current.id)) throw new Error('The page hierarchy contains a cycle.');
    seen.add(current.id);
    ancestors.unshift(current);
    current = current.parentPageId ? getPage(notebook, current.parentPageId) : null;
  }
  return [
    notebook.permissions || [],
    location.section.permissions || [],
    ...ancestors.map(page => page.permissions || [])
  ];
}

function getEffectiveRole(notebook, principalId, resource = { type: 'notebook' }) {
  if (typeof principalId !== 'string' || !principalId.trim()) return null;
  const lists = permissionList(notebook, resource);
  const notebookGrant = lists[0].find(permission => permission.principalId === principalId);
  if (!notebookGrant || !Object.prototype.hasOwnProperty.call(ROLE_ORDER, notebookGrant.role)) return null;
  let effective = notebookGrant.role;
  for (const list of lists.slice(1)) {
    const entry = list.find(permission => permission.principalId === principalId);
    if (!entry) continue;
    if (!Object.prototype.hasOwnProperty.call(ROLE_ORDER, entry.role)) return null;
    if (ROLE_ORDER[entry.role] < ROLE_ORDER[effective]) effective = entry.role;
  }
  return effective;
}

function can(notebook, principalId, action, resource = { type: 'notebook' }) {
  const role = getEffectiveRole(notebook, principalId, resource);
  if (action === 'read') return role !== null;
  if (action === 'edit') return role === 'owner' || role === 'editor';
  if (action === 'managePermissions') return role === 'owner';
  return false;
}

function assertOwner(notebook, actorId) {
  if (!can(notebook, actorId, 'managePermissions')) {
    throw new Error('Only a notebook owner can manage permissions.');
  }
}

function getPermissionTarget(notebook, resource) {
  const type = resource?.type || 'notebook';
  if (type === 'notebook') return notebook;
  if (type === 'section') return findSection(notebook, resource.id);
  if (type === 'page') return findPageLocation(notebook, resource.id)?.page || null;
  throw new Error('Unsupported permission resource type.');
}

function setPermission(notebook, input = {}, actorId) {
  assertOwner(notebook, actorId);
  const principalId = requiredText(input.principalId, 'Person identity', 256);
  if (!Object.prototype.hasOwnProperty.call(ROLE_ORDER, input.role) || input.role === 'owner') {
    throw new Error('Unsupported permission role. Choose Editor or Viewer.');
  }
  const resource = { type: input.resourceType || 'notebook', id: input.resourceId };
  permissionList(notebook, resource);
  if (resource.type !== 'notebook' && !getEffectiveRole(notebook, principalId, { type: 'notebook' })) {
    throw new Error('Grant notebook access before setting a section or page permission.');
  }
  const target = getPermissionTarget(notebook, resource);
  const timestamp = new Date().toISOString();
  if (!Array.isArray(target.permissions)) target.permissions = [];
  const existing = target.permissions.find(item => item.principalId === principalId);
  if (existing) {
    existing.role = input.role;
    existing.updatedAt = timestamp;
  } else {
    target.permissions.push({ principalId, role: input.role, createdAt: timestamp });
  }
  notebook.updatedAt = timestamp;
  return getEffectiveRole(notebook, principalId, resource);
}

function removePermission(notebook, input = {}, actorId) {
  assertOwner(notebook, actorId);
  const principalId = requiredText(input.principalId, 'Person identity', 256);
  const resource = { type: input.resourceType || 'notebook', id: input.resourceId };
  permissionList(notebook, resource);
  const target = getPermissionTarget(notebook, resource);
  const index = target.permissions.findIndex(item => item.principalId === principalId);
  if (index < 0) return false;
  if (resource.type === 'notebook' && target.permissions[index].role === 'owner') {
    const ownerCount = target.permissions.filter(item => item.role === 'owner').length;
    if (ownerCount <= 1) throw new Error('The final owner cannot be removed.');
  }
  target.permissions.splice(index, 1);
  notebook.updatedAt = new Date().toISOString();
  return true;
}

const NotesServiceApi = {
  SCHEMA_VERSION,
  ROLE_ORDER,
  createNotesWorkspace,
  migrateNotesDocument,
  createSection,
  createPage,
  setPageTags,
  renameSection,
  removePage,
  getPage,
  getEffectiveRole,
  can,
  setPermission,
  removePermission
};

if (typeof module !== 'undefined' && module.exports) module.exports = NotesServiceApi;
if (typeof window !== 'undefined') window.BrightdeskNotesService = NotesServiceApi;
