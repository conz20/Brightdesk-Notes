'use strict';

const MAX_SEARCHABLE_ATTACHMENT_BYTES = 1024 * 1024;
const MAX_SEARCH_ATTACHMENT_CANDIDATES = 5000;
const SEARCHABLE_TEXT_ATTACHMENT = /\.(?:txt|md|csv|json)$/i;

function collectNotesSearchCandidates(workspace, needle, options = {}) {
  const query = typeof needle === 'string' ? needle.trim().toLocaleLowerCase() : '';
  if (!query) throw new Error('A non-empty Notes search term is required.');

  const configuredCandidates = Number.isSafeInteger(options.maxCandidates) && options.maxCandidates >= 0
    ? Math.min(options.maxCandidates, MAX_SEARCH_ATTACHMENT_CANDIDATES)
    : MAX_SEARCH_ATTACHMENT_CANDIDATES;
  const configuredFileBytes = Number.isSafeInteger(options.maxFileBytes) && options.maxFileBytes >= 0
    ? Math.min(options.maxFileBytes, MAX_SEARCHABLE_ATTACHMENT_BYTES)
    : MAX_SEARCHABLE_ATTACHMENT_BYTES;
  const pageMatches = [];
  const attachmentCandidates = [];
  let notSearchedAttachments = 0;
  const notebooks = Array.isArray(workspace?.notebooks) ? workspace.notebooks : [];

  notebooks.forEach(notebook => {
    (Array.isArray(notebook?.sections) ? notebook.sections : []).forEach(section => {
      (Array.isArray(section?.pages) ? section.pages : []).forEach(page => {
        const plainContent = String(page?.content || '').replace(/<[^>]*>/g, ' ');
        const haystack = [
          notebook?.title,
          section?.title,
          page?.title,
          ...(Array.isArray(page?.tags) ? page.tags : []),
          plainContent
        ].map(value => String(value || '')).join(' ').toLocaleLowerCase();

        if (haystack.includes(query)) {
          pageMatches.push({ notebook, section, page, plainContent });
        }

        (Array.isArray(page?.attachments) ? page.attachments : []).forEach(attachment => {
          if (!SEARCHABLE_TEXT_ATTACHMENT.test(String(attachment?.fileName || ''))) return;
          if (!Number.isSafeInteger(attachment.sizeBytes) || attachment.sizeBytes < 0 ||
              attachment.sizeBytes > configuredFileBytes) {
            notSearchedAttachments += 1;
            return;
          }
          if (attachmentCandidates.length >= configuredCandidates) {
            notSearchedAttachments += 1;
            return;
          }
          attachmentCandidates.push({ notebook, section, page, attachment });
        });
      });
    });
  });

  return { pageMatches, attachmentCandidates, notSearchedAttachments };
}

const api = Object.freeze({
  collectNotesSearchCandidates,
  MAX_SEARCHABLE_ATTACHMENT_BYTES,
  MAX_SEARCH_ATTACHMENT_CANDIDATES
});
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskNotesSearch = api;
