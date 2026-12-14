'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const TagFilter = require('../src/notes-tag-filter');

test('collects trimmed page tags once while preserving first-seen spelling and order', () => {
  const pages = [
    { id: 'one', tags: ['  Research ', 'Planning', 'research', '', null] },
    { id: 'two', tags: ['Planning', 'Sources', ' sources '] },
    { id: 'three', tags: 'not-a-tag-list' },
    null
  ];

  assert.deepEqual(TagFilter.collectPageTags(pages), ['Research', 'Planning', 'Sources']);
});

test('an empty tag filter returns every valid page id', () => {
  const pages = [
    { id: 'root', tags: [] },
    { id: 'child', parentPageId: 'root', tags: ['Research'] },
    { id: 'other', tags: ['Planning'] }
  ];

  assert.deepEqual([...TagFilter.collectVisiblePageIds(pages, '')], ['root', 'child', 'other']);
});

test('a tag filter keeps matching pages and their ancestors but hides unrelated siblings', () => {
  const pages = [
    { id: 'root', title: 'Project', tags: [] },
    { id: 'child', title: 'Research notes', parentPageId: 'root', tags: [] },
    { id: 'match', title: 'Interview', parentPageId: 'child', tags: [' Research '] },
    { id: 'sibling', title: 'Budget', parentPageId: 'root', tags: ['Finance'] },
    { id: 'orphan', title: 'Loose reference', parentPageId: 'missing-parent', tags: ['research'] }
  ];

  assert.deepEqual([...TagFilter.collectVisiblePageIds(pages, 'RESEARCH')].sort(), ['child', 'match', 'orphan', 'root']);
});

test('page-tag filtering safely handles broken parent links and cycles', () => {
  const pages = [
    { id: 'cycle-a', parentPageId: 'cycle-b', tags: [] },
    { id: 'cycle-b', parentPageId: 'cycle-a', tags: ['Loop'] },
    { id: 'broken', parentPageId: 'unknown', tags: ['Loop'] },
    { title: 'Missing id', tags: ['Loop'] }
  ];

  assert.deepEqual([...TagFilter.collectVisiblePageIds(pages, 'Loop')], ['cycle-b', 'cycle-a', 'broken']);
});

test('a tag with no matching page returns an empty set without changing page records', () => {
  const pages = [{ id: 'one', tags: ['Research'] }];
  const before = JSON.stringify(pages);

  assert.equal(TagFilter.collectVisiblePageIds(pages, 'Finance').size, 0);
  assert.equal(JSON.stringify(pages), before);
});
