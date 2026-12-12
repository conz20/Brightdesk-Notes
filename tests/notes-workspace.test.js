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

test('moves a page and its nested subpages to another section without losing page data', () => {
  const workspace = notes.createWorkspace();
  const notebook = notes.createNotebook(workspace, 'Projects');
  const source = notes.createSection(workspace, notebook.id, 'Planning');
  const target = notes.createSection(workspace, notebook.id, 'Research');
  const parent = notes.createPage(workspace, notebook.id, source.id, 'Project plan');
  const child = notes.createPage(workspace, notebook.id, source.id, 'Research notes', parent.id);
  notes.updatePage(workspace, child.id, { content: '<p>Keep this content</p>', tags: ['Important'] });
  notes.savePageVersion(workspace, child.id);

  const moved = notes.movePage(workspace, parent.id, notebook.id, target.id);
  assert.equal(source.pages.length, 0);
  assert.equal(target.pages.length, 2);
  assert.equal(moved.pages.length, 2);
  assert.equal(parent.parentId, null);
  assert.equal(child.parentId, parent.id);
  assert.equal(notes.findPage(workspace, child.id).section.id, target.id);
  assert.equal(child.content, '<p>Keep this content</p>');
  assert.deepEqual(child.tags, ['Important']);
  assert.equal(notes.listPageVersions(workspace, child.id).length, 1);
  assert.equal(notes.buildPageTree(target.pages)[0].children[0].page.id, child.id);
});

test('rejects moves that create a page cycle or target a missing destination', () => {
  const workspace = notes.createWorkspace();
  const notebook = notes.createNotebook(workspace, 'Projects');
  const section = notes.createSection(workspace, notebook.id, 'Planning');
  const parent = notes.createPage(workspace, notebook.id, section.id, 'Parent');
  const child = notes.createPage(workspace, notebook.id, section.id, 'Child', parent.id);
  assert.throws(() => notes.movePage(workspace, parent.id, notebook.id, section.id, child.id), /own subpage tree/);
  assert.throws(() => notes.movePage(workspace, parent.id, 'missing', section.id), /Destination notebook not found/);
  assert.throws(() => notes.movePage(workspace, parent.id, notebook.id, 'missing'), /Destination section not found/);
  assert.throws(() => notes.movePage(workspace, parent.id, notebook.id, section.id, 'missing'), /destination parent page/);
  assert.equal(section.pages.length, 2);
  assert.equal(parent.parentId, null);
  assert.equal(child.parentId, parent.id);
});

test('moves a whole section between notebooks and reorders sections within one notebook', () => {
  const workspace = notes.createWorkspace();
  const first = notes.createNotebook(workspace, 'First notebook');
  const second = notes.createNotebook(workspace, 'Second notebook');
  const firstSection = notes.createSection(workspace, first.id, 'Projects');
  const lastSection = notes.createSection(workspace, first.id, 'Archive');
  const targetSection = notes.createSection(workspace, second.id, 'Personal');
  const page = notes.createPage(workspace, first.id, firstSection.id, 'Keep me');

  const moved = notes.moveSection(workspace, first.id, firstSection.id, second.id);
  assert.equal(moved, firstSection);
  assert.deepEqual(first.sections.map(section => section.title), ['Archive']);
  assert.deepEqual(second.sections.map(section => section.title), ['Personal', 'Projects']);
  assert.equal(notes.findPage(workspace, page.id).book.id, second.id);

  notes.moveSection(workspace, second.id, targetSection.id, second.id);
  assert.deepEqual(second.sections.map(section => section.title), ['Projects', 'Personal']);
  assert.throws(() => notes.moveSection(workspace, 'missing', firstSection.id, second.id), /Source notebook not found/);
  assert.throws(() => notes.moveSection(workspace, second.id, 'missing', first.id), /Section not found/);
});

test('moves a deleted section and its pages into Recently deleted and restores the same section', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Work');
  const first = notes.createSection(workspace, book.id, 'General');
  const section = notes.createSection(workspace, book.id, 'Research');
  const root = notes.createPage(workspace, book.id, section.id, 'Project');
  const child = notes.createPage(workspace, book.id, section.id, 'Sources', root.id);

  const entry = notes.deleteSection(workspace, book.id, section.id);
  assert.equal(book.sections.length, 1);
  assert.equal(book.sections[0].id, first.id);
  assert.equal(entry.kind, 'section');
  assert.equal(entry.title, 'Research');
  assert.deepEqual(entry.pages.map(page => page.id), [root.id, child.id]);

  const restored = notes.restoreDeletedPage(workspace, entry.id);
  assert.equal(restored.id, root.id);
  assert.equal(notes.findPage(workspace, child.id).section.id, section.id);
  assert.equal(notes.findPage(workspace, child.id).page.parentId, root.id);
  assert.equal(notes.findPage(workspace, root.id).section.title, 'Research');
});

