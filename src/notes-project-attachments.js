'use strict';

function forEachProjectNoteAttachment(project, callback) {
  if (typeof callback !== 'function') throw new TypeError('An attachment callback is required.');
  const open = project?.docs?.notes?.notebooks || [];
  if (!Array.isArray(open)) throw new Error('The project Notes notebook collection is invalid.');
  // A deleted notebook can still be restored, so its files are still needed.
  const notebooks = [...open, ...(project?.docs?.notes?.deletedNotebooks || []).map(entry => entry?.notebook)];
  const seen = new Set();
  const visitPage = (page, notebook, location) => {
    if (!page || typeof page !== 'object' || Array.isArray(page)) {
      throw new Error('A Notes page is invalid while preparing project attachment data.');
    }
    for (const attachment of page.attachments || []) {
      if (!attachment || typeof attachment !== 'object' || Array.isArray(attachment) || typeof attachment.id !== 'string' || !attachment.id.trim()) {
        throw new Error('A Notes attachment has an invalid ID while preparing project attachment data.');
      }
      if (seen.has(attachment.id)) throw new Error('The project contains a duplicate Notes attachment ID.');
      seen.add(attachment.id);
      callback(attachment, page, notebook, location);
    }
  };
  for (const notebook of notebooks) {
    if (!notebook || typeof notebook !== 'object' || Array.isArray(notebook)) {
      throw new Error('A Notes notebook is invalid while preparing project attachment data.');
    }
    for (const section of notebook.sections || []) {
      for (const page of section.pages || []) visitPage(page, notebook, 'active');
    }
    for (const entry of notebook.recycleBin || []) {
      for (const page of entry.pages || []) visitPage(page, notebook, 'recycle-bin');
      for (const section of entry.sections || []) {
        for (const page of section.pages || []) visitPage(page, notebook, 'recycle-bin');
      }
      if (entry.section) {
        for (const page of entry.section.pages || []) visitPage(page, notebook, 'recycle-bin');
      }
    }
  }
}

// Files of protected sections travel in their locked form. callback(file, protection) sees each one once.
function forEachProtectedNoteFile(project, callback) {
  const notes = project?.docs?.notes;
  const notebooks = [...(notes?.notebooks || []), ...(notes?.deletedNotebooks || []).map(entry => entry?.notebook)];
  for (const notebook of notebooks) {
    for (const { protection } of notebook?.sections || []) (protection?.files || []).forEach(file => callback(file, protection));
  }
}

module.exports = { forEachProjectNoteAttachment, forEachProtectedNoteFile };
