// What a password-protected section looks like in memory and in saved work. While a section is open its real pages
// are in memory. Everything that is saved or copied gets the locked form, with one empty page in their place.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskNotesProtection = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const LOCKED_TITLE = 'Protected section';

  // A locked section holds only its stand-in page.
  const isLocked = section => Boolean(section?.protection) && section.pages?.[0]?.id === section.protection.pageId;

  const standIn = protection => ({
    id: protection.pageId,
    title: LOCKED_TITLE,
    content: '',
    format: 'html',
    parentPageId: null,
    order: 0,
    tags: [],
    permissions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  });

  // Only the number and the kind of each file are kept in the open, never its name.
  const filesOf = pages =>
    pages.flatMap(page =>
      (page.attachments || []).map(({ id, fileName }) => ({
        id,
        fileName: `file${/\.[a-z0-9]{1,10}$/i.exec(fileName)?.[0].toLowerCase() || ''}`
      }))
    );

  const lockedForm = (section, protection) => ({
    ...section,
    protection,
    pages: [standIn(protection)]
  });

  // seal(protection, text) does the locking. A section that did not change keeps the locked form it already has.
  function createSealer(seal) {
    const known = new Map();

    function protectionFor(section) {
      if (isLocked(section)) return section.protection;
      const text = JSON.stringify(section.pages);
      const last = known.get(section.protection.keyId);
      if (last?.text === text && last.secret === section.protection.secret) return last.protection;
      const protection = {
        ...seal(section.protection, text),
        files: filesOf(section.pages)
      };
      known.set(section.protection.keyId, {
        text,
        secret: section.protection.secret,
        protection
      });
      return protection;
    }

    const sealNotebook = notebook => ({
      ...notebook,
      sections: notebook.sections.map(section => (section.protection ? lockedForm(section, protectionFor(section)) : section))
    });

    return Object.freeze({
      // The documents as they may be saved. Nothing is copied when there is no protected section.
      sealed(docs) {
        const notes = docs.notes;
        const notebooks = notes?.notebooks;
        if (!Array.isArray(notebooks) || !notebooks.some(notebook => notebook.sections.some(section => section.protection))) return docs;
        return {
          ...docs,
          notes: { ...notes, text: '', notebooks: notebooks.map(sealNotebook) }
        };
      },
      lock(section) {
        const protection = protectionFor(section);
        known.delete(protection.keyId);
        Object.assign(section, lockedForm(section, protection));
      },
      // The locked form of an open section, as it would be saved now.
      current: protectionFor,
      open(section, text) {
        const pages = JSON.parse(text);
        if (!Array.isArray(pages) || !pages.length) throw new Error('The protected section is damaged and could not be opened.');
        section.pages = pages;
        known.set(section.protection.keyId, { text, secret: section.protection.secret, protection: section.protection });
      },
      forget: () => known.clear()
    });
  }

  return Object.freeze({ LOCKED_TITLE, isLocked, filesOf, createSealer });
});