test('does not allow deleting the last section in a notebook', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Work');
  const section = notes.createSection(workspace, book.id, 'General');
  notes.createPage(workspace, book.id, section.id, 'Keep');
  assert.throws(() => notes.deleteSection(workspace, book.id, section.id), /last section/);
  assert.equal(book.sections.length, 1);
  assert.equal(workspace.recycleBin.length, 0);
});

test('moves a deleted notebook and its sections and nested pages into Recently deleted and restores it', () => {
  const workspace = notes.createWorkspace();
  const first = notes.createNotebook(workspace, 'Keep');
  notes.createSection(workspace, first.id, 'General');
  const book = notes.createNotebook(workspace, 'Archive');
  const firstSection = notes.createSection(workspace, book.id, 'Projects');
  const secondSection = notes.createSection(workspace, book.id, 'References');
  const root = notes.createPage(workspace, book.id, firstSection.id, 'Project');
  const child = notes.createPage(workspace, book.id, firstSection.id, 'Child', root.id);
  const other = notes.createPage(workspace, book.id, secondSection.id, 'Reference');

  const entry = notes.deleteNotebook(workspace, book.id);
  assert.equal(workspace.notebooks.length, 1);
  assert.equal(workspace.notebooks[0].id, first.id);
  assert.equal(entry.kind, 'notebook');
  assert.equal(entry.title, 'Archive');
  assert.equal(entry.sections.length, 2);
  assert.equal(entry.pages.length, 3);

  const restored = notes.restoreDeletedPage(workspace, entry.id);
  assert.equal(restored.id, root.id);
  assert.equal(notes.findPage(workspace, child.id).book.title, 'Archive');
  assert.equal(notes.findPage(workspace, child.id).page.parentId, root.id);
  assert.equal(notes.findPage(workspace, other.id).section.id, secondSection.id);
});

test('can recycle and restore an empty notebook without losing its empty sections', () => {
  const workspace = notes.createWorkspace();
  const keep = notes.createNotebook(workspace, 'Keep');
  notes.createSection(workspace, keep.id, 'General');
  const empty = notes.createNotebook(workspace, 'Empty');
  notes.createSection(workspace, empty.id, 'Blank');

  const entry = notes.deleteNotebook(workspace, empty.id);
  assert.equal(entry.pages.length, 0);
  assert.equal(workspace.recycleBin.length, 1);
  const restored = notes.restoreDeletedPage(workspace, entry.id);
  assert.equal(restored, null);
  const recovered = workspace.notebooks.find(book => book.id === empty.id);
  assert.equal(recovered.title, 'Empty');
  assert.equal(recovered.sections[0].title, 'Blank');
});

test('does not allow deleting the last notebook', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Only');
  assert.throws(() => notes.deleteNotebook(workspace, book.id), /last notebook/);
  assert.equal(workspace.notebooks.length, 1);
  assert.equal(workspace.recycleBin.length, 0);
});

test('preserves deleted notebook and section recovery data when the workspace is normalised after reload', () => {
  let workspace = notes.createWorkspace();
  const keep = notes.createNotebook(workspace, 'Keep');
  notes.createSection(workspace, keep.id, 'General');
  const source = notes.createNotebook(workspace, 'Research');
  const section = notes.createSection(workspace, source.id, 'Ideas');
  const page = notes.createPage(workspace, source.id, section.id, 'Recovered page');
  const deleted = notes.deleteNotebook(workspace, source.id);

  workspace = notes.createWorkspace(workspace);
  assert.equal(workspace.recycleBin[0].kind, 'notebook');
  assert.equal(workspace.recycleBin[0].sections[0].id, section.id);
  const restored = notes.restoreDeletedPage(workspace, deleted.id);
  assert.equal(restored.id, page.id);
  assert.equal(notes.findPage(workspace, page.id).book.title, 'Research');

  const second = notes.createNotebook(workspace, 'Second');
  const firstSection = notes.createSection(workspace, second.id, 'General');
  const laterSection = notes.createSection(workspace, second.id, 'Later');
  const laterPage = notes.createPage(workspace, second.id, laterSection.id, 'Keep this');
  const removed = notes.deleteSection(workspace, second.id, laterSection.id);
  workspace = notes.createWorkspace(workspace);
  assert.equal(workspace.recycleBin[0].kind, 'section');
  const restoredSectionPage = notes.restoreDeletedPage(workspace, removed.id);
  assert.equal(restoredSectionPage.id, laterPage.id);
  assert.equal(notes.findPage(workspace, laterPage.id).section.title, 'Later');
  assert.equal(notes.findPage(workspace, laterPage.id).book.id, second.id);
  assert.equal(firstSection.title, 'General');
});

