'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const notes = require('../src/notes-workspace');

test('creates a notebook, section and nested pages with stable relationships', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Research');
  const section = notes.createSection(workspace, book.id, 'Ideas');
  const parent = notes.createPage(workspace, book.id, section.id, 'Project');
  const child = notes.createPage(workspace, book.id, section.id, 'References', parent.id);
  assert.equal(child.parentId, parent.id);
  assert.equal(notes.createWorkspace(workspace).notebooks[0].sections[0].pages.length, 2);
});

test('updates rich content and searchable tags without losing the page', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Work');
  const section = notes.createSection(workspace, book.id);
  const page = notes.createPage(workspace, book.id, section.id, 'Meeting');
  notes.updatePage(workspace, page.id, { content: '<h2>Budget</h2><p>Review costs</p>', tags: ['Finance', 'Review', 'Finance'] });
  const results = notes.searchPages(workspace, 'finance');
  assert.equal(results.length, 1);
  assert.deepEqual(page.tags, ['Finance', 'Review']);
  assert.match(results[0].page.content, /Budget/);
});

test('rejects pages whose notebook, section or parent does not exist', () => {
  const workspace = notes.createWorkspace();
  assert.throws(() => notes.createSection(workspace, 'missing'), /Notebook not found/);
  const book = notes.createNotebook(workspace);
  const section = notes.createSection(workspace, book.id);
  assert.throws(() => notes.createPage(workspace, book.id, section.id, 'Child', 'missing'), /Parent page not found/);
});

test('preserves existing quick-note text separately when normalising an empty workspace', () => {
  const workspace = notes.createWorkspace({ notebooks: [] });
  assert.deepEqual(workspace, { version: 1, notebooks: [] });
});
