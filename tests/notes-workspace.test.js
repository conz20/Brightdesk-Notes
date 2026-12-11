'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const notes = require('../src/notes-workspace');

test('migrates an existing quick note into a default notebook without losing its title or text', () => {
  const doc = notes.ensureDocument({ title: 'Meeting ideas', text: 'Discuss the launch\nBring the draft' });
  const page = notes.getCurrentPage(doc);
  assert.equal(doc.notebooks.length, 1);
  assert.equal(doc.notebooks[0].title, 'My Notebook');
  assert.equal(doc.notebooks[0].sections[0].title, 'General');
  assert.equal(page.title, 'Meeting ideas');
  assert.equal(page.content, 'Discuss the launch\nBring the draft');
  assert.equal(doc.text, page.content);
});

test('creates a notebook with a starter section and page', () => {
  const doc = notes.ensureDocument({ title: 'Quick Notes', text: '' });
  const notebook = notes.createNotebook(doc, 'Work');
  assert.equal(notebook.title, 'Work');
  assert.equal(notebook.sections.length, 1);
  assert.equal(notebook.sections[0].title, 'General');
  assert.equal(notes.getCurrentPage(doc).title, 'Quick Notes');
});

test('creates sections and template-based pages in the selected notebook', () => {
  const doc = notes.ensureDocument({});
  const section = notes.createSection(doc, 'Projects');
  const page = notes.createPage(doc, 'Release plan', { template: 'project' });
  assert.equal(section.title, 'Projects');
  assert.equal(page.content, '## Goal\n\n## Notes\n\n## Next steps\n');
  assert.equal(doc.activeSectionId, section.id);
  assert.equal(doc.activePageId, page.id);
});

test('supports deeply nested subpages without a fixed depth limit', () => {
  const doc = notes.ensureDocument({});
  let parent = notes.getCurrentPage(doc);
  for (let depth = 1; depth <= 30; depth += 1) {
    parent = notes.createPage(doc, 'Level ' + depth, { parentPageId: parent.id });
  }
  assert.equal(notes.getCurrentPage(doc).title, 'Level 30');
  assert.equal(doc.notebooks[0].sections[0].pages.filter(page => page.parentPageId).length, 30);
});

test('normalises page tags, trims whitespace and removes case-insensitive duplicates', () => {
  const doc = notes.ensureDocument({});
  const tags = notes.updateCurrentPageTags(doc, ' Project, idea, project,  meeting  ');
  assert.deepEqual(tags, ['Project', 'idea', 'meeting']);
});

test('searches page titles, body text and tags across all notebooks', () => {
  const doc = notes.ensureDocument({});
  notes.renameCurrentPage(doc, 'Planning');
  notes.updateCurrentPageContent(doc, 'Prepare a launch checklist');
  notes.updateCurrentPageTags(doc, 'release, launch');
  const work = notes.createNotebook(doc, 'Work');
  notes.createPage(doc, 'Research', { template: 'research' });
  const results = notes.searchPages(doc, 'launch');
  assert.equal(results.length, 1);
  assert.equal(results[0].notebook.title, 'My Notebook');
  assert.equal(results[0].page.title, 'Planning');
  assert.equal(work.title, 'Work');
});

test('deleting a parent page also removes its nested child pages', () => {
  const doc = notes.ensureDocument({});
  const parent = notes.createPage(doc, 'Parent');
  const child = notes.createPage(doc, 'Child', { parentPageId: parent.id });
  notes.createPage(doc, 'Grandchild', { parentPageId: child.id });
  const removed = notes.deleteCurrentPage(doc);
  const remaining = doc.notebooks[0].sections[0].pages;
  assert.equal(removed, 3);
  assert.equal(remaining.some(page => page.id === parent.id || page.id === child.id), false);
  assert.equal(notes.getCurrentPage(doc).title, 'Quick Notes');
});

test('creates a replacement page when the last page in a section is deleted', () => {
  const doc = notes.ensureDocument({});
  const original = notes.getCurrentPage(doc);
  notes.deleteCurrentPage(doc);
  assert.notEqual(notes.getCurrentPage(doc).id, original.id);
  assert.equal(doc.notebooks[0].sections[0].pages.length, 1);
});

test('rejects empty and overlong notebook names', () => {
  const doc = notes.ensureDocument({});
  assert.throws(() => notes.createNotebook(doc, '   '), /Enter a name/);
  assert.throws(() => notes.createNotebook(doc, 'x'.repeat(121)), /120 characters/);
});

test('exports the selected page in the existing Brightdesk Notes project format', () => {
  const doc = notes.ensureDocument({});
  notes.renameCurrentPage(doc, 'Shopping list');
  notes.updateCurrentPageContent(doc, 'Milk\nBread');
  notes.updateCurrentPageTags(doc, 'home, groceries');
  assert.deepEqual(notes.exportPayload(doc), {
    kind: 'notes',
    title: 'Shopping list',
    text: 'Milk\nBread',
    tags: ['home', 'groceries'],
    notebook: 'My Notebook',
    section: 'General'
  });
});
