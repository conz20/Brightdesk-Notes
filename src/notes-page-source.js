'use strict';

(function initialiseNotesPageSource(root) {
  const MAX_PAGE_SOURCE_CONTENT_CHARS = 100_000;

  function text(value) {
    return typeof value === 'string' ? value : '';
  }

  function count(value) {
    return Array.isArray(value) ? value.length : 0;
  }

  function createNotesPageSourceSnapshot({ notebook, section, page } = {}) {
    if (!page || typeof page !== 'object' || Array.isArray(page)) {
      throw new Error('A Notes page is required to inspect its source.');
    }

    const savedContent = text(page.content);
    const attachments = Array.isArray(page.attachments) ? page.attachments : [];
    const versions = Array.isArray(page.versions) ? page.versions : [];

    return {
      format: 'brightdesk-notes-page-source',
      version: 1,
      location: {
        notebookTitle: text(notebook?.title),
        sectionTitle: text(section?.title)
      },
      page: {
        id: text(page.id),
        title: text(page.title),
        contentFormat: text(page.format),
        parentPageId: text(page.parentPageId) || null,
        order: Number.isSafeInteger(page.order) ? page.order : null,
        createdAt: text(page.createdAt),
        updatedAt: text(page.updatedAt),
        tags: Array.isArray(page.tags) ? page.tags.filter(item => typeof item === 'string') : [],
        reminderAt: text(page.reminderAt) || null,
        backgroundColor: text(page.backgroundColor) || '#ffffff',
        backgroundPattern: text(page.backgroundPattern) || 'none'
      },
      accessRuleCounts: {
        notebook: count(notebook?.permissions),
        section: count(section?.permissions),
        page: count(page.permissions)
      },
      drawing: {
        strokeCount: count(page.inkStrokes)
      },
      attachments: attachments.map(attachment => ({
        id: text(attachment?.id),
        fileName: text(attachment?.fileName),
        mimeType: text(attachment?.mimeType),
        sizeBytes: Number.isSafeInteger(attachment?.sizeBytes) ? attachment.sizeBytes : null,
        sha256: text(attachment?.sha256)
      })),
      versions: {
        count: versions.length,
        entries: versions.map(version => ({
          id: text(version?.id),
          title: text(version?.title),
          createdAt: text(version?.createdAt),
          contentFormat: text(version?.format)
        }))
      },
      content: {
        characterCount: savedContent.length,
        truncated: savedContent.length > MAX_PAGE_SOURCE_CONTENT_CHARS,
        value: savedContent.slice(0, MAX_PAGE_SOURCE_CONTENT_CHARS)
      }
    };
  }

  function formatNotesPageSource(snapshot) {
    if (!snapshot || snapshot.format !== 'brightdesk-notes-page-source' || snapshot.version !== 1) {
      throw new Error('The Notes page source snapshot is invalid.');
    }
    return JSON.stringify(snapshot, null, 2);
  }

  const api = Object.freeze({
    MAX_PAGE_SOURCE_CONTENT_CHARS,
    createNotesPageSourceSnapshot,
    formatNotesPageSource
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesPageSource = api;
})(typeof window !== 'undefined' ? window : globalThis);
