'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Notes = require('../src/notes-service');
const Recovery = require('../src/notes-recovery');

let idSequence = 0;
function ids() { return () => `recovery-${++idSequence}`; }
function attachment(id, fileName, mimeType = 'image/png') {
  return { id, fileName, mimeType, sizeBytes: 0, sha256: 'a'.repeat(64) };
}
function version(id, title, content) {
  return { id, title, content, format: 'html', tags: [] };
}
const fixedNow = () => '2026-12-14T00:00:00.000Z';

function workspace() {
  const document = Notes.createNotesWorkspace({
    ownerId: 'owner-1',
    notebookTitle: 'Research',
    sectionTitle: 'Sources',
    pageTitle: 'Main page',
    now: fixedNow,
    createId: ids()
  });
  document.recoveryBin = [];
  return document;
}

test('trashes a complete nested page tree without losing its content or attachment metadata', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const section = notebook.sections[0];
  const root = section.pages[0];
  const child = Notes.createPage(notebook, section.id, { title: 'Child', parentPageId: root.id }, { now: fixedNow, createId: ids() });
  const grandchild = Notes.createPage(notebook, section.id, { title: 'Grandchild', parentPageId: child.id }, { now: fixedNow, createId: ids() });
  root.attachments = [attachment('00000000-0000-4000-8000-000000000001', 'diagram.png')];
  child.versions = [version('00000000-0000-4000-8000-000000000002', 'Earlier', '<p>Earlier</p>')];
  grandchild.inkStrokes = [{ id: 'stroke-1', points: [[0.1, 0.2]], color: '#123456', width: 2 }];

  const item = Recovery.trashPage(document, notebook.id, section.id, root.id, 'owner-1', { now: fixedNow, createId: ids() });

  assert.equal(item.type, 'page');
  assert.equal(section.pages.length, 1);
  assert.equal(section.pages[0].title, 'New page');
  assert.equal(item.data.rootPageId, root.id);
  assert.deepEqual(item.data.pages.map(page => page.id), [root.id, child.id, grandchild.id]);
  assert.equal(item.data.pages[1].parentPageId, root.id);
  assert.equal(item.data.pages[2].parentPageId, child.id);
  assert.equal(Recovery.getAttachments(item)[0].id, '00000000-0000-4000-8000-000000000001');
  assert.deepEqual(item.data.pages[1].versions, [version('00000000-0000-4000-8000-000000000002', 'Earlier', '<p>Earlier</p>')]);
  assert.deepEqual(item.data.pages[2].inkStrokes, [{ id: 'stroke-1', points: [[0.1, 0.2]], color: '#123456', width: 2 }]);
  assert.equal(document.recoveryBin.length, 1);
});

test('does not allow a Viewer to trash a page tree', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.setPermission(notebook, { principalId: 'viewer-1', role: 'viewer' }, 'owner-1');

  assert.throws(
    () => Recovery.trashPage(document, notebook.id, notebook.sections[0].id, page.id, 'viewer-1', { now: fixedNow, createId: ids() }),
    /permission/i
  );
  assert.equal(notebook.sections[0].pages[0].id, page.id);
  assert.equal(document.recoveryBin.length, 0);
});

test('restores a deleted page tree to its original position and preserves its parent links', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const section = notebook.sections[0];
  const before = section.pages[0];
  const root = Notes.createPage(notebook, section.id, { title: 'Root' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, section.id, { title: 'Child', parentPageId: root.id }, { now: fixedNow, createId: ids() });
  const after = Notes.createPage(notebook, section.id, { title: 'After' }, { now: fixedNow, createId: ids() });
  root.attachments = [attachment('00000000-0000-4000-8000-000000000003', 'reference.png')];
  child.versions = [version('00000000-0000-4000-8000-000000000004', 'Earlier', '<p>Earlier</p>')];
  child.inkStrokes = [{ id: 'stroke-child', points: [[0.2, 0.3], [0.4, 0.5]], color: '#123456', width: 2 }];
  const originalOrder = section.pages.map(page => page.id);
  const item = Recovery.trashPage(document, notebook.id, section.id, root.id, 'owner-1', { now: fixedNow, createId: ids() });

  Recovery.restore(document, item.id, 'owner-1', { now: fixedNow });

  assert.deepEqual(section.pages.map(page => page.id), originalOrder);
  assert.equal(section.pages.find(page => page.id === child.id).parentPageId, root.id);
  assert.deepEqual(section.pages.find(page => page.id === child.id).versions, [version('00000000-0000-4000-8000-000000000004', 'Earlier', '<p>Earlier</p>')]);
  assert.deepEqual(section.pages.find(page => page.id === child.id).inkStrokes, [{ id: 'stroke-child', points: [[0.2, 0.3], [0.4, 0.5]], color: '#123456', width: 2 }]);
  assert.deepEqual(section.pages.find(page => page.id === root.id).attachments, [attachment('00000000-0000-4000-8000-000000000003', 'reference.png')]);
  assert.equal(section.pages.find(page => page.id === before.id).id, before.id);
  assert.equal(section.pages.find(page => page.id === after.id).id, after.id);
  assert.equal(document.activePageId, root.id);
  assert.equal(document.recoveryBin.length, 0);
});

