'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const notes = require('../src/notes-workspace');

test('migrates an existing quick note into a notebook page without losing its title or text', () => {
  const document = { title: 'Meeting notes', text: 'Keep this existing note' };
  const workspace = notes.ensureWorkspace(document);
  const page = notes.getActivePage(document);
  assert.equal(workspace.notebooks[0].title, 'My notebook');
  assert.equal(page.title, 'Meeting notes');
  assert.equal(page.content, 'Keep this existing note');
  assert.equal(document.text, 'Keep this existing note');
});

test('creates notebooks, sections and nested pages with stable relationships', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Research');
  const section = notes.createSection(workspace, book.id, 'Ideas');
  const parent = notes.createPage(workspace, book.id, section.id, 'Project');
  const child = notes.createPage(workspace, book.id, section.id, 'References', parent.id);
  assert.equal(child.parentId, parent.id);
  assert.equal(notes.findPage(workspace, child.id).page.title, 'References');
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

test('builds nested page navigation to unlimited depth', () => {
  const tree = notes.buildPageTree([
    { id: 'root', parentId: null, title: 'Root' },
    { id: 'child', parentId: 'root', title: 'Child' },
    { id: 'grandchild', parentId: 'child', title: 'Grandchild' }
  ]);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].children[0].page.id, 'child');
  assert.equal(tree[0].children[0].children[0].page.id, 'grandchild');
});

test('keeps orphaned pages visible as roots', () => {
  const tree = notes.buildPageTree([{ id: 'orphan', parentId: 'missing', title: 'Orphan' }]);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].page.id, 'orphan');
});

test('breaks cyclic page relationships rather than creating recursive navigation', () => {
  const tree = notes.buildPageTree([
    { id: 'a', parentId: 'b', title: 'A' },
    { id: 'b', parentId: 'a', title: 'B' }
  ]);
  assert.equal(tree.length, 2);
  assert.deepEqual(tree.map(node => node.children.length), [0, 0]);
});

test('keeps a bounded page history when content changes and restores an earlier version', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Work');
  const section = notes.createSection(workspace, book.id, 'Notes');
  const page = notes.createPage(workspace, book.id, section.id, 'Draft');
  notes.updatePage(workspace, page.id, { content: '<p>First version</p>' });
  notes.savePageVersion(workspace, page.id);
  notes.updatePage(workspace, page.id, { content: '<p>Second version</p>' });
  const versions = notes.listPageVersions(workspace, page.id);
  assert.equal(versions.length, 1);
  assert.equal(versions[0].content, '<p>First version</p>');
  notes.restorePageVersion(workspace, page.id, versions[0].id);
  assert.equal(page.content, '<p>First version</p>');
  assert.equal(notes.listPageVersions(workspace, page.id).length, 2);
});

test('does not create duplicate page-history entries when content is unchanged', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Work');
  const section = notes.createSection(workspace, book.id, 'Notes');
  const page = notes.createPage(workspace, book.id, section.id, 'Draft');
  notes.updatePage(workspace, page.id, { content: 'Same content' });
  notes.savePageVersion(workspace, page.id);
  notes.savePageVersion(workspace, page.id);
  assert.equal(notes.listPageVersions(workspace, page.id).length, 1);
});

test('moves a page and all nested descendants into the recycle bin and restores them', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Work');
  const section = notes.createSection(workspace, book.id, 'Ideas');
  const parent = notes.createPage(workspace, book.id, section.id, 'Project');
  const child = notes.createPage(workspace, book.id, section.id, 'Research', parent.id);
  const entry = notes.deletePage(workspace, parent.id);
  assert.equal(section.pages.length, 0);
  assert.deepEqual(entry.pages.map(page => page.id), [parent.id, child.id]);
  assert.equal(workspace.recycleBin.length, 1);
  const restored = notes.restoreDeletedPage(workspace, entry.id);
  assert.equal(restored.id, parent.id);
  assert.equal(section.pages.length, 2);
  assert.equal(notes.findPage(workspace, child.id).page.parentId, parent.id);
  assert.equal(workspace.recycleBin.length, 0);
});

test('permanently deletes one recycle-bin entry and can empty the remaining bin', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Work');
  const section = notes.createSection(workspace, book.id, 'Ideas');
  const first = notes.createPage(workspace, book.id, section.id, 'First');
  const second = notes.createPage(workspace, book.id, section.id, 'Second');
  const firstEntry = notes.deletePage(workspace, first.id);
  notes.deletePage(workspace, second.id);
  assert.equal(notes.permanentlyDeletePage(workspace, firstEntry.id), true);
  assert.equal(workspace.recycleBin.length, 1);
  assert.equal(notes.emptyRecycleBin(workspace), 1);
  assert.equal(workspace.recycleBin.length, 0);
});
