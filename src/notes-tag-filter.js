'use strict';

function collectPageTags(pages) {
  const tags = [];
  const seen = new Set();

  for (const page of Array.isArray(pages) ? pages : []) {
    for (const value of Array.isArray(page?.tags) ? page.tags : []) {
      if (typeof value !== 'string') continue;
      const tag = value.trim();
      if (!tag) continue;
      const key = tag.toLocaleLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      tags.push(tag);
    }
  }

  return tags;
}

function collectVisiblePageIds(pages, selectedTag) {
  const list = Array.isArray(pages) ? pages : [];
  const pagesById = new Map();

  for (const page of list) {
    if (typeof page?.id === 'string' && page.id.trim()) pagesById.set(page.id, page);
  }

  const query = typeof selectedTag === 'string' ? selectedTag.trim().toLocaleLowerCase() : '';
  if (!query) return new Set(pagesById.keys());

  const visible = new Set();
  for (const page of list) {
    const matches = (Array.isArray(page?.tags) ? page.tags : []).some(tag =>
      typeof tag === 'string' && tag.trim().toLocaleLowerCase() === query
    );
    if (!matches || typeof page?.id !== 'string' || !pagesById.has(page.id)) continue;

    let current = page;
    const visited = new Set();
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      visible.add(current.id);
      const parentId = typeof current.parentPageId === 'string' ? current.parentPageId : '';
      current = parentId ? pagesById.get(parentId) : null;
    }
  }

  return visible;
}

const api = Object.freeze({ collectPageTags, collectVisiblePageIds });
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskNotesTagFilter = api;