test('requires a deleted page parent to be restored before its child page', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const section = notebook.sections[0];
  const parent = section.pages[0];
  const child = Notes.createPage(notebook, section.id, { title: 'Child', parentPageId: parent.id }, { now: fixedNow, createId: ids() });
  const childItem = Recovery.trashPage(document, notebook.id, section.id, child.id, 'owner-1', { now: fixedNow, createId: ids() });
  const parentItem = Recovery.trashPage(document, notebook.id, section.id, parent.id, 'owner-1', { now: fixedNow, createId: ids() });

  assert.throws(() => Recovery.restore(document, childItem.id, 'owner-1', { now: fixedNow }), /parent page.*restore/i);
  Recovery.restore(document, parentItem.id, 'owner-1', { now: fixedNow });
  Recovery.restore(document, childItem.id, 'owner-1', { now: fixedNow });
  assert.equal(section.pages.find(page => page.id === child.id).parentPageId, parent.id);
});

test('trashes and restores a section with its pages, group identity and attachments intact', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const group = Notes.createSectionGroup(notebook, { title: 'Archive' }, { now: fixedNow, createId: ids() });
  const section = Notes.createSection(notebook, { title: 'Old sources', groupId: group.id }, { now: fixedNow, createId: ids() });
  const page = Notes.createPage(notebook, section.id, { title: 'Old page' }, { now: fixedNow, createId: ids() });
  page.attachments = [attachment('00000000-0000-4000-8000-000000000005', 'source.txt', 'text/plain')];

  const item = Recovery.trashSection(document, notebook.id, section.id, 'owner-1', { now: fixedNow, createId: ids() });
  assert.equal(notebook.sections.some(value => value.id === section.id), false);
  assert.equal(Recovery.getAttachments(item)[0].id, '00000000-0000-4000-8000-000000000005');
  Notes.removeSectionGroup(notebook, group.id, 'owner-1');

  Recovery.restore(document, item.id, 'owner-1', { now: fixedNow });

  const restored = notebook.sections.find(value => value.id === section.id);
  assert.ok(restored);
  assert.equal(restored.groupId, group.id);
  assert.equal(notebook.sectionGroups.some(value => value.id === group.id), true);
  assert.equal(restored.pages[0].id, page.id);
  assert.equal(restored.pages[0].attachments[0].id, '00000000-0000-4000-8000-000000000005');
});

test('requires the notebook owner to trash a section that contains restricted pages', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const section = notebook.sections[0];
  const page = section.pages[0];
  Notes.setPermission(notebook, { principalId: 'editor-1', role: 'editor' }, 'owner-1');
  Notes.setPermission(notebook, { principalId: 'editor-1', role: 'viewer', resourceType: 'page', resourceId: page.id }, 'owner-1');

  assert.throws(
    () => Recovery.trashSection(document, notebook.id, section.id, 'editor-1', { now: fixedNow, createId: ids() }),
    /permission/i
  );
  assert.equal(notebook.sections.length, 1);
});

test('does not recreate a section group when the restore permission check fails', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  Notes.setPermission(notebook, { principalId: 'editor-2', role: 'editor' }, 'owner-1');
  const group = Notes.createSectionGroup(notebook, { title: 'Research group' }, { now: fixedNow, createId: ids() });
  const section = Notes.createSection(notebook, { title: 'Archived sources', groupId: group.id }, { now: fixedNow, createId: ids() });
  Notes.createPage(notebook, section.id, { title: 'Source' }, { now: fixedNow, createId: ids() });
  const item = Recovery.trashSection(document, notebook.id, section.id, 'editor-2', { now: fixedNow, createId: ids() });
  Notes.removeSectionGroup(notebook, group.id, 'owner-1');
  Notes.setPermission(notebook, { principalId: 'editor-2', role: 'viewer' }, 'owner-1');

  assert.throws(() => Recovery.restore(document, item.id, 'editor-2', { now: fixedNow }), /permission/i);
  assert.equal(notebook.sectionGroups.some(value => value.id === group.id), false);
  assert.equal(document.recoveryBin.some(value => value.id === item.id), true);
});