test('restores a deleted section first and then merges the rest of its deleted notebook', () => {
  const workspace = notes.createWorkspace();
  const keep = notes.createNotebook(workspace, 'Keep');
  notes.createSection(workspace, keep.id, 'General');
  const book = notes.createNotebook(workspace, 'Archive');
  const removedSection = notes.createSection(workspace, book.id, 'Removed first');
  const keptSection = notes.createSection(workspace, book.id, 'Removed with notebook');
  const firstPage = notes.createPage(workspace, book.id, removedSection.id, 'First page');
  const secondPage = notes.createPage(workspace, book.id, keptSection.id, 'Second page');

  const sectionEntry = notes.deleteSection(workspace, book.id, removedSection.id);
  const notebookEntry = notes.deleteNotebook(workspace, book.id);
  const restoredFirst = notes.restoreDeletedPage(workspace, sectionEntry.id);
  assert.equal(restoredFirst.id, firstPage.id);
  const restoredSecond = notes.restoreDeletedPage(workspace, notebookEntry.id);
  assert.equal(restoredSecond.id, secondPage.id);
  const recovered = workspace.notebooks.find(item => item.id === book.id);
  assert.equal(recovered.title, 'Archive');
  assert.deepEqual(recovered.sections.map(section => section.id).sort(), [removedSection.id, keptSection.id].sort());
  assert.equal(recovered.sections.flatMap(section => section.pages).length, 2);
});

test('reorders a section before a selected section in the same notebook', () => {
  const workspace = notes.createWorkspace();
  const book = notes.createNotebook(workspace, 'Work');
  const first = notes.createSection(workspace, book.id, 'First');
  const middle = notes.createSection(workspace, book.id, 'Middle');
  const last = notes.createSection(workspace, book.id, 'Last');

  notes.moveSection(workspace, book.id, last.id, book.id, middle.id);
  assert.deepEqual(book.sections.map(section => section.id), [first.id, last.id, middle.id]);
});

test('moves a section between notebooks before a selected destination section', () => {
  const workspace = notes.createWorkspace();
  const sourceBook = notes.createNotebook(workspace, 'Source');
  const targetBook = notes.createNotebook(workspace, 'Target');
  const moving = notes.createSection(workspace, sourceBook.id, 'Moving');
  const first = notes.createSection(workspace, targetBook.id, 'First');
  const second = notes.createSection(workspace, targetBook.id, 'Second');

  notes.moveSection(workspace, sourceBook.id, moving.id, targetBook.id, second.id);
  assert.equal(sourceBook.sections.length, 0);
  assert.deepEqual(targetBook.sections.map(section => section.id), [first.id, moving.id, second.id]);
});

test('reorders notebooks before a selected notebook without changing their contents', () => {
  const workspace = notes.createWorkspace();
  const first = notes.createNotebook(workspace, 'First');
  const firstSection = notes.createSection(workspace, first.id, 'General');
  notes.createPage(workspace, first.id, firstSection.id, 'Keep first');
  const second = notes.createNotebook(workspace, 'Second');
  const secondSection = notes.createSection(workspace, second.id, 'General');
  const secondPage = notes.createPage(workspace, second.id, secondSection.id, 'Keep second');
  const third = notes.createNotebook(workspace, 'Third');

  notes.moveNotebook(workspace, third.id, second.id);
  assert.deepEqual(workspace.notebooks.map(book => book.id), [first.id, third.id, second.id]);
  assert.equal(notes.findPage(workspace, secondPage.id).book.title, 'Second');
  assert.equal(notes.findPage(workspace, 'missing'), null);
  assert.equal(firstSection.title, 'General');
});

test('moves a notebook to the end when no destination notebook is supplied', () => {
  const workspace = notes.createWorkspace();
  const first = notes.createNotebook(workspace, 'First');
  const second = notes.createNotebook(workspace, 'Second');
  const third = notes.createNotebook(workspace, 'Third');
  notes.moveNotebook(workspace, first.id);
  assert.deepEqual(workspace.notebooks.map(book => book.id), [second.id, third.id, first.id]);
});
