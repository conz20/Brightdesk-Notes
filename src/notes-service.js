// Keeps this script's names out of the scope that all page scripts share.
(() => {
  'use strict';

  const SCHEMA_VERSION = 1;
  const ROLE_ORDER = Object.freeze({ viewer: 1, editor: 2, owner: 3 });
  const VALID_RESOURCE_TYPES = new Set(['notebook', 'section', 'page']);
  const MAX_TITLE_LENGTH = 200;
  const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
  const MAX_RECYCLE_BIN_ITEMS = 500;
  const MAX_DELETED_NOTEBOOKS = 50;
  const MAX_PAGE_TEMPLATES = 100;
  const LOCKED_PAGE = 'This page is locked. Unlock it on the Review tab to change it.';
  const INK_TOOLS = Object.freeze(['pen', 'highlighter']);
  const PAGE_BACKGROUNDS = Object.freeze(['#ffffff', '#f6f8fb', '#fff8e8', '#edf6ff', '#eef8f0', '#f7f0ff']);
  const PAGE_BACKGROUND_PATTERNS = Object.freeze([
    'none',
    'dots-small',
    'dots-medium',
    'dots-large',
    'dots-triangle',
    'lines-narrow',
    'lines-college',
    'lines-standard',
    'lines-wide',
    'grid-small',
    'grid-medium',
    'grid-large',
    'grid-very-large'
  ]);

  function utf8ByteLength(value) {
    const text = String(value ?? '');
    if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') return Buffer.byteLength(text, 'utf8');
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length;
    return unescape(encodeURIComponent(text)).length;
  }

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

  function normalisePageBackgroundPattern(value) {
    if (value === undefined || value === null) return PAGE_BACKGROUND_PATTERNS[0];
    const selected = String(value);
    if (!PAGE_BACKGROUND_PATTERNS.includes(selected)) throw new Error('Choose a supported page background pattern.');
    return selected;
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
      reminderAt: input.reminderAt || null,
      pinnedAt: null,
      backgroundColor: input.backgroundColor || PAGE_BACKGROUNDS[0],
      backgroundPattern: normalisePageBackgroundPattern(input.backgroundPattern),
      inkStrokes: Array.isArray(input.inkStrokes) ? input.inkStrokes : [],
      attachments: Array.isArray(input.attachments) ? input.attachments : [],
      versions: Array.isArray(input.versions) ? input.versions : [],
      order,
      createdAt: now,
      updatedAt: now,
      permissions: []
    };
  }

  function createNotesWorkspace({
    ownerId,
    notebookTitle = 'My notebook',
    sectionTitle = 'General',
    pageTitle = 'Quick note',
    initialContent = '',
    now,
    createId
  } = {}) {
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
      sectionGroups: [],
      recycleBin: [],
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

  function isExactTime(value) {
    return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
  }

  // A deleted notebook has to be as sound as an open one, or it could not be restored.
  function validateDeletedNotebooks(document) {
    const deleted = document.deletedNotebooks;
    if (deleted === undefined) return;
    if (!Array.isArray(deleted) || deleted.length > MAX_DELETED_NOTEBOOKS) throw new Error('The deleted notebook collection is invalid.');
    for (const entry of deleted) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry) || !entry.notebook || !isExactTime(entry.deletedAt)) {
        throw new Error('A deleted notebook is invalid.');
      }
    }
    if (deleted.length) validateNotesDocument({ schemaVersion: SCHEMA_VERSION, notebooks: deleted.map(entry => entry.notebook) });
  }

  function validateNotesDocument(document) {
    if (!document || typeof document !== 'object' || Array.isArray(document)) {
      throw new Error('The Notes document is invalid.');
    }
    if (!Array.isArray(document.notebooks)) {
      if (document.text !== undefined && typeof document.text !== 'string') throw new Error('The legacy Notes text is invalid.');
      if (typeof document.text === 'string' && document.text.length > 10 * 1024 * 1024) throw new Error('The legacy Notes text exceeds the 10 MB limit.');
      return document;
    }
    if (document.schemaVersion !== SCHEMA_VERSION) throw new Error('Unsupported Notes schema version.');
    if (document.notebooks.length < 1 || document.notebooks.length > 200) throw new Error('The notebook collection has an invalid size.');

    validateDeletedNotebooks(document);
    validatePageTemplates(document.pageTemplates);

    const identifiers = new Set();
    let totalPages = 0;
    const attachmentIds = new Set();
    const addIdentifier = (value, label) => {
      if (typeof value !== 'string' || !value.trim() || value.length > 128) throw new Error(`The ${label} has an invalid ID.`);
      if (identifiers.has(value)) throw new Error('The notebook structure contains a duplicate ID.');
      identifiers.add(value);
    };
    const validateTitle = (value, label) => requiredText(value, label);
    const validatePermissions = (entries, label, allowOwner = false) => {
      if (entries === undefined && label !== 'notebook') return [];
      if (!Array.isArray(entries) || entries.length > 2000) throw new Error(`The ${label} permissions are invalid.`);
      const principals = new Set();
      for (const entry of entries) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`The ${label} permissions contain an invalid entry.`);
        const principal = requiredText(entry.principalId, 'Person identity', 256);
        if (principals.has(principal)) throw new Error(`The ${label} permissions contain a duplicate person.`);
        principals.add(principal);
        const allowed = allowOwner ? ['owner', 'editor', 'viewer'] : ['editor', 'viewer'];
        if (!allowed.includes(entry.role)) throw new Error('The notebook contains an unsupported permission role.');
      }
      return entries || [];
    };

    for (const notebook of document.notebooks) {
      if (!notebook || typeof notebook !== 'object' || Array.isArray(notebook)) throw new Error('The notebook collection contains an invalid notebook.');
      addIdentifier(notebook.id, 'notebook');
      validateTitle(notebook.title, 'Notebook title');
      if (notebook.color !== undefined && notebook.color !== null && !SECTION_COLOURS.includes(String(notebook.color).toLowerCase()))
        throw new Error('The notebook contains an unsupported colour.');
      const notebookPermissions = validatePermissions(notebook.permissions, 'notebook', true);
      if (!notebookPermissions.some(entry => entry.role === 'owner')) throw new Error('Each notebook must have at least one Owner.');
      const sectionGroups = notebook.sectionGroups === undefined ? [] : notebook.sectionGroups;
      if (!Array.isArray(sectionGroups) || sectionGroups.length > 500) throw new Error('The notebook contains an invalid section-group collection.');
      const groupIds = new Set();
      for (const group of sectionGroups) {
        if (!group || typeof group !== 'object' || Array.isArray(group)) throw new Error('The notebook contains an invalid section group.');
        addIdentifier(group.id, 'section group');
        groupIds.add(group.id);
        validateTitle(group.title, 'Section group title');
        validatePermissions(group.permissions, 'section group');
      }
      if (!Array.isArray(notebook.sections) || notebook.sections.length < 1 || notebook.sections.length > 500)
        throw new Error('A notebook must have a valid section collection.');

      for (const section of notebook.sections) {
        if (!section || typeof section !== 'object' || Array.isArray(section)) throw new Error('The notebook contains an invalid section.');
        addIdentifier(section.id, 'section');
        validateTitle(section.title, 'Section title');
        if (section.protection !== undefined) validateProtection(section.protection);
        if (section.templateId !== undefined && (typeof section.templateId !== 'string' || section.templateId.length > 80))
          throw new Error('The section has an invalid page template.');
        validatePermissions(section.permissions, 'section');
        if (section.color !== undefined && section.color !== null && !SECTION_COLOURS.includes(String(section.color).toLowerCase()))
          throw new Error('The section contains an unsupported colour.');
        if (section.groupId !== undefined && section.groupId !== null && !groupIds.has(section.groupId))
          throw new Error('A section references a missing section group.');
        if (!Array.isArray(section.pages) || section.pages.length < 1) throw new Error('Each section must contain at least one page.');
        totalPages += section.pages.length;
        if (totalPages > 20000) throw new Error('The notebook collection exceeds the 20,000-page limit.');

        const pagesById = new Map();
        for (const page of section.pages) {
          if (!page || typeof page !== 'object' || Array.isArray(page)) throw new Error('The section contains an invalid page.');
          addIdentifier(page.id, 'page');
          pagesById.set(page.id, page);
          validateTitle(page.title, 'Page title');
          if (typeof page.content !== 'string' || page.content.length > 10 * 1024 * 1024)
            throw new Error('The page content is invalid or exceeds the 10 MB limit.');
          if (!['text', 'html'].includes(page.format)) throw new Error('The page has an unsupported content format.');
          if (page.backgroundColor !== undefined && page.backgroundColor !== null && !PAGE_BACKGROUNDS.includes(String(page.backgroundColor).toLowerCase())) {
            throw new Error('The page contains an unsupported page background colour.');
          }
          if (page.backgroundPattern !== undefined && !PAGE_BACKGROUND_PATTERNS.includes(String(page.backgroundPattern))) {
            throw new Error('The page contains an unsupported page background pattern.');
          }
          if (page.locked !== undefined && typeof page.locked !== 'boolean') throw new Error('The page lock is invalid.');
          if (page.direction !== undefined && !['ltr', 'rtl'].includes(page.direction)) throw new Error('The page has an unsupported text direction.');
          if (page.columns !== undefined && ![2, 3].includes(page.columns)) throw new Error('The page has an unsupported number of columns.');
          if (page.pinnedAt !== undefined && page.pinnedAt !== null && !isIsoTimestamp(page.pinnedAt)) {
            throw new Error('The page pinned date and time are invalid.');
          }
          if (page.reminderAt !== undefined && page.reminderAt !== null) {
            if (
              typeof page.reminderAt !== 'string' ||
              !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(page.reminderAt) ||
              !Number.isFinite(Date.parse(page.reminderAt)) ||
              new Date(page.reminderAt).toISOString() !== page.reminderAt
            ) {
              throw new Error('The page reminder date and time are invalid.');
            }
          }
          if (page.parentPageId !== null && page.parentPageId !== undefined && (typeof page.parentPageId !== 'string' || !page.parentPageId.trim())) {
            throw new Error('The page has an invalid parent page reference.');
          }
          if (page.tags !== undefined) {
            if (!Array.isArray(page.tags) || page.tags.length > 20 || page.tags.some(tag => typeof tag !== 'string' || !tag.trim() || tag.length > 32)) {
              throw new Error('The page tags are invalid.');
            }
          }
          validatePermissions(page.permissions, 'page');
          if (page.versions !== undefined) {
            if (!Array.isArray(page.versions) || page.versions.length > 10) throw new Error('The page version history exceeds the 10-revision limit.');
            for (const version of page.versions) {
              if (
                !version ||
                typeof version !== 'object' ||
                Array.isArray(version) ||
                typeof version.id !== 'string' ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(version.id) ||
                identifiers.has(version.id) ||
                typeof version.title !== 'string' ||
                version.title.length > MAX_TITLE_LENGTH ||
                typeof version.content !== 'string' ||
                utf8ByteLength(version.content, 'utf8') > 1024 * 1024 ||
                !['text', 'html'].includes(version.format) ||
                !Array.isArray(version.tags) ||
                version.tags.length > 20 ||
                version.tags.some(tag => typeof tag !== 'string' || !tag.trim() || tag.length > 32)
              ) {
                throw new Error('The page contains invalid revision metadata or exceeds the 1 MB revision content limit.');
              }
              identifiers.add(version.id);
            }
          }
          if (page.attachments !== undefined) {
            if (!Array.isArray(page.attachments) || page.attachments.length > 20)
              throw new Error('The page attachment collection is invalid or exceeds 20 files.');
            for (const attachment of page.attachments) {
              if (
                !attachment ||
                typeof attachment !== 'object' ||
                Array.isArray(attachment) ||
                typeof attachment.id !== 'string' ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attachment.id) ||
                typeof attachment.fileName !== 'string' ||
                !attachment.fileName.trim() ||
                attachment.fileName.length > 255 ||
                /[\/\x00-\x1f\x7f]/.test(attachment.fileName) ||
                attachment.fileName === '.' ||
                attachment.fileName === '..' ||
                typeof attachment.mimeType !== 'string' ||
                !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(attachment.mimeType) ||
                attachment.mimeType.length > 127 ||
                !Number.isSafeInteger(attachment.sizeBytes) ||
                attachment.sizeBytes < 0 ||
                attachment.sizeBytes > MAX_ATTACHMENT_BYTES ||
                typeof attachment.sha256 !== 'string' ||
                !/^[a-f0-9]{64}$/i.test(attachment.sha256)
              ) {
                throw new Error('The page contains invalid attachment metadata.');
              }
              if (attachmentIds.has(attachment.id)) throw new Error('The notebook contains a duplicate attachment ID.');
              attachmentIds.add(attachment.id);
              if (attachment.dataBase64 !== undefined) {
                const data = attachment.dataBase64;
                if (typeof data !== 'string' || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) {
                  throw new Error('The attachment backup data is invalid.');
                }
                const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
                const decodedSize = Math.max(0, (data.length / 4) * 3 - padding);
                if (decodedSize !== attachment.sizeBytes) throw new Error('The attachment backup size does not match its metadata.');
              }
            }
          }
          if (page.inkStrokes !== undefined) {
            if (!Array.isArray(page.inkStrokes) || page.inkStrokes.length > 500) throw new Error('The page contains too many ink strokes.');
            let pointCount = 0;
            for (const stroke of page.inkStrokes) {
              if (
                !stroke ||
                !/^#[0-9a-f]{6}$/i.test(stroke.color || '') ||
                !Number.isFinite(stroke.width) ||
                stroke.width < 1 ||
                stroke.width > 20 ||
                (stroke.tool !== undefined && !INK_TOOLS.includes(stroke.tool))
              ) {
                throw new Error('The page contains an invalid ink stroke.');
              }
              if (stroke.recognition !== undefined) {
                const recognition = stroke.recognition;
                if (
                  !recognition ||
                  typeof recognition !== 'object' ||
                  Array.isArray(recognition) ||
                  !['line', 'rectangle', 'ellipse', 'triangle'].includes(recognition.type) ||
                  stroke.tool === 'highlighter' ||
                  !Array.isArray(recognition.originalPoints) ||
                  recognition.originalPoints.length < 2 ||
                  recognition.originalPoints.length > 5000 ||
                  recognition.originalPoints.some(
                    point =>
                      !Array.isArray(point) ||
                      point.length !== 2 ||
                      !point.every(coordinate => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1)
                  )
                ) {
                  throw new Error('The page contains an invalid ink stroke.');
                }
                pointCount += recognition.originalPoints.length;
                if (pointCount > 100000) throw new Error('The page exceeds the 100,000 ink-point limit.');
              }
              if (!Array.isArray(stroke.points) || stroke.points.length < 2 || stroke.points.length > 5000) {
                throw new Error('An ink stroke must contain between 2 and 5,000 points.');
              }
              pointCount += stroke.points.length;
              if (pointCount > 100000) throw new Error('The page exceeds the 100,000 ink-point limit.');
              for (const point of stroke.points) {
                if (
                  !Array.isArray(point) ||
                  point.length !== 2 ||
                  !point.every(coordinate => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1)
                ) {
                  throw new Error('The page contains invalid ink coordinates.');
                }
              }
            }
          }
        }
        let rootCount = 0;
        for (const page of section.pages) {
          if (!page.parentPageId) {
            rootCount++;
            continue;
          }
          if (!pagesById.has(page.parentPageId)) throw new Error('A page references a missing parent page.');
          let current = page,
            depth = 0;
          const ancestors = new Set();
          while (current?.parentPageId) {
            if (ancestors.has(current.id)) throw new Error('The page hierarchy contains a cycle.');
            ancestors.add(current.id);
            current = pagesById.get(current.parentPageId);
            if (!current) throw new Error('A page references a missing parent page.');
            depth++;
            if (depth > 32) throw new Error('The page hierarchy exceeds the 32-level nesting limit.');
          }
        }
        if (!rootCount) throw new Error('Each section must contain a top-level page.');
      }

      const recycleBin = notebook.recycleBin === undefined ? [] : notebook.recycleBin;
      if (!Array.isArray(recycleBin) || recycleBin.length > MAX_RECYCLE_BIN_ITEMS)
        throw new Error('The notebook recycle bin is invalid or exceeds the 500-item limit.');
      for (const entry of recycleBin) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry) || entry.kind !== 'page') throw new Error('The recycle bin contains an invalid item.');
        addIdentifier(entry.id, 'recycle-bin item');
        validateTitle(entry.title, 'Recycled page title');
        if (
          typeof entry.originalSectionId !== 'string' ||
          !entry.originalSectionId.trim() ||
          entry.originalSectionId.length > 128 ||
          typeof entry.originalSectionTitle !== 'string' ||
          !entry.originalSectionTitle.trim() ||
          entry.originalSectionTitle.length > MAX_TITLE_LENGTH ||
          !Number.isSafeInteger(entry.originalOrder) ||
          entry.originalOrder < 0 ||
          (entry.originalParentPageId !== null &&
            entry.originalParentPageId !== undefined &&
            (typeof entry.originalParentPageId !== 'string' || !entry.originalParentPageId.trim() || entry.originalParentPageId.length > 128)) ||
          typeof entry.deletedAt !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(entry.deletedAt) ||
          !Number.isFinite(Date.parse(entry.deletedAt)) ||
          new Date(entry.deletedAt).toISOString() !== entry.deletedAt
        ) {
          throw new Error('A recycle-bin item contains invalid deletion details.');
        }
        if (!Array.isArray(entry.pages) || entry.pages.length < 1 || entry.pages.length > 20000)
          throw new Error('A recycled page tree is invalid or too large.');
        totalPages += entry.pages.length;
        if (totalPages > 20000) throw new Error('The notebook collection exceeds the 20,000-page limit.');
        const recycledIds = new Set();
        for (const recycledPage of entry.pages) {
          if (!recycledPage || typeof recycledPage !== 'object' || Array.isArray(recycledPage)) throw new Error('The recycle bin contains an invalid page.');
          addIdentifier(recycledPage.id, 'recycled page');
          recycledIds.add(recycledPage.id);
          validateTitle(recycledPage.title, 'Recycled page title');
          if (typeof recycledPage.content !== 'string' || recycledPage.content.length > 10 * 1024 * 1024 || !['text', 'html'].includes(recycledPage.format)) {
            throw new Error('A recycled page has invalid content or format.');
          }
          if (
            recycledPage.parentPageId !== null &&
            recycledPage.parentPageId !== undefined &&
            (typeof recycledPage.parentPageId !== 'string' || !recycledPage.parentPageId.trim() || recycledPage.parentPageId.length > 128)
          ) {
            throw new Error('A recycled page has an invalid parent reference.');
          }
          if (
            recycledPage.tags !== undefined &&
            (!Array.isArray(recycledPage.tags) ||
              recycledPage.tags.length > 20 ||
              recycledPage.tags.some(tag => typeof tag !== 'string' || !tag.trim() || tag.length > 32))
          )
            throw new Error('A recycled page contains invalid tags.');
          validatePermissions(recycledPage.permissions, 'recycled page');
          if (recycledPage.attachments !== undefined) {
            if (!Array.isArray(recycledPage.attachments) || recycledPage.attachments.length > 20)
              throw new Error('A recycled page attachment collection is invalid.');
            for (const attachment of recycledPage.attachments) {
              if (
                !attachment ||
                typeof attachment !== 'object' ||
                Array.isArray(attachment) ||
                typeof attachment.id !== 'string' ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attachment.id) ||
                typeof attachment.fileName !== 'string' ||
                !attachment.fileName.trim() ||
                attachment.fileName.length > 255 ||
                /[\/\x00-\x1f\x7f]/.test(attachment.fileName) ||
                attachment.fileName === '.' ||
                attachment.fileName === '..' ||
                typeof attachment.mimeType !== 'string' ||
                !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(attachment.mimeType) ||
                !Number.isSafeInteger(attachment.sizeBytes) ||
                attachment.sizeBytes < 0 ||
                attachment.sizeBytes > MAX_ATTACHMENT_BYTES ||
                typeof attachment.sha256 !== 'string' ||
                !/^[a-f0-9]{64}$/i.test(attachment.sha256)
              )
                throw new Error('A recycled page contains invalid attachment metadata.');
              if (attachmentIds.has(attachment.id)) throw new Error('The notebook contains a duplicate attachment ID.');
              attachmentIds.add(attachment.id);
            }
          }
          if (recycledPage.versions !== undefined) {
            if (!Array.isArray(recycledPage.versions) || recycledPage.versions.length > 10)
              throw new Error('A recycled page version history exceeds the 10-revision limit.');
            for (const version of recycledPage.versions) {
              if (
                !version ||
                typeof version !== 'object' ||
                Array.isArray(version) ||
                typeof version.id !== 'string' ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(version.id)
              )
                throw new Error('A recycled page contains invalid version metadata.');
              addIdentifier(version.id, 'recycled page version');
            }
          }
          if (recycledPage.inkStrokes !== undefined && (!Array.isArray(recycledPage.inkStrokes) || recycledPage.inkStrokes.length > 500))
            throw new Error('A recycled page contains too many ink strokes.');
        }
        if (!recycledIds.has(entry.rootPageId)) throw new Error('A recycled page tree is missing its root page.');
        if (entry.pages.some(page => page.id !== entry.rootPageId && page.parentPageId && !recycledIds.has(page.parentPageId)))
          throw new Error('A recycled subpage refers to a page outside its recycled tree.');
        const root = entry.pages.find(page => page.id === entry.rootPageId);
        if ((root.parentPageId || null) !== (entry.originalParentPageId || null))
          throw new Error('The recycled page root has inconsistent original parent metadata.');
      }
    }
    return document;
  }

  function validatePageTemplates(templates) {
    if (templates === undefined) return;
    const sound =
      Array.isArray(templates) &&
      templates.length <= MAX_PAGE_TEMPLATES &&
      templates.every(
        template =>
          template &&
          typeof template === 'object' &&
          typeof template.id === 'string' &&
          /^own:[0-9a-zA-Z-]{1,60}$/.test(template.id) &&
          typeof template.name === 'string' &&
          template.name.trim() &&
          template.name.length <= MAX_TITLE_LENGTH &&
          typeof template.content === 'string' &&
          template.content.length <= 1024 * 1024 &&
          PAGE_BACKGROUNDS.includes(template.backgroundColor) &&
          PAGE_BACKGROUND_PATTERNS.includes(template.backgroundPattern)
      );
    if (!sound || new Set(templates.map(template => template.id)).size !== templates.length) throw new Error('The saved page templates are invalid.');
  }

  function editablePage(notebook, pageId, actorId) {
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) throw new Error('You do not have permission to change this page.');
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    return location;
  }

  function touch(location, notebook, options) {
    const timestamp = readOptions(options).now();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
  }

  function refuseLockedPage(notebook, pageId) {
    if (findPageLocation(notebook, pageId)?.page.locked) throw new Error(LOCKED_PAGE);
  }

  // A locked page can be read, moved and deleted, but its words and drawings stay as they are until it is unlocked.
  function setPageLocked(notebook, pageId, locked, actorId, options = {}) {
    const location = editablePage(notebook, pageId, actorId);
    if (locked === true) location.page.locked = true;
    else delete location.page.locked;
    touch(location, notebook, options);
    return location.page;
  }

  function setPageDirection(notebook, pageId, direction, actorId, options = {}) {
    if (!['ltr', 'rtl'].includes(direction)) throw new Error('Choose left to right or right to left.');
    const location = editablePage(notebook, pageId, actorId);
    location.page.direction = direction;
    touch(location, notebook, options);
    return location.page;
  }

  // One column is how every page is, so only two and three are kept.
  function setPageColumns(notebook, pageId, columns, actorId, options = {}) {
    if (![1, 2, 3].includes(columns)) throw new Error('Choose one, two or three columns.');
    const location = editablePage(notebook, pageId, actorId);
    if (columns === 1) delete location.page.columns;
    else location.page.columns = columns;
    touch(location, notebook, options);
    return location.page;
  }

  /* ---------- page templates of the person's own ---------- */
  function savePageTemplate(workspace, input, options = {}) {
    const templates = workspace.pageTemplates || [];
    const name = requiredText(input?.name, 'Template name');
    if (typeof input.content !== 'string' || input.content.length > 1024 * 1024) throw new Error('This page is too large for a template.');
    // The same name replaces the older template, and sections that use it go on using it.
    const older = templates.find(template => template.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (!older && templates.length >= MAX_PAGE_TEMPLATES) throw new Error('There is room for 100 templates. Remove one first.');
    const template = {
      id: older?.id || `own:${readOptions(options).createId()}`,
      name,
      content: input.content,
      backgroundColor: PAGE_BACKGROUNDS.includes(input.backgroundColor) ? input.backgroundColor : PAGE_BACKGROUNDS[0],
      backgroundPattern: normalisePageBackgroundPattern(input.backgroundPattern)
    };
    workspace.pageTemplates = older ? templates.map(item => (item === older ? template : item)) : [...templates, template];
    return template;
  }

  function removePageTemplate(workspace, templateId) {
    const left = (workspace.pageTemplates || []).filter(template => template.id !== templateId);
    const removed = left.length !== (workspace.pageTemplates || []).length;
    workspace.pageTemplates = left;
    return removed;
  }

  function setSectionTemplate(notebook, sectionId, templateId, actorId) {
    if (!can(notebook, actorId, 'edit', { type: 'section', id: sectionId })) throw new Error('You do not have permission to change this section.');
    const section = findSection(notebook, sectionId);
    if (!section) throw new Error('The section could not be found.');
    if (templateId) section.templateId = requiredText(templateId, 'Template', 80);
    else delete section.templateId;
    return section;
  }

  /* ---------- copies, and the place of a page in the list ---------- */
  // The files of the page were copied first. files says which new file stands for which old one.
  function copyOf(page, files, options) {
    const config = readOptions(options);
    let content = page.content;
    for (const [oldId, file] of files) content = content.replaceAll(oldId, file.id);
    const record = createPageRecord(
      {
        title: page.title,
        content,
        format: page.format,
        tags: [...(page.tags || [])],
        backgroundColor: page.backgroundColor,
        backgroundPattern: page.backgroundPattern,
        inkStrokes: structuredClone(page.inkStrokes || []),
        attachments: (page.attachments || []).filter(file => files.has(file.id)).map(file => files.get(file.id))
      },
      page.order,
      config
    );
    if (page.direction) record.direction = page.direction;
    if (page.columns) record.columns = page.columns;
    return record;
  }

  const inOrder = pages => [...pages].sort((one, two) => one.order - two.order);

  // Puts a page straight after another one in the list, and numbers the list again.
  function placeAfter(section, page, before) {
    const list = inOrder(section.pages.filter(item => item !== page));
    list.splice(list.indexOf(before) + 1, 0, page);
    list.forEach((item, index) => {
      item.order = index;
    });
    section.pages = list;
  }

  function duplicatePage(notebook, pageId, files, actorId, options = {}) {
    const location = editablePage(notebook, pageId, actorId);
    if (isLockedSection(location.section)) throw new Error(LOCKED_SECTION);
    const copy = copyOf(location.page, files, options);
    copy.parentPageId = location.page.parentPageId || null;
    placeAfter(location.section, copy, location.page);
    location.section.updatedAt = copy.updatedAt;
    notebook.updatedAt = copy.updatedAt;
    return copy;
  }

  function duplicateSection(notebook, sectionId, files, actorId, options = {}) {
    if (!can(notebook, actorId, 'edit', { type: 'notebook' })) throw new Error('You do not have permission to add sections.');
    const section = findSection(notebook, sectionId);
    if (!section) throw new Error('The section could not be found.');
    // A copy would hold the protected pages without their password.
    if (section.protection) throw new Error('A section with a password cannot be copied.');
    const copy = createSection(notebook, { title: section.title, groupId: section.groupId }, options);
    if (section.color) copy.color = section.color;
    if (section.templateId) copy.templateId = section.templateId;
    const made = new Map(inOrder(section.pages).map(page => [page.id, copyOf(page, files, options)]));
    for (const page of section.pages) made.get(page.id).parentPageId = page.parentPageId ? made.get(page.parentPageId).id : null;
    copy.pages = [...made.values()];
    copy.pages.forEach((page, index) => {
      page.order = index;
    });
    return copy;
  }

  // Puts a page under the page above it, or one level up again. Its own subpages go with it.
  function changePageLevel(notebook, pageId, deeper, actorId, options = {}) {
    const { page, section } = editablePage(notebook, pageId, actorId);
    const siblings = inOrder(section.pages).filter(item => (item.parentPageId || null) === (page.parentPageId || null));
    const parent = deeper ? siblings[siblings.indexOf(page) - 1] : section.pages.find(item => item.id === page.parentPageId);
    if (!parent) return false;
    movePage(notebook, pageId, section.id, deeper ? parent.id : parent.parentPageId || null, actorId, options);
    if (!deeper) placeAfter(section, page, parent);
    return true;
  }

  function migrateNotesDocument(document, options = {}) {
    if (!document || typeof document !== 'object' || Array.isArray(document)) {
      throw new Error('The existing Notes document is invalid.');
    }
    if (Array.isArray(document.notebooks)) return validateNotesDocument(document);
    const workspace = createNotesWorkspace({
      ownerId: options.ownerId || 'local-owner',
      notebookTitle: options.notebookTitle || 'My notebook',
      sectionTitle: 'General',
      pageTitle: typeof document.title === 'string' && document.title.trim() ? document.title : 'Quick note',
      initialContent: typeof document.text === 'string' ? document.text : '',
      now: options.now,
      createId: options.createId
    });
    return validateNotesDocument({ ...document, ...workspace, legacyTextMigrated: true });
  }

  const LOCKED_SECTION = 'This section is locked. Type its password first.';

  // A locked section holds one stand-in page in place of its real pages.
  function isLockedSection(section) {
    return Boolean(section?.protection) && section.pages?.[0]?.id === section.protection.pageId;
  }

  function validateProtection(protection) {
    const sound =
      protection &&
      typeof protection === 'object' &&
      protection.version === 1 &&
      /^[0-9a-f]{32}$/.test(protection.keyId || '') &&
      /^[0-9a-f-]{36}$/.test(typeof protection.pageId === 'string' ? protection.pageId : '') &&
      protection.secret &&
      typeof protection.secret === 'object' &&
      Array.isArray(protection.files) &&
      protection.files.length <= 400_000 &&
      protection.files.every(
        file =>
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(file?.id || '') && /^file(\.[a-z0-9]{1,10})?$/.test(file.fileName || '')
      );
    if (!sound) throw new Error('The password protection of a section is damaged.');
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

  function createSectionGroup(notebook, input = {}, options = {}) {
    if (!notebook || !Array.isArray(notebook.sections)) throw new Error('The target notebook is invalid.');
    if (!Array.isArray(notebook.sectionGroups)) notebook.sectionGroups = [];
    if (notebook.sectionGroups.length >= 500) throw new Error('A notebook can contain no more than 500 section groups.');
    const config = readOptions(options);
    const timestamp = config.now();
    const group = {
      id: config.createId(),
      title: requiredText(input.title, 'Section group title'),
      order: notebook.sectionGroups.length,
      createdAt: timestamp,
      updatedAt: timestamp,
      permissions: []
    };
    notebook.sectionGroups.push(group);
    notebook.updatedAt = timestamp;
    return group;
  }

  function renameSectionGroup(notebook, groupId, title, actorId, options = {}) {
    if (!can(notebook, actorId, 'edit', { type: 'notebook' })) throw new Error('You do not have permission to rename section groups in this notebook.');
    const group = (notebook.sectionGroups || []).find(item => item.id === groupId);
    if (!group) throw new Error('The target section group could not be found.');
    group.title = requiredText(title, 'Section group title');
    group.updatedAt = readOptions(options).now();
    notebook.updatedAt = group.updatedAt;
    return group;
  }

  function removeSectionGroup(notebook, groupId, actorId, options = {}) {
    if (!can(notebook, actorId, 'edit', { type: 'notebook' })) throw new Error('You do not have permission to remove section groups in this notebook.');
    if (!Array.isArray(notebook.sectionGroups)) throw new Error('The section group could not be found.');
    const groupIndex = notebook.sectionGroups.findIndex(item => item.id === groupId);
    if (groupIndex < 0) throw new Error('The target section group could not be found.');
    const [group] = notebook.sectionGroups.splice(groupIndex, 1);
    const timestamp = readOptions(options).now();
    const ungroupedSectionIds = [];
    for (const section of notebook.sections) {
      if (section.groupId === groupId) {
        section.groupId = null;
        section.updatedAt = timestamp;
        ungroupedSectionIds.push(section.id);
      }
    }
    notebook.sectionGroups.forEach((item, index) => {
      item.order = index;
    });
    notebook.updatedAt = timestamp;
    return { group, ungroupedSectionIds };
  }

  function createSection(notebook, input = {}, options = {}) {
    if (!notebook || !Array.isArray(notebook.sections)) throw new Error('The target notebook is invalid.');
    const groupId = input.groupId || null;
    if (groupId && !(notebook.sectionGroups || []).some(group => group.id === groupId)) throw new Error('The target section group could not be found.');
    const config = readOptions(options);
    const timestamp = config.now();
    const section = {
      id: config.createId(),
      title: requiredText(input.title, 'Section title'),
      groupId,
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

  function moveNotebook(workspace, notebookId, direction, actorId, options = {}) {
    if (!workspace || !Array.isArray(workspace.notebooks)) throw new Error('The Notes workspace is invalid.');
    const step = direction === 'up' || direction === -1 ? -1 : direction === 'down' || direction === 1 ? 1 : 0;
    if (!step) throw new Error('Choose Move up or Move down.');
    const notebooks = workspace.notebooks;
    const index = notebooks.findIndex(item => item.id === notebookId);
    if (index < 0) throw new Error('The notebook to reorder could not be found.');
    const selected = notebooks[index];
    if (!can(selected, actorId, 'edit', { type: 'notebook' })) {
      throw new Error('You do not have permission to reorder this notebook.');
    }
    const targetIndex = index + step;
    if (targetIndex < 0 || targetIndex >= notebooks.length) {
      return { moved: false, notebook: selected, index, targetIndex: index, notebookCount: notebooks.length };
    }
    const adjacent = notebooks[targetIndex];
    if (!can(adjacent, actorId, 'edit', { type: 'notebook' })) {
      throw new Error('You do not have permission to reorder this notebook beside the selected notebook.');
    }
    const timestamp = readOptions(options).now();
    notebooks[index] = adjacent;
    notebooks[targetIndex] = selected;
    selected.updatedAt = timestamp;
    adjacent.updatedAt = timestamp;
    return { moved: true, notebook: selected, adjacentNotebook: adjacent, index: targetIndex, previousIndex: index, notebookCount: notebooks.length };
  }
  function moveSectionSibling(notebook, sectionId, direction, actorId, options = {}) {
    if (!notebook || !Array.isArray(notebook.sections)) throw new Error('The target notebook is invalid.');
    const step = direction === 'up' || direction === -1 ? -1 : direction === 'down' || direction === 1 ? 1 : 0;
    if (!step) throw new Error('Choose Move up or Move down.');
    const sections = notebook.sections.slice().sort((left, right) => left.order - right.order);
    const index = sections.findIndex(item => item.id === sectionId);
    if (index < 0) throw new Error('The section to reorder could not be found.');
    if (!can(notebook, actorId, 'edit', { type: 'section', id: sectionId })) {
      throw new Error('You do not have permission to reorder this section.');
    }
    const targetIndex = index + step;
    if (targetIndex < 0 || targetIndex >= sections.length) {
      return { moved: false, section: sections[index], index, targetIndex: index, sectionCount: sections.length };
    }
    const adjacent = sections[targetIndex];
    if (!can(notebook, actorId, 'edit', { type: 'section', id: adjacent.id })) {
      throw new Error('You do not have permission to reorder this section beside the selected section.');
    }
    const timestamp = readOptions(options).now();
    [sections[index], sections[targetIndex]] = [sections[targetIndex], sections[index]];
    sections.forEach((section, order) => {
      section.order = order;
    });
    sections.forEach(section => {
      if (section.id === sectionId || section.id === adjacent.id) section.updatedAt = timestamp;
    });
    notebook.sections = sections;
    notebook.updatedAt = timestamp;
    return {
      moved: true,
      section: sections[targetIndex],
      adjacentSection: sections[index],
      index: targetIndex,
      previousIndex: index,
      sectionCount: sections.length
    };
  }

  function moveSectionToNotebook(workspace, sourceNotebookId, sectionId, targetNotebookId, actorId, options = {}) {
    if (!workspace || !Array.isArray(workspace.notebooks)) throw new Error('The Notes workspace is invalid.');
    if (sourceNotebookId === targetNotebookId) throw new Error('Choose a different destination notebook.');
    const sourceNotebook = workspace.notebooks.find(item => item.id === sourceNotebookId);
    const targetNotebook = workspace.notebooks.find(item => item.id === targetNotebookId);
    if (!sourceNotebook) throw new Error('The source notebook could not be found.');
    if (!targetNotebook) throw new Error('The destination notebook could not be found.');
    const sectionIndex = sourceNotebook.sections.findIndex(item => item.id === sectionId);
    if (sectionIndex < 0) throw new Error('The section to move could not be found.');
    if (sourceNotebook.sections.length <= 1) throw new Error('A notebook must keep at least one section. Add another section before moving this one.');
    if (targetNotebook.sections.length >= 500) throw new Error('The destination notebook already has the maximum of 500 sections.');
    if (!can(sourceNotebook, actorId, 'managePermissions', { type: 'notebook' }) || !can(targetNotebook, actorId, 'managePermissions', { type: 'notebook' })) {
      throw new Error('Only an owner of both notebooks can move a section between notebooks.');
    }
    const section = sourceNotebook.sections[sectionIndex];
    if (!can(sourceNotebook, actorId, 'edit', { type: 'section', id: sectionId })) {
      throw new Error('You do not have permission to move this section.');
    }
    const targetGroupId = options.targetGroupId || null;
    if (targetGroupId && !(targetNotebook.sectionGroups || []).some(group => group.id === targetGroupId)) {
      throw new Error('The destination section group could not be found.');
    }
    const principalsToPreserve = new Set((sourceNotebook.permissions || []).map(permission => permission.principalId));
    for (const permission of section.permissions || []) principalsToPreserve.add(permission.principalId);
    for (const page of section.pages || []) {
      for (const permission of page.permissions || []) principalsToPreserve.add(permission.principalId);
    }
    // Compare the effective roles before and after a hypothetical move. This prevents
    // source members from silently losing access or gaining a broader role.
    targetNotebook.sections.push(section);
    try {
      for (const principalId of principalsToPreserve) {
        const sourceSectionRole = getEffectiveRole(sourceNotebook, principalId, { type: 'section', id: section.id });
        const targetSectionRole = getEffectiveRole(targetNotebook, principalId, { type: 'section', id: section.id });
        if (sourceSectionRole !== targetSectionRole) {
          const targetRoleLabel = targetSectionRole || 'no access';
          if (!targetSectionRole) {
            throw new Error(`Grant matching notebook access to "${principalId}" in the destination to preserve this section's existing permissions.`);
          }
          throw new Error(`Moving this section would change "${principalId}" from ${sourceSectionRole || 'no access'} to ${targetRoleLabel} access.`);
        }
        for (const page of section.pages || []) {
          const sourcePageRole = getEffectiveRole(sourceNotebook, principalId, { type: 'page', id: page.id });
          const targetPageRole = getEffectiveRole(targetNotebook, principalId, { type: 'page', id: page.id });
          if (sourcePageRole !== targetPageRole) {
            const targetRoleLabel = targetPageRole || 'no access';
            if (!targetPageRole) {
              throw new Error(`Grant matching notebook access to "${principalId}" in the destination to preserve this page's existing permissions.`);
            }
            throw new Error(
              `Moving this section would change "${principalId}" from ${sourcePageRole || 'no access'} to ${targetRoleLabel} access on page "${page.title}".`
            );
          }
        }
      }
    } finally {
      targetNotebook.sections.pop();
    }

    const timestamp = readOptions(options).now();
    const [movedSection] = sourceNotebook.sections.splice(sectionIndex, 1);
    movedSection.groupId = targetGroupId;
    movedSection.order = targetNotebook.sections.length;
    movedSection.updatedAt = timestamp;
    sourceNotebook.sections.forEach((item, order) => {
      item.order = order;
    });
    targetNotebook.sections.push(movedSection);
    targetNotebook.sections.forEach((item, order) => {
      item.order = order;
    });
    sourceNotebook.updatedAt = timestamp;
    targetNotebook.updatedAt = timestamp;

    if (workspace.activeNotebookId === sourceNotebookId && workspace.activeSectionId === sectionId) {
      workspace.activeNotebookId = targetNotebookId;
    }
    return {
      section: movedSection,
      sourceNotebook,
      targetNotebook,
      sourceSectionCount: sourceNotebook.sections.length,
      targetSectionCount: targetNotebook.sections.length
    };
  }

  // Puts every page of one section at the end of another one and removes the empty section.
  function mergeSections(workspace, from, to, actorId, options = {}) {
    if (from.sectionId === to.sectionId) throw new Error('Choose a different section.');
    const [sourceNotebook, targetNotebook] = [from, to].map(place => workspace.notebooks.find(item => item.id === place.notebookId));
    const source = sourceNotebook && findSection(sourceNotebook, from.sectionId);
    const target = targetNotebook && findSection(targetNotebook, to.sectionId);
    if (!source || !target) throw new Error('The section could not be found.');
    if (source.protection || target.protection) throw new Error('A section with a password cannot be merged. Remove its password first.');
    if (sourceNotebook.sections.length < 2) throw new Error('A notebook needs at least one section.');
    const may = (notebook, section) => can(notebook, actorId, 'edit', { type: 'section', id: section.id });
    if (!may(sourceNotebook, source) || !may(targetNotebook, target)) throw new Error('You do not have permission to merge these sections.');
    const total = targetNotebook.sections.reduce((sum, section) => sum + section.pages.length, 0);
    if (sourceNotebook !== targetNotebook && total + source.pages.length > 20000) throw new Error('The other notebook does not have room for these pages.');

    // Nobody may see more or less after the merge than before it.
    const everyone = new Set(
      [sourceNotebook, targetNotebook, source, target, ...source.pages].flatMap(item => (item.permissions || []).map(permission => permission.principalId))
    );
    const pages = source.pages.slice().sort((one, two) => one.order - two.order);
    const roles = notebook =>
      JSON.stringify(pages.flatMap(page => [...everyone].map(person => getEffectiveRole(notebook, person, { type: 'page', id: page.id }) || null)));
    const before = roles(sourceNotebook);
    const kept = { source: source.pages, target: target.pages };
    target.pages = [...target.pages.slice().sort((one, two) => one.order - two.order), ...pages];
    source.pages = [];
    if (roles(targetNotebook) !== before) {
      source.pages = kept.source;
      target.pages = kept.target;
      throw new Error('These sections have different access settings. Give both the same access first.');
    }

    const timestamp = readOptions(options).now();
    target.pages.forEach((page, order) => {
      page.order = order;
    });
    sourceNotebook.sections = sourceNotebook.sections.filter(section => section !== source);
    sourceNotebook.sections.forEach((section, order) => {
      section.order = order;
    });
    if (sourceNotebook === targetNotebook) {
      for (const entry of sourceNotebook.recycleBin || []) {
        if (entry.originalSectionId !== source.id) continue;
        entry.originalSectionId = target.id;
        entry.originalSectionTitle = target.title;
      }
    }
    for (const item of [target, sourceNotebook, targetNotebook]) item.updatedAt = timestamp;
    if (workspace.activeSectionId === source.id) {
      workspace.activeNotebookId = targetNotebook.id;
      workspace.activeSectionId = target.id;
      workspace.activePageId = pages[0]?.id ?? target.pages[0]?.id ?? null;
    }
    return { section: target, notebook: targetNotebook, pageCount: pages.length };
  }

  function moveSectionToGroup(notebook, sectionId, groupId, actorId) {
    if (!can(notebook, actorId, 'edit', { type: 'section', id: sectionId })) {
      throw new Error('You do not have permission to organise this section.');
    }
    const section = findSection(notebook, sectionId);
    if (!section) throw new Error('The target section could not be found.');
    if (groupId !== null && groupId !== undefined && !(notebook.sectionGroups || []).some(group => group.id === groupId)) {
      throw new Error('The target section group could not be found.');
    }
    section.groupId = groupId || null;
    const timestamp = new Date().toISOString();
    section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return section;
  }

  function createPage(notebook, sectionId, input = {}, options = {}) {
    const section = findSection(notebook, sectionId);
    if (!section) throw new Error('The target section could not be found.');
    if (isLockedSection(section)) throw new Error(LOCKED_SECTION);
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

  function movePage(notebook, pageId, targetSectionId, targetParentPageId = null, actorId, options = {}) {
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The page to move could not be found.');
    const targetSection = findSection(notebook, targetSectionId);
    if (!targetSection) throw new Error('The destination section could not be found.');
    if (isLockedSection(targetSection) || isLockedSection(location.section)) throw new Error(LOCKED_SECTION);
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) throw new Error('You do not have permission to move this page.');
    if (!can(notebook, actorId, 'edit', { type: 'section', id: targetSectionId }))
      throw new Error('You do not have permission to move pages into this section.');

    const movedIds = new Set([pageId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const candidate of location.section.pages) {
        if (candidate.parentPageId && movedIds.has(candidate.parentPageId) && !movedIds.has(candidate.id)) {
          movedIds.add(candidate.id);
          changed = true;
        }
      }
    }
    const movedPages = location.section.pages.filter(candidate => movedIds.has(candidate.id));
    for (const movedPage of movedPages) {
      if (!can(notebook, actorId, 'edit', { type: 'page', id: movedPage.id })) {
        throw new Error('You do not have permission to move every page in this page tree.');
      }
    }

    let targetParent = null;
    if (targetParentPageId !== null && targetParentPageId !== undefined && targetParentPageId !== '') {
      const parentLocation = findPageLocation(notebook, targetParentPageId);
      if (!parentLocation || parentLocation.section.id !== targetSectionId) {
        throw new Error('The destination parent must belong to the destination section.');
      }
      if (movedIds.has(targetParentPageId)) {
        throw new Error('A page cannot be moved underneath itself or one of its subpages.');
      }
      if (!can(notebook, actorId, 'edit', { type: 'page', id: targetParentPageId })) {
        throw new Error('You do not have permission to place pages under the selected parent.');
      }
      targetParent = parentLocation.page;
    }

    if (location.section.pages.length === movedPages.length) {
      throw new Error('Each section must keep at least one page. Create another page before moving this page tree.');
    }

    let parentDepth = 0;
    const ancestorIds = new Set();
    let ancestor = targetParent;
    while (ancestor) {
      if (ancestorIds.has(ancestor.id)) throw new Error('The destination page hierarchy already contains a cycle.');
      ancestorIds.add(ancestor.id);
      parentDepth++;
      if (parentDepth > 32) throw new Error('The destination would exceed the 32-level page nesting limit.');
      ancestor = ancestor.parentPageId ? findPageLocation(notebook, ancestor.parentPageId)?.page || null : null;
    }

    const childrenByParent = new Map();
    for (const movedPage of movedPages) {
      if (!movedPage.parentPageId || !movedIds.has(movedPage.parentPageId)) continue;
      const siblings = childrenByParent.get(movedPage.parentPageId) || [];
      siblings.push(movedPage.id);
      childrenByParent.set(movedPage.parentPageId, siblings);
    }
    const measureDepth = (currentId, path = new Set()) => {
      if (path.has(currentId)) throw new Error('The page tree contains a cycle and cannot be moved.');
      const nextPath = new Set(path);
      nextPath.add(currentId);
      const children = childrenByParent.get(currentId) || [];
      return 1 + children.reduce((maximum, childId) => Math.max(maximum, measureDepth(childId, nextPath)), 0);
    };
    if (parentDepth + measureDepth(pageId) > 32) {
      throw new Error('The destination would exceed the 32-level page nesting limit.');
    }

    const sourceSection = location.section;
    const timestamp = readOptions(options).now();
    sourceSection.pages = sourceSection.pages.filter(candidate => !movedIds.has(candidate.id));
    targetSection.pages = targetSection === sourceSection ? sourceSection.pages.concat(movedPages) : targetSection.pages.concat(movedPages);
    location.page.parentPageId = targetParent ? targetParent.id : null;
    targetSection.pages.forEach((candidate, index) => {
      candidate.order = index;
    });
    sourceSection.pages.forEach((candidate, index) => {
      candidate.order = index;
    });
    for (const movedPage of movedPages) movedPage.updatedAt = timestamp;
    sourceSection.updatedAt = timestamp;
    targetSection.updatedAt = timestamp;
    notebook.updatedAt = timestamp;

    return {
      page: location.page,
      sourceSection,
      targetSection,
      movedPageIds: movedPages.map(candidate => candidate.id)
    };
  }

  function movePageSibling(notebook, pageId, direction, actorId, options = {}) {
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The page to reorder could not be found.');
    const step = direction === 'up' || direction === -1 ? -1 : direction === 'down' || direction === 1 ? 1 : 0;
    if (!step) throw new Error('Choose Move up or Move down.');
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId }) || !can(notebook, actorId, 'edit', { type: 'section', id: location.section.id })) {
      throw new Error('You do not have permission to reorder this page.');
    }
    const parentId = location.page.parentPageId || null;
    const siblings = location.section.pages.filter(page => (page.parentPageId || null) === parentId).sort((left, right) => left.order - right.order);
    const index = siblings.findIndex(page => page.id === pageId);
    const targetIndex = index + step;
    if (targetIndex < 0 || targetIndex >= siblings.length) {
      return { moved: false, page: location.page, index, targetIndex: index, siblingCount: siblings.length };
    }
    const adjacent = siblings[targetIndex];
    if (!can(notebook, actorId, 'edit', { type: 'page', id: adjacent.id })) {
      throw new Error('You do not have permission to reorder this page beside the selected page.');
    }
    const originalOrder = location.page.order;
    location.page.order = adjacent.order;
    adjacent.order = originalOrder;
    const timestamp = readOptions(options).now();
    location.page.updatedAt = timestamp;
    adjacent.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return { moved: true, page: location.page, adjacentPage: adjacent, index: targetIndex, targetIndex, siblingCount: siblings.length };
  }

  function createPageVersion(notebook, pageId, actorId, options = {}) {
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) {
      throw new Error('You do not have permission to save a version of this page.');
    }
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    const page = location.page;
    if (!Array.isArray(page.versions)) page.versions = [];
    const content = typeof page.content === 'string' ? page.content : '';
    if (utf8ByteLength(content, 'utf8') > 1024 * 1024) {
      throw new Error('Page version snapshots are limited to 1 MB of content.');
    }
    const latest = page.versions[page.versions.length - 1];
    if (
      latest &&
      latest.title === page.title &&
      latest.content === content &&
      latest.format === page.format &&
      JSON.stringify(latest.tags || []) === JSON.stringify(page.tags || [])
    ) {
      return null;
    }
    const config = readOptions(options);
    const version = {
      id: config.createId(),
      title: page.title,
      content,
      format: page.format || 'text',
      tags: Array.isArray(page.tags) ? [...page.tags] : [],
      createdAt: config.now()
    };
    page.versions.push(version);
    if (page.versions.length > 10) page.versions.splice(0, page.versions.length - 10);
    const timestamp = config.now();
    page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return version;
  }

  function restorePageVersion(notebook, pageId, versionId, actorId, options = {}) {
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) {
      throw new Error('You do not have permission to restore a version of this page.');
    }
    refuseLockedPage(notebook, pageId);
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    const target = (location.page.versions || []).find(version => version.id === versionId);
    if (!target) throw new Error('The selected page version could not be found.');
    const snapshot = { title: target.title, content: target.content, format: target.format, tags: [...(target.tags || [])] };
    createPageVersion(notebook, pageId, actorId, options);
    location.page.title = snapshot.title;
    location.page.content = snapshot.content;
    location.page.format = snapshot.format;
    location.page.tags = snapshot.tags;
    const timestamp = typeof options.now === 'function' ? options.now() : new Date().toISOString();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return true;
  }

  function addInkStroke(notebook, pageId, input = {}, actorId) {
    refuseLockedPage(notebook, pageId);
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) {
      throw new Error('You do not have permission to draw on this page.');
    }
    if (!input || !/^#[0-9a-f]{6}$/i.test(input.color || '')) throw new Error('Ink colour must be a six-digit HEX colour.');
    const tool = input.tool === undefined ? 'pen' : input.tool;
    if (!INK_TOOLS.includes(tool)) throw new Error('Choose a supported drawing tool.');
    if (!Number.isFinite(input.width) || input.width < 1 || input.width > 20) throw new Error('Ink width must be between 1 and 20.');
    if (!Array.isArray(input.points) || input.points.length < 2) throw new Error('An ink stroke must contain at least two points.');
    if (input.points.length > 5000) throw new Error('An ink stroke can contain no more than 5,000 points.');
    const points = input.points.map(point => {
      if (!Array.isArray(point) || point.length !== 2 || !point.every(coordinate => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1)) {
        throw new Error('Ink coordinates must be between 0 and 1.');
      }
      return [point[0], point[1]];
    });
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    if (!Array.isArray(location.page.inkStrokes)) location.page.inkStrokes = [];
    if (location.page.inkStrokes.length >= 500) throw new Error('A page can contain no more than 500 ink strokes.');
    let recognition;
    if (input.recognition !== undefined) {
      const candidate = input.recognition;
      if (
        !candidate ||
        typeof candidate !== 'object' ||
        Array.isArray(candidate) ||
        !['line', 'rectangle', 'ellipse', 'triangle'].includes(candidate.type) ||
        !Array.isArray(candidate.originalPoints) ||
        candidate.originalPoints.length < 2 ||
        candidate.originalPoints.length > 5000 ||
        candidate.originalPoints.some(
          point => !Array.isArray(point) || point.length !== 2 || !point.every(coordinate => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1)
        ) ||
        tool !== 'pen'
      ) {
        throw new Error('Ink recognition undo data is invalid.');
      }
      recognition = { type: candidate.type, originalPoints: candidate.originalPoints.map(point => [...point]) };
    }
    const existingPointCount = location.page.inkStrokes.reduce(
      (total, existing) => total + (existing.points?.length || 0) + (existing.recognition?.originalPoints?.length || 0),
      0
    );
    const newPointCount = points.length + (recognition?.originalPoints.length || 0);
    if (existingPointCount + newPointCount > 100000) {
      throw new Error('The page exceeds the 100,000 ink-point limit.');
    }
    const stroke = {
      color: input.color.toLowerCase(),
      width: input.width,
      tool,
      points,
      ...(recognition ? { recognition } : {}),
      createdAt: new Date().toISOString()
    };
    location.page.inkStrokes.push(stroke);
    const timestamp = new Date().toISOString();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return stroke;
  }

  function updateInkStrokePoints(notebook, pageId, updates, actorId) {
    refuseLockedPage(notebook, pageId);
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) {
      throw new Error('You do not have permission to move ink on this page.');
    }
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    if (!Array.isArray(updates) || !updates.length || updates.length > 500) {
      throw new Error('Ink updates must contain between 1 and 500 stroke changes.');
    }
    const strokes = Array.isArray(location.page.inkStrokes) ? location.page.inkStrokes : [];
    const seen = new Set();
    const prepared = updates.map(update => {
      if (
        !update ||
        typeof update !== 'object' ||
        Array.isArray(update) ||
        !Number.isInteger(update.index) ||
        update.index < 0 ||
        update.index >= strokes.length ||
        seen.has(update.index)
      ) {
        throw new Error('Ink updates contain an invalid stroke index.');
      }
      seen.add(update.index);
      const original = strokes[update.index];
      if (!Array.isArray(update.points) || update.points.length !== original.points.length || update.points.length < 2 || update.points.length > 5000) {
        throw new Error('Moved ink must preserve the stroke point count.');
      }
      const points = update.points.map(point => {
        if (!Array.isArray(point) || point.length !== 2 || !point.every(coordinate => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1)) {
          throw new Error('Moved ink coordinates must be between 0 and 1.');
        }
        return [point[0], point[1]];
      });
      return { index: update.index, points };
    });

    prepared.forEach(update => {
      strokes[update.index].points = update.points;
      // Once recognised ink is moved, its pre-recognition snapshot no longer describes it.
      delete strokes[update.index].recognition;
    });
    location.page.inkStrokes = strokes;
    const timestamp = new Date().toISOString();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return prepared.length;
  }

  function removeLastInkStroke(notebook, pageId, actorId) {
    refuseLockedPage(notebook, pageId);
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) {
      throw new Error('You do not have permission to erase ink on this page.');
    }
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    if (!Array.isArray(location.page.inkStrokes) || !location.page.inkStrokes.length) return false;
    const latest = location.page.inkStrokes[location.page.inkStrokes.length - 1];
    if (latest.recognition?.originalPoints) {
      // First Undo reverses shape recognition. A second Undo removes the original stroke.
      latest.points = latest.recognition.originalPoints.map(point => [...point]);
      delete latest.recognition;
    } else {
      location.page.inkStrokes.pop();
    }
    const timestamp = new Date().toISOString();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return true;
  }

  function removeInkStrokeAt(notebook, pageId, index, actorId) {
    refuseLockedPage(notebook, pageId);
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) {
      throw new Error('You do not have permission to erase ink on this page.');
    }
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    if (!Number.isInteger(index) || index < 0 || !Array.isArray(location.page.inkStrokes) || index >= location.page.inkStrokes.length) return false;
    location.page.inkStrokes.splice(index, 1);
    const timestamp = new Date().toISOString();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return true;
  }

  function clearInkStrokes(notebook, pageId, actorId) {
    refuseLockedPage(notebook, pageId);
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) {
      throw new Error('You do not have permission to erase ink on this page.');
    }
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    const removed = Array.isArray(location.page.inkStrokes) ? location.page.inkStrokes.length : 0;
    location.page.inkStrokes = [];
    const timestamp = new Date().toISOString();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return removed;
  }

  function setPageBackground(notebook, pageId, color, actorId, options = {}) {
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) throw new Error('You do not have permission to change this page background.');
    const selected = String(color || '').toLowerCase();
    if (!PAGE_BACKGROUNDS.includes(selected)) throw new Error('Choose a supported page background colour.');
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    location.page.backgroundColor = selected;
    const timestamp = readOptions(options).now();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return selected;
  }

  function setPageBackgroundPattern(notebook, pageId, pattern, actorId, options = {}) {
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) throw new Error('You do not have permission to change this page background pattern.');
    const selected = normalisePageBackgroundPattern(pattern);
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    location.page.backgroundPattern = selected;
    const timestamp = readOptions(options).now();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return selected;
  }

  function setPageReminder(notebook, pageId, reminderAt, actorId, options = {}) {
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) throw new Error('You do not have permission to change this page reminder.');
    if (
      reminderAt !== null &&
      (typeof reminderAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(reminderAt) ||
        !Number.isFinite(Date.parse(reminderAt)) ||
        new Date(reminderAt).toISOString() !== reminderAt)
    )
      throw new Error('The page reminder date and time are invalid.');
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    location.page.reminderAt = reminderAt;
    const timestamp = readOptions(options).now();
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return reminderAt;
  }

  // Pins a page so it is listed under Pinned pages, newest pin first. Returns the pin time, or null when unpinned.
  function setPagePinned(notebook, pageId, pinned, actorId, options = {}) {
    if (typeof pinned !== 'boolean') throw new Error('Page pin state must be true or false.');
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    if (!can(notebook, actorId, 'edit', { type: 'page', id: pageId })) throw new Error('You do not have permission to pin this page.');
    const timestamp = readOptions(options).now();
    if (!isIsoTimestamp(timestamp)) throw new Error('The page pinned date and time are invalid.');
    location.page.pinnedAt = pinned ? timestamp : null;
    location.page.updatedAt = timestamp;
    location.section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return location.page.pinnedAt;
  }

  function isIsoTimestamp(value) {
    return (
      typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString() === value
    );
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

  const SECTION_COLOURS = Object.freeze(['#287fa5', '#5d6fcf', '#3c9474', '#b47a35', '#a45e8c', '#667085']);

  function setNotebookColor(notebook, color, actorId) {
    if (!can(notebook, actorId, 'edit', { type: 'notebook' })) {
      throw new Error('You do not have permission to change this notebook colour.');
    }
    if (!SECTION_COLOURS.includes(String(color || '').toLowerCase())) {
      throw new Error('Choose a supported notebook colour.');
    }
    notebook.color = String(color).toLowerCase();
    notebook.updatedAt = new Date().toISOString();
    return notebook.color;
  }

  function setSectionColor(notebook, sectionId, color, actorId) {
    if (!can(notebook, actorId, 'edit', { type: 'section', id: sectionId })) {
      throw new Error('You do not have permission to change this section colour.');
    }
    if (!SECTION_COLOURS.includes(String(color || '').toLowerCase())) {
      throw new Error('Choose a supported section colour.');
    }
    const section = findSection(notebook, sectionId);
    if (!section) throw new Error('The target section could not be found.');
    section.color = String(color).toLowerCase();
    const timestamp = new Date().toISOString();
    section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return section.color;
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

  function recyclePage(notebook, pageId, actorId, options = {}) {
    const location = findPageLocation(notebook, pageId);
    if (!location) throw new Error('The target page could not be found.');
    if (isLockedSection(location.section)) throw new Error(LOCKED_SECTION);
    // The recycle bin has no password, so a page from a protected section never goes there.
    if (location.section.protection && options.forGood !== true) throw new Error('Pages in a section with a password can only be deleted for good.');
    const pageIds = new Set([pageId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const candidate of location.section.pages) {
        if (candidate.parentPageId && pageIds.has(candidate.parentPageId) && !pageIds.has(candidate.id)) {
          pageIds.add(candidate.id);
          changed = true;
        }
      }
    }
    const pagesToRecycle = location.section.pages.filter(page => pageIds.has(page.id));
    for (const page of pagesToRecycle) {
      if (!can(notebook, actorId, 'edit', { type: 'page', id: page.id }))
        throw new Error('You do not have permission to move every page in this page tree to the recycle bin.');
    }
    if (!Array.isArray(notebook.recycleBin)) notebook.recycleBin = [];
    if (notebook.recycleBin.length >= MAX_RECYCLE_BIN_ITEMS)
      throw new Error('The recycle bin is full. Permanently delete an item before recycling another page.');
    const config = readOptions(options);
    const root = location.page;
    const entry = {
      id: config.createId(),
      kind: 'page',
      rootPageId: root.id,
      title: root.title,
      originalSectionId: location.section.id,
      originalSectionTitle: location.section.title,
      originalParentPageId: root.parentPageId || null,
      originalOrder: Number.isSafeInteger(root.order) && root.order >= 0 ? root.order : 0,
      deletedAt: config.now(),
      pages: pagesToRecycle.map(page => JSON.parse(JSON.stringify(page)))
    };
    notebook.recycleBin.unshift(entry);
    location.section.pages = location.section.pages.filter(page => !pageIds.has(page.id));
    location.section.pages.forEach((page, index) => {
      page.order = index;
    });
    location.section.updatedAt = config.now();
    notebook.updatedAt = location.section.updatedAt;
    return {
      id: entry.id,
      title: entry.title,
      deletedAt: entry.deletedAt,
      originalSectionId: entry.originalSectionId,
      originalSectionTitle: entry.originalSectionTitle,
      pageCount: entry.pages.length
    };
  }

  // Pages that are picked together. A page under another picked page goes along with it, so only the upper one is named.
  function upperPages(notebook, pageIds) {
    const picked = new Set(pageIds);
    const hasPickedParent = page => {
      const seen = new Set();
      for (let above = page.parentPageId; above && !seen.has(above); above = getPage(notebook, above)?.parentPageId) {
        if (picked.has(above)) return true;
        seen.add(above);
      }
      return false;
    };
    return [...picked].filter(id => {
      const page = getPage(notebook, id);
      if (!page) throw new Error('The target page could not be found.');
      return !hasPickedParent(page);
    });
  }
  // Either every page follows or none does: the work is tried on a copy of the notebook first.
  function forEveryPage(notebook, pageIds, work) {
    const upper = upperPages(notebook, pageIds);
    const trial = JSON.parse(JSON.stringify(notebook));
    for (const id of upper) work(trial, id);
    return upper.map(id => work(notebook, id));
  }
  const movePages = (notebook, pageIds, sectionId, actorId, options = {}) =>
    forEveryPage(notebook, pageIds, (book, id) => movePage(book, id, sectionId, null, actorId, options));
  const recyclePages = (notebook, pageIds, actorId, options = {}) => forEveryPage(notebook, pageIds, (book, id) => recyclePage(book, id, actorId, options));

  // A section is deleted by sending its pages to the recycle bin, so every page can still be restored.
  function recycleSection(notebook, sectionId, actorId, options = {}) {
    const section = findSection(notebook, sectionId);
    if (!section) throw new Error('The target section could not be found.');
    if (isLockedSection(section)) throw new Error(LOCKED_SECTION);
    if (!can(notebook, actorId, 'edit', { type: 'section', id: sectionId })) throw new Error('You do not have permission to delete this section.');
    if (notebook.sections.length < 2) throw new Error('A notebook needs at least one section.');
    const roots = section.pages.filter(page => !page.parentPageId);
    if ((notebook.recycleBin || []).length + roots.length > MAX_RECYCLE_BIN_ITEMS) {
      throw new Error('The recycle bin does not have room for every page in this section. Permanently delete some items first.');
    }
    if (section.pages.some(page => !can(notebook, actorId, 'edit', { type: 'page', id: page.id }))) {
      throw new Error('You do not have permission to delete every page in this section.');
    }
    const pageCount = section.pages.length;
    for (const root of roots) recyclePage(notebook, root.id, actorId, options);
    notebook.sections = notebook.sections.filter(item => item.id !== sectionId);
    notebook.sections.forEach((item, index) => {
      item.order = index;
    });
    notebook.updatedAt = readOptions(options).now();
    return { id: sectionId, title: section.title, pageCount };
  }

  // Deletes pages of a protected section for good. The caller removes the attached files.
  function deleteForGood(notebook, actorId, recycle) {
    const before = new Set((notebook.recycleBin || []).map(entry => entry.id));
    recycle();
    return {
      attachments: notebook.recycleBin
        .filter(entry => !before.has(entry.id))
        .flatMap(entry => permanentlyDeleteRecycledPage(notebook, entry.id, actorId).attachments)
    };
  }

  function deleteProtectedPage(notebook, pageId, actorId) {
    return deleteForGood(notebook, actorId, () => recyclePage(notebook, pageId, actorId, { forGood: true }));
  }

  function deleteProtectedSection(notebook, sectionId, actorId) {
    return deleteForGood(notebook, actorId, () => recycleSection(notebook, sectionId, actorId, { forGood: true }));
  }

  function recycleNotebook(workspace, notebookId, actorId, options = {}) {
    const index = workspace.notebooks.findIndex(item => item.id === notebookId);
    if (index < 0) throw new Error('The target notebook could not be found.');
    assertOwner(workspace.notebooks[index], actorId);
    if (workspace.notebooks.length < 2) throw new Error('Notes needs at least one notebook.');
    const deleted = workspace.deletedNotebooks || [];
    if (deleted.length >= MAX_DELETED_NOTEBOOKS) throw new Error('Too many deleted notebooks are being kept. Permanently delete one first.');
    const [notebook] = workspace.notebooks.splice(index, 1);
    workspace.deletedNotebooks = [{ deletedAt: readOptions(options).now(), notebook }, ...deleted];
    return { id: notebook.id, title: notebook.title };
  }

  function listRecycledNotebooks(workspace) {
    return (workspace.deletedNotebooks || []).map(({ deletedAt, notebook }) => ({
      id: notebook.id,
      title: notebook.title,
      deletedAt,
      pageCount: notebook.sections.reduce((total, section) => total + section.pages.length, 0)
    }));
  }

  function takeRecycledNotebook(workspace, notebookId, actorId) {
    const index = (workspace.deletedNotebooks || []).findIndex(entry => entry.notebook.id === notebookId);
    if (index < 0) throw new Error('The deleted notebook could not be found.');
    assertOwner(workspace.deletedNotebooks[index].notebook, actorId);
    return workspace.deletedNotebooks.splice(index, 1)[0].notebook;
  }

  function restoreRecycledNotebook(workspace, notebookId, actorId) {
    if (workspace.notebooks.length >= 200) throw new Error('Notes already has 200 notebooks. Delete one before restoring another.');
    const notebook = takeRecycledNotebook(workspace, notebookId, actorId);
    workspace.notebooks.push(notebook);
    return notebook;
  }

  function permanentlyDeleteRecycledNotebook(workspace, notebookId, actorId) {
    const notebook = takeRecycledNotebook(workspace, notebookId, actorId);
    const pages = [...notebook.sections.flatMap(section => section.pages), ...(notebook.recycleBin || []).flatMap(entry => entry.pages)];
    return {
      id: notebook.id,
      title: notebook.title,
      pageCount: pages.length,
      attachments: [...pages.flatMap(page => page.attachments || []), ...notebook.sections.flatMap(section => section.protection?.files || [])]
    };
  }

  function listRecycledPages(notebook) {
    if (!notebook || (notebook.recycleBin !== undefined && !Array.isArray(notebook.recycleBin))) throw new Error('The notebook recycle bin is invalid.');
    return (notebook.recycleBin || [])
      .filter(item => item && item.kind === 'page' && Array.isArray(item.pages))
      .slice()
      .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
      .map(item => ({
        id: item.id,
        title: item.title,
        deletedAt: item.deletedAt,
        originalSectionId: item.originalSectionId,
        originalSectionTitle: item.originalSectionTitle,
        pageCount: item.pages.length
      }));
  }

  function restoreRecycledPage(notebook, recycledId, actorId, options = {}) {
    if (!can(notebook, actorId, 'edit', { type: 'notebook' })) throw new Error('You do not have permission to restore items from this notebook recycle bin.');
    const recycleBin = Array.isArray(notebook.recycleBin) ? notebook.recycleBin : [];
    const index = recycleBin.findIndex(item => item.id === recycledId && item.kind === 'page');
    if (index < 0) throw new Error('The recycled page could not be found.');
    const entry = recycleBin[index];
    let section = findSection(notebook, entry.originalSectionId);
    if (!section) {
      // The section was deleted too, so it comes back with its page. Nothing is added until the checks below would pass.
      if (notebook.sections.length >= 500) throw new Error('This notebook already has 500 sections. Delete one before restoring this page.');
      section = createSection(notebook, { title: entry.originalSectionTitle }, { ...options, createId: () => entry.originalSectionId });
    }
    if (!can(notebook, actorId, 'edit', { type: 'section', id: section.id }))
      throw new Error('You do not have permission to restore pages into the original section.');
    const liveIds = new Set(notebook.sections.flatMap(item => item.pages.map(page => page.id)));
    if (entry.pages.some(page => liveIds.has(page.id))) throw new Error('A page in this recycled tree already exists in the notebook.');
    if (notebook.sections.reduce((total, item) => total + item.pages.length, 0) + entry.pages.length > 20000)
      throw new Error('Restoring this page tree would exceed the 20,000-page notebook limit.');
    const pages = entry.pages.map(page => JSON.parse(JSON.stringify(page)));
    const root = pages.find(page => page.id === entry.rootPageId);
    if (!root) throw new Error('The recycled page tree has no root page.');
    if (root.parentPageId && !section.pages.some(page => page.id === root.parentPageId)) root.parentPageId = null;
    const siblings = section.pages.filter(page => (page.parentPageId || null) === (root.parentPageId || null));
    root.order = siblings.reduce((maximum, page) => Math.max(maximum, Number.isSafeInteger(page.order) ? page.order : -1), -1) + 1;
    section.pages.push(...pages);
    recycleBin.splice(index, 1);
    notebook.recycleBin = recycleBin;
    const timestamp = readOptions(options).now();
    section.updatedAt = timestamp;
    notebook.updatedAt = timestamp;
    return { pageId: root.id, sectionId: section.id, pageCount: pages.length };
  }

  function permanentlyDeleteRecycledPage(notebook, recycledId, actorId) {
    if (!can(notebook, actorId, 'edit', { type: 'notebook' })) throw new Error('You do not have permission to permanently delete recycle-bin items.');
    if (!Array.isArray(notebook.recycleBin)) notebook.recycleBin = [];
    const index = notebook.recycleBin.findIndex(item => item.id === recycledId && item.kind === 'page');
    if (index < 0) throw new Error('The recycled page could not be found.');
    const [entry] = notebook.recycleBin.splice(index, 1);
    notebook.updatedAt = new Date().toISOString();
    return { id: entry.id, title: entry.title, pageCount: entry.pages.length, attachments: entry.pages.flatMap(page => page.attachments || []) };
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
    location.section.pages.forEach((page, index) => {
      page.order = index;
    });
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
    return [notebook.permissions || [], location.section.permissions || [], ...ancestors.map(page => page.permissions || [])];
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
    LOCKED_PAGE,
    setPageLocked,
    setPageDirection,
    setPageColumns,
    savePageTemplate,
    removePageTemplate,
    setSectionTemplate,
    duplicatePage,
    duplicateSection,
    changePageLevel,
    deleteProtectedPage,
    deleteProtectedSection,
    isLockedSection,
    SCHEMA_VERSION,
    ROLE_ORDER,
    createNotesWorkspace,
    migrateNotesDocument,
    validateNotesDocument,
    createSectionGroup,
    renameSectionGroup,
    removeSectionGroup,
    createSection,
    moveNotebook,
    moveSectionSibling,
    moveSectionToNotebook,
    moveSectionToGroup,
    mergeSections,
    createPage,
    movePage,
    movePages,
    movePageSibling,
    createPageVersion,
    restorePageVersion,
    addInkStroke,
    updateInkStrokePoints,
    removeLastInkStroke,
    removeInkStrokeAt,
    clearInkStrokes,
    setPageTags,
    setPagePinned,
    setPageReminder,
    setPageBackground,
    setPageBackgroundPattern,
    PAGE_BACKGROUNDS,
    PAGE_BACKGROUND_PATTERNS,
    setNotebookColor,
    setSectionColor,
    renameSection,
    removePage,
    recyclePage,
    recyclePages,
    listRecycledPages,
    restoreRecycledPage,
    permanentlyDeleteRecycledPage,
    recycleSection,
    recycleNotebook,
    listRecycledNotebooks,
    restoreRecycledNotebook,
    permanentlyDeleteRecycledNotebook,
    getPage,
    getEffectiveRole,
    can,
    setPermission,
    removePermission
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NotesServiceApi;
  if (typeof window !== 'undefined') window.BrightdeskNotesService = NotesServiceApi;
})();