test('trashes and restores a notebook without discarding its nested data', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  page.attachments = [attachment('00000000-0000-4000-8000-000000000006', 'notes.png')];

  const item = Recovery.trashNotebook(document, notebook.id, 'owner-1', { now: fixedNow, createId: ids() });
  assert.equal(document.notebooks.length, 1);
  assert.equal(document.notebooks[0].title, 'New notebook');
  assert.equal(Recovery.getAttachments(item)[0].id, '00000000-0000-4000-8000-000000000006');

  Recovery.restore(document, item.id, 'owner-1', { now: fixedNow });

  assert.equal(document.notebooks[0].id, notebook.id);
  assert.equal(document.notebooks[0].sections[0].pages[0].id, page.id);
  assert.equal(document.activeNotebookId, notebook.id);
});

test('only the person who deleted an item can restore or permanently delete it', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const item = Recovery.trashPage(document, notebook.id, notebook.sections[0].id, notebook.sections[0].pages[0].id, 'owner-1', { now: fixedNow, createId: ids() });

  assert.throws(() => Recovery.restore(document, item.id, 'someone-else', { now: fixedNow }), /permission/i);
  assert.throws(() => Recovery.permanentlyDelete(document, item.id, 'someone-else'), /permission/i);
  assert.equal(document.recoveryBin.length, 1);
});

test('permanent deletion reports attachments before removing the recovery record', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  page.attachments = [attachment('00000000-0000-4000-8000-000000000007', 'a.png'), attachment('00000000-0000-4000-8000-000000000008', 'b.txt', 'text/plain')];
  const item = Recovery.trashPage(document, notebook.id, notebook.sections[0].id, page.id, 'owner-1', { now: fixedNow, createId: ids() });

  const attachments = Recovery.getAttachments(item);
  assert.deepEqual(attachments.map(value => value.id), ['00000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000008']);
  assert.equal(Recovery.permanentlyDelete(document, item.id, 'owner-1').id, item.id);
  assert.equal(document.recoveryBin.length, 0);
});

test('rejects incomplete recovery records before they can be restored', () => {
  const document = workspace();
  document.recoveryBin.push({
    id: 'recovery-record-1',
    type: 'page',
    deletedAt: fixedNow(),
    deletedBy: 'owner-1',
    origin: { notebookId: 'notebook-1', sectionId: 'section-1' },
    data: { pages: [] }
  });

  assert.throws(() => Notes.validateNotesDocument(document), /incomplete item data/i);
  assert.deepEqual(Recovery.getAttachments({ type: 'section', data: {} }), []);
});

test('rejects page restoration when a revision ID collides with a live revision', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const section = notebook.sections[0];
  const page = section.pages[0];
  const item = Recovery.trashPage(document, notebook.id, section.id, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  const fallback = section.pages[0];
  fallback.versions = [version('00000000-0000-4000-8000-000000000009', 'Current', '<p>Current</p>')];
  item.data.pages[0].versions = [version('00000000-0000-4000-8000-000000000009', 'Archived', '<p>Archived</p>')];

  assert.throws(() => Recovery.restore(document, item.id, 'owner-1', { now: fixedNow }), /duplicate notebook ID/i);
  assert.equal(document.recoveryBin.some(value => value.id === item.id), true);
  assert.equal(section.pages[0].id, fallback.id);
});

test('rejects page restoration when an attachment ID collides with a live attachment', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const section = notebook.sections[0];
  const page = section.pages[0];
  const item = Recovery.trashPage(document, notebook.id, section.id, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  section.pages[0].attachments = [attachment('00000000-0000-4000-8000-000000000010', 'live.png')];
  item.data.pages[0].attachments = [attachment('00000000-0000-4000-8000-000000000010', 'conflict.png')];

  assert.throws(() => Recovery.restore(document, item.id, 'owner-1', { now: fixedNow }), /duplicate notebook ID/i);
  assert.equal(document.recoveryBin.some(value => value.id === item.id), true);
});

test('validates full page content stored inside Recently deleted', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const section = notebook.sections[0];
  const page = section.pages[0];
  const item = Recovery.trashPage(document, notebook.id, section.id, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  item.data.pages[0].content = { invalid: true };

  assert.throws(() => Notes.validateNotesDocument(document), /page content/i);
});

test('rejects restoring into a notebook or section with a conflicting ID', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const section = notebook.sections[0];
  const item = Recovery.trashSection(document, notebook.id, section.id, 'owner-1', { now: fixedNow, createId: ids() });
  const conflicting = { ...section, id: section.id };
  notebook.sections.push(conflicting);

  assert.throws(() => Recovery.restore(document, item.id, 'owner-1', { now: fixedNow }), /duplicate notebook ID/i);
});
