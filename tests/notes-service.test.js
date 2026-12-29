'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Notes = require('../src/notes-service');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let idSequence = 0;
function ids() {
  return () => `id-${++idSequence}`;
}
const fixedNow = () => '2026-12-12T00:00:00.000Z';

function workspace() {
  return Notes.createNotesWorkspace({ ownerId: 'owner-1', now: fixedNow, createId: ids() });
}

test('migrates the existing quick note into an offline notebook without dropping legacy text', () => {
  const legacy = { title: 'Meeting notes', text: 'Remember the project deadline' };
  const migrated = Notes.migrateNotesDocument(legacy, { ownerId: 'owner-1', now: fixedNow, createId: ids() });
  const notebook = migrated.notebooks[0];
  const page = notebook.sections[0].pages[0];

  assert.equal(migrated.schemaVersion, 1);
  assert.equal(notebook.sections.length, 1);
  assert.equal(page.title, 'Meeting notes');
  assert.equal(page.content, 'Remember the project deadline');
  assert.equal(migrated.text, 'Remember the project deadline');
  assert.equal(notebook.permissions[0].role, 'owner');
  assert.equal(notebook.permissions[0].principalId, 'owner-1');
});

test('migrating an existing notebook document is idempotent', () => {
  const original = workspace();
  const migrated = Notes.migrateNotesDocument(original, { ownerId: 'owner-2', now: fixedNow, createId: ids() });
  assert.deepEqual(migrated, original);
});


test('renames a section group without changing its sections or pages', () => {
  const notebook = workspace().notebooks[0];
  const group = Notes.createSectionGroup(notebook, { title: 'Research' }, { now: fixedNow, createId: ids() });
  const section = Notes.createSection(notebook, { title: 'Sources', groupId: group.id }, { now: fixedNow, createId: ids() });
  const page = Notes.createPage(notebook, section.id, { title: 'Source notes' }, { now: fixedNow, createId: ids() });
  const renamed = Notes.renameSectionGroup(notebook, group.id, 'Reference material', 'owner-1', { now: fixedNow });
  assert.equal(renamed.title, 'Reference material');
  assert.equal(section.groupId, group.id);
  assert.equal(section.pages[0].id, page.id);
});

test('removes a section group but keeps its sections and pages in All sections', () => {
  const notebook = workspace().notebooks[0];
  const group = Notes.createSectionGroup(notebook, { title: 'Research' }, { now: fixedNow, createId: ids() });
  const first = Notes.createSection(notebook, { title: 'Sources', groupId: group.id }, { now: fixedNow, createId: ids() });
  const second = Notes.createSection(notebook, { title: 'Quotes', groupId: group.id }, { now: fixedNow, createId: ids() });
  const firstPage = Notes.createPage(notebook, first.id, { title: 'Source notes' }, { now: fixedNow, createId: ids() });
  const secondPage = Notes.createPage(notebook, second.id, { title: 'Quote notes' }, { now: fixedNow, createId: ids() });
  const result = Notes.removeSectionGroup(notebook, group.id, 'owner-1', { now: fixedNow });
  assert.equal(result.group.id, group.id);
  assert.deepEqual(result.ungroupedSectionIds, [first.id, second.id]);
  assert.equal(notebook.sectionGroups.some(item => item.id === group.id), false);
  assert.equal(first.groupId, null);
  assert.equal(second.groupId, null);
  assert.equal(first.pages[0].id, firstPage.id);
  assert.equal(second.pages[0].id, secondPage.id);
});

test('section group rename and removal require notebook edit access', () => {
  const notebook = workspace().notebooks[0];
  const group = Notes.createSectionGroup(notebook, { title: 'Restricted' }, { now: fixedNow, createId: ids() });
  Notes.setPermission(notebook, { principalId: 'reader', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.renameSectionGroup(notebook, group.id, 'No access', 'reader'), /permission/i);
  assert.throws(() => Notes.removeSectionGroup(notebook, group.id, 'reader'), /permission/i);
  assert.equal(notebook.sectionGroups.some(item => item.id === group.id), true);
});

test('rejects empty names and missing section groups', () => {
  const notebook = workspace().notebooks[0];
  const group = Notes.createSectionGroup(notebook, { title: 'Group' }, { now: fixedNow, createId: ids() });
  assert.throws(() => Notes.renameSectionGroup(notebook, group.id, '   ', 'owner-1'), /required/i);
  assert.throws(() => Notes.removeSectionGroup(notebook, 'missing', 'owner-1'), /could not be found/i);
});

test('creates sections and nested pages with stable parent relationships', () => {
  const data = workspace();
  const notebook = data.notebooks[0];
  const section = Notes.createSection(notebook, { title: 'Research' }, { now: fixedNow, createId: ids() });
  const parent = Notes.createPage(notebook, section.id, { title: 'Sources' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, section.id, { title: 'Article 1', parentPageId: parent.id }, { now: fixedNow, createId: ids() });

  assert.equal(section.title, 'Research');
  assert.equal(child.parentPageId, parent.id);
  assert.equal(Notes.getPage(notebook, child.id).title, 'Article 1');
});

test('rejects a nested page whose parent is not in the target section', () => {
  const data = workspace();
  const notebook = data.notebooks[0];
  const parent = notebook.sections[0].pages[0];
  const otherSection = Notes.createSection(notebook, { title: 'Other' }, { now: fixedNow, createId: ids() });
  assert.throws(
    () => Notes.createPage(notebook, otherSection.id, { title: 'Invalid child', parentPageId: parent.id }, { now: fixedNow, createId: ids() }),
    /parent page must belong to the same section/i
  );
});

test('permissions inherit from the notebook and a child grant can only reduce access', () => {
  const data = workspace();
  const notebook = data.notebooks[0];
  const section = notebook.sections[0];
  const page = section.pages[0];
  Notes.setPermission(notebook, { principalId: 'alex', role: 'editor' }, 'owner-1');
  Notes.setPermission(notebook, { principalId: 'alex', role: 'viewer', resourceType: 'page', resourceId: page.id }, 'owner-1');

  assert.equal(Notes.getEffectiveRole(notebook, 'alex', { type: 'page', id: page.id }), 'viewer');
  assert.equal(Notes.can(notebook, 'alex', 'read', { type: 'page', id: page.id }), true);
  assert.equal(Notes.can(notebook, 'alex', 'edit', { type: 'page', id: page.id }), false);
});


test('a page-level rule cannot grant access without notebook-level access', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  assert.throws(
    () => Notes.setPermission(notebook, { principalId: 'alex', role: 'viewer', resourceType: 'page', resourceId: page.id }, 'owner-1'),
    /grant notebook access before setting a section or page permission/i
  );
  assert.equal(Notes.can(notebook, 'alex', 'read', { type: 'page', id: page.id }), false);
});

test('only an owner can manage permissions and viewers cannot edit', () => {
  const notebook = workspace().notebooks[0];
  Notes.setPermission(notebook, { principalId: 'viewer-1', role: 'viewer' }, 'owner-1');
  assert.equal(Notes.can(notebook, 'viewer-1', 'edit'), false);
  assert.throws(
    () => Notes.setPermission(notebook, { principalId: 'intruder', role: 'editor' }, 'viewer-1'),
    /only a notebook owner can manage permissions/i
  );
});

test('rejects unknown roles and cannot remove the final owner', () => {
  const notebook = workspace().notebooks[0];
  assert.throws(() => Notes.setPermission(notebook, { principalId: 'alex', role: 'admin' }, 'owner-1'), /unsupported permission role/i);
  assert.throws(() => Notes.removePermission(notebook, { principalId: 'owner-1' }, 'owner-1'), /final owner cannot be removed/i);
});

test('renames a section without changing its pages', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const pageId = section.pages[0].id;
  const renamed = Notes.renameSection(notebook, section.id, 'Ideas', 'owner-1');
  assert.equal(renamed.title, 'Ideas');
  assert.equal(renamed.pages[0].id, pageId);
});

test('deletes a page but refuses to delete a page that still has child pages', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const parent = Notes.createPage(notebook, section.id, { title: 'Parent' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, section.id, { title: 'Child', parentPageId: parent.id }, { now: fixedNow, createId: ids() });
  assert.throws(() => Notes.removePage(notebook, parent.id, 'owner-1'), /child pages/i);
  assert.equal(Notes.removePage(notebook, child.id, 'owner-1'), true);
  assert.equal(Notes.removePage(notebook, parent.id, 'owner-1'), true);
  assert.equal(Notes.getPage(notebook, parent.id), null);
});

test('moves a page and its nested subpages into the recycle bin without deleting attachments', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const root = Notes.createPage(notebook, section.id, { title: 'Research tree' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, section.id, { title: 'Source A', parentPageId: root.id }, { now: fixedNow, createId: ids() });
  const grandchild = Notes.createPage(notebook, section.id, { title: 'Quote', parentPageId: child.id }, { now: fixedNow, createId: ids() });
  const attachment = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', fileName: 'source.txt', mimeType: 'text/plain', sizeBytes: 12, sha256: 'a'.repeat(64) };
  child.attachments.push(attachment);
  const result = Notes.recyclePage(notebook, root.id, 'owner-1', { now: fixedNow, createId: ids() });
  assert.equal(result.title, 'Research tree');
  assert.equal(result.pageCount, 3);
  assert.equal(Notes.getPage(notebook, root.id), null);
  assert.equal(Notes.getPage(notebook, child.id), null);
  assert.equal(Notes.getPage(notebook, grandchild.id), null);
  assert.equal(notebook.recycleBin.length, 1);
  assert.equal(notebook.recycleBin[0].pages[1].attachments[0].id, attachment.id);
  assert.deepEqual(Notes.listRecycledPages(notebook).map(item => item.id), [result.id]);
  assert.equal(Notes.validateNotesDocument({ schemaVersion: 1, notebooks: [notebook] }).notebooks[0].recycleBin.length, 1);
});

test('restores a recycled page tree with its nested hierarchy, metadata and attachments', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const root = Notes.createPage(notebook, section.id, { title: 'Research tree' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, section.id, { title: 'Source A', parentPageId: root.id }, { now: fixedNow, createId: ids() });
  const grandchild = Notes.createPage(notebook, section.id, { title: 'Quote', parentPageId: child.id }, { now: fixedNow, createId: ids() });
  child.tags = ['reference'];
  child.attachments.push({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', fileName: 'source.txt', mimeType: 'text/plain', sizeBytes: 12, sha256: 'b'.repeat(64) });
  const recycled = Notes.recyclePage(notebook, root.id, 'owner-1', { now: fixedNow, createId: ids() });
  const restored = Notes.restoreRecycledPage(notebook, recycled.id, 'owner-1', { now: fixedNow });
  assert.equal(restored.pageId, root.id);
  assert.equal(restored.sectionId, section.id);
  assert.equal(restored.pageCount, 3);
  assert.equal(Notes.getPage(notebook, root.id).title, 'Research tree');
  assert.equal(Notes.getPage(notebook, child.id).parentPageId, root.id);
  assert.equal(Notes.getPage(notebook, grandchild.id).parentPageId, child.id);
  assert.deepEqual(Notes.getPage(notebook, child.id).tags, ['reference']);
  assert.equal(Notes.getPage(notebook, child.id).attachments[0].id, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  assert.deepEqual(notebook.recycleBin, []);
  assert.equal(Notes.validateNotesDocument({ schemaVersion: 1, notebooks: [notebook] }).notebooks[0].sections[0].pages.length, 4);
});

test('requires edit access to recycle or restore pages', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const page = Notes.createPage(notebook, section.id, { title: 'Restricted' }, { now: fixedNow, createId: ids() });
  Notes.setPermission(notebook, { principalId: 'viewer-3', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.recyclePage(notebook, page.id, 'viewer-3'), /permission/i);
  const recycled = Notes.recyclePage(notebook, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  assert.throws(() => Notes.restoreRecycledPage(notebook, recycled.id, 'viewer-3'), /permission/i);
  assert.equal(Notes.listRecycledPages(notebook).length, 1);
});

test('permanently removes a recycled page and returns attachment files for local cleanup', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const page = Notes.createPage(notebook, section.id, { title: 'Discarded' }, { now: fixedNow, createId: ids() });
  page.attachments.push({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', fileName: 'discard.txt', mimeType: 'text/plain', sizeBytes: 8, sha256: 'c'.repeat(64) });
  const recycled = Notes.recyclePage(notebook, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  const removed = Notes.permanentlyDeleteRecycledPage(notebook, recycled.id, 'owner-1');
  assert.equal(removed.pageCount, 1);
  assert.deepEqual(removed.attachments.map(item => item.id), ['cccccccc-cccc-4ccc-8ccc-cccccccccccc']);
  assert.deepEqual(Notes.listRecycledPages(notebook), []);
});

test('a viewer cannot delete a page', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.setPermission(notebook, { principalId: 'viewer-2', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.removePage(notebook, page.id, 'viewer-2'), /permission/i);
});


test('moves a page and its complete nested subpage tree to another section', () => {
  const notebook = workspace().notebooks[0];
  const source = notebook.sections[0];
  const root = Notes.createPage(notebook, source.id, { title: 'Research tree' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, source.id, { title: 'Source A', parentPageId: root.id }, { now: fixedNow, createId: ids() });
  const grandchild = Notes.createPage(notebook, source.id, { title: 'Quote', parentPageId: child.id }, { now: fixedNow, createId: ids() });
  const target = Notes.createSection(notebook, { title: 'Archive' }, { now: fixedNow, createId: ids() });
  const destinationParent = Notes.createPage(notebook, target.id, { title: 'Collected research' }, { now: fixedNow, createId: ids() });

  const result = Notes.movePage(notebook, root.id, target.id, destinationParent.id, 'owner-1', { now: fixedNow });
  assert.deepEqual(result.movedPageIds, [root.id, child.id, grandchild.id]);
  assert.equal(source.pages.some(page => page.id === root.id), false);
  assert.equal(Notes.getPage(notebook, root.id).parentPageId, destinationParent.id);
  assert.equal(Notes.getPage(notebook, child.id).parentPageId, root.id);
  assert.equal(Notes.getPage(notebook, grandchild.id).parentPageId, child.id);
  assert.equal(target.pages.every((page, index) => page.order === index), true);
  assert.equal(source.pages.every((page, index) => page.order === index), true);
});

test('rejects moving a page beneath itself or one of its descendants', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const root = Notes.createPage(notebook, section.id, { title: 'Root' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, section.id, { title: 'Child', parentPageId: root.id }, { now: fixedNow, createId: ids() });
  assert.throws(() => Notes.movePage(notebook, root.id, section.id, child.id, 'owner-1'), /itself or one of its subpages/i);
  assert.equal(Notes.getPage(notebook, root.id).parentPageId, null);
  assert.equal(Notes.getPage(notebook, child.id).parentPageId, root.id);
});

test('refuses to move the only page tree out of a section', () => {
  const notebook = workspace().notebooks[0];
  const source = notebook.sections[0];
  const root = source.pages[0];
  Notes.createPage(notebook, source.id, { title: 'Child', parentPageId: root.id }, { now: fixedNow, createId: ids() });
  const target = Notes.createSection(notebook, { title: 'Destination' }, { now: fixedNow, createId: ids() });
  Notes.createPage(notebook, target.id, { title: 'Destination page' }, { now: fixedNow, createId: ids() });
  assert.throws(() => Notes.movePage(notebook, root.id, target.id, null, 'owner-1'), /section must keep at least one page/i);
  assert.equal(source.pages.length, 2);
});

test('checks access to every page being moved and to the destination parent', () => {
  const notebook = workspace().notebooks[0];
  const source = notebook.sections[0];
  const root = Notes.createPage(notebook, source.id, { title: 'Movable' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, source.id, { title: 'Restricted child', parentPageId: root.id }, { now: fixedNow, createId: ids() });
  const target = Notes.createSection(notebook, { title: 'Destination' }, { now: fixedNow, createId: ids() });
  const parent = Notes.createPage(notebook, target.id, { title: 'Restricted parent' }, { now: fixedNow, createId: ids() });
  Notes.setPermission(notebook, { principalId: 'editor-1', role: 'editor' }, 'owner-1');
  Notes.setPermission(notebook, { principalId: 'editor-1', role: 'viewer', resourceType: 'page', resourceId: child.id }, 'owner-1');
  Notes.setPermission(notebook, { principalId: 'editor-1', role: 'viewer', resourceType: 'page', resourceId: parent.id }, 'owner-1');
  assert.throws(() => Notes.movePage(notebook, root.id, target.id, null, 'editor-1'), /every page in this page tree/i);
  Notes.removePermission(notebook, { principalId: 'editor-1', resourceType: 'page', resourceId: child.id }, 'owner-1');
  assert.throws(() => Notes.movePage(notebook, root.id, target.id, parent.id, 'editor-1'), /selected parent/i);
  assert.throws(() => Notes.movePage(notebook, root.id, target.id, null, 'viewer-unknown'), /permission/i);
});


test('reorders only a page among its siblings and keeps its child pages attached', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const first = Notes.createPage(notebook, section.id, { title: 'First' }, { now: fixedNow, createId: ids() });
  const second = Notes.createPage(notebook, section.id, { title: 'Second' }, { now: fixedNow, createId: ids() });
  const third = Notes.createPage(notebook, section.id, { title: 'Third' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, section.id, { title: 'Child', parentPageId: second.id }, { now: fixedNow, createId: ids() });
  const moved = Notes.movePageSibling(notebook, third.id, 'up', 'owner-1', { now: fixedNow });
  assert.equal(moved.moved, true);
  const roots = section.pages.filter(page => !page.parentPageId).sort((a, b) => a.order - b.order);
  assert.deepEqual(roots.map(page => page.id), [notebook.sections[0].pages[0].id, first.id, third.id, second.id].filter((id,index)=>roots.some(page=>page.id===id)));
  assert.equal(child.parentPageId, second.id);
  assert.equal(Notes.getPage(notebook, child.id).id, child.id);
});

test('page reordering is bounded at the first and last sibling positions', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const siblings = [section.pages[0], ...['A', 'B'].map(title => Notes.createPage(notebook, section.id, { title }, { now: fixedNow, createId: ids() }))];
  assert.equal(Notes.movePageSibling(notebook, siblings[0].id, 'up', 'owner-1', { now: fixedNow }).moved, false);
  assert.equal(Notes.movePageSibling(notebook, siblings[2].id, 'down', 'owner-1', { now: fixedNow }).moved, false);
  assert.throws(() => Notes.movePageSibling(notebook, siblings[0].id, 'sideways', 'owner-1'), /choose move up or move down/i);
});

test('page reordering checks edit access to the selected and adjacent sibling pages', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const first = section.pages[0];
  const second = Notes.createPage(notebook, section.id, { title: 'Second' }, { now: fixedNow, createId: ids() });
  Notes.setPermission(notebook, { principalId: 'editor-2', role: 'editor' }, 'owner-1');
  Notes.setPermission(notebook, { principalId: 'editor-2', role: 'viewer', resourceType: 'page', resourceId: first.id }, 'owner-1');
  assert.throws(() => Notes.movePageSibling(notebook, second.id, 'up', 'editor-2'), /selected page/i);
  assert.throws(() => Notes.movePageSibling(notebook, first.id, 'down', 'viewer-unknown'), /permission/i);
});

test('sets unique, bounded page tags and includes them in the saved page model', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  const tags = Notes.setPageTags(notebook, page.id, ['Meeting', 'Urgent', 'meeting', '  '], 'owner-1');
  assert.deepEqual(tags, ['Meeting', 'Urgent']);
  assert.deepEqual(page.tags, ['Meeting', 'Urgent']);
});

test('rejects invalid or excessive page tags', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  assert.throws(() => Notes.setPageTags(notebook, page.id, 'urgent', 'owner-1'), /must be a list/i);
  assert.throws(() => Notes.setPageTags(notebook, page.id, ['x'.repeat(33)], 'owner-1'), /32 characters/i);
  assert.throws(() => Notes.setPageTags(notebook, page.id, Array.from({ length: 21 }, (_, i) => `tag-${i}`), 'owner-1'), /20 tags/i);
});

test('a viewer cannot change page tags', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.setPermission(notebook, { principalId: 'tag-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.setPageTags(notebook, page.id, ['blocked'], 'tag-viewer'), /permission/i);
});

test('section permissions apply to every page in that section', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const page = section.pages[0];
  Notes.setPermission(notebook, { principalId: 'section-editor', role: 'editor' }, 'owner-1');
  Notes.setPermission(notebook, { principalId: 'section-editor', role: 'viewer', resourceType: 'section', resourceId: section.id }, 'owner-1');
  assert.equal(Notes.getEffectiveRole(notebook, 'section-editor', { type: 'page', id: page.id }), 'viewer');
  assert.equal(Notes.can(notebook, 'section-editor', 'read', { type: 'page', id: page.id }), true);
  assert.equal(Notes.can(notebook, 'section-editor', 'edit', { type: 'page', id: page.id }), false);
});

test('validates notebook structure before imported data is accepted', () => {
  const notebookData = workspace();
  assert.equal(Notes.validateNotesDocument(notebookData), notebookData);
});

test('rejects duplicate notebook structure IDs and unsupported schema versions', () => {
  const duplicate = workspace();
  duplicate.notebooks[0].sections[0].id = duplicate.notebooks[0].id;
  assert.throws(() => Notes.validateNotesDocument(duplicate), /duplicate ID/i);
  const future = workspace();
  future.schemaVersion = 2;
  assert.throws(() => Notes.validateNotesDocument(future), /unsupported Notes schema version/i);
});

test('rejects broken page parent references and cyclic page hierarchies', () => {
  const broken = workspace();
  broken.notebooks[0].sections[0].pages[0].parentPageId = 'missing-parent';
  assert.throws(() => Notes.validateNotesDocument(broken), /parent page/i);

  const cyclic = workspace();
  const notebook = cyclic.notebooks[0], section = notebook.sections[0];
  const parent = Notes.createPage(notebook, section.id, { title: 'Parent' }, { now: fixedNow, createId: ids() });
  const child = Notes.createPage(notebook, section.id, { title: 'Child', parentPageId: parent.id }, { now: fixedNow, createId: ids() });
  parent.parentPageId = child.id;
  assert.throws(() => Notes.validateNotesDocument(cyclic), /cycle/i);
});

test('rejects unsupported permission roles in imported notebooks', () => {
  const document = workspace();
  document.notebooks[0].permissions.push({ principalId: 'bad-user', role: 'administrator' });
  assert.throws(() => Notes.validateNotesDocument(document), /unsupported permission role/i);
});

test('rejects notebook data without an owner', () => {
  const document = workspace();
  document.notebooks[0].permissions = [];
  assert.throws(() => Notes.validateNotesDocument(document), /at least one owner/i);
});

test('creates section groups and assigns new sections to a group', () => {
  const notebook = workspace().notebooks[0];
  const group = Notes.createSectionGroup(notebook, { title: 'Projects' }, { now: fixedNow, createId: ids() });
  const section = Notes.createSection(notebook, { title: 'Website', groupId: group.id }, { now: fixedNow, createId: ids() });
  assert.equal(group.title, 'Projects');
  assert.equal(section.groupId, group.id);
  assert.equal(notebook.sectionGroups[0].id, group.id);
});

test('moves sections between groups and supports ungrouped sections', () => {
  const notebook = workspace().notebooks[0];
  const first = Notes.createSectionGroup(notebook, { title: 'Projects' }, { now: fixedNow, createId: ids() });
  const second = Notes.createSectionGroup(notebook, { title: 'Personal' }, { now: fixedNow, createId: ids() });
  const section = notebook.sections[0];
  Notes.moveSectionToGroup(notebook, section.id, first.id, 'owner-1');
  assert.equal(section.groupId, first.id);
  Notes.moveSectionToGroup(notebook, section.id, second.id, 'owner-1');
  assert.equal(section.groupId, second.id);
  Notes.moveSectionToGroup(notebook, section.id, null, 'owner-1');
  assert.equal(section.groupId, null);
});

test('rejects section assignment to a missing group and disallows a viewer moving sections', () => {
  const notebook = workspace().notebooks[0];
  assert.throws(() => Notes.createSection(notebook, { title: 'Bad', groupId: 'missing-group' }), /group could not be found/i);
  Notes.setPermission(notebook, { principalId: 'section-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.moveSectionToGroup(notebook, notebook.sections[0].id, null, 'section-viewer'), /permission/i);
});

test('adds validated ink strokes to a page when the owner can edit', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  const stroke = Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 0], [0.5, 0.25], [1, 1]] }, 'owner-1');
  assert.equal(stroke.color, '#287fa5');
  assert.equal(page.inkStrokes.length, 1);
  assert.equal(page.inkStrokes[0].points.length, 3);
});

test('stores explicit pen and highlighter ink tools while retaining pen as the default', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  const pen = Notes.addInkStroke(notebook, page.id, {
    color: '#287fa5', width: 2, points: [[0, 0], [1, 1]]
  }, 'owner-1');
  const highlighter = Notes.addInkStroke(notebook, page.id, {
    color: '#fff2a8', width: 12, tool: 'highlighter', points: [[0.1, 0.2], [0.9, 0.2]]
  }, 'owner-1');

  assert.equal(pen.tool, 'pen');
  assert.equal(highlighter.tool, 'highlighter');
  assert.equal(page.inkStrokes.length, 2);
  assert.equal(Notes.validateNotesDocument(document), document);
});

test('rejects unknown drawing tools when creating or importing ink strokes', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  assert.throws(() => Notes.addInkStroke(notebook, page.id, {
    color: '#287fa5', width: 2, tool: 'spray', points: [[0, 0], [1, 1]]
  }, 'owner-1'), /tool/i);

  const imported = workspace();
  imported.notebooks[0].sections[0].pages[0].inkStrokes = [
    { color: '#287fa5', width: 2, tool: 'spray', points: [[0, 0], [1, 1]] }
  ];
  assert.throws(() => Notes.validateNotesDocument(imported), /invalid ink stroke/i);
});

test('accepts legacy imported ink records without an explicit tool as ordinary pens', () => {
  const imported = workspace();
  imported.notebooks[0].sections[0].pages[0].inkStrokes = [
    { color: '#287fa5', width: 2, points: [[0, 0], [1, 1]] }
  ];
  assert.doesNotThrow(() => Notes.validateNotesDocument(imported));
});

test('rejects invalid ink coordinates, colours and excessive points', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  assert.throws(() => Notes.addInkStroke(notebook, page.id, { color: 'red', width: 2, points: [[0, 0], [1, 1]] }, 'owner-1'), /colour/i);
  assert.throws(() => Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 0], [1.1, 1]] }, 'owner-1'), /coordinates/i);
  assert.throws(() => Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 0]] }, 'owner-1'), /at least two points/i);
});

test('viewers cannot add ink to a notebook page', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.setPermission(notebook, { principalId: 'ink-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 0], [1, 1]] }, 'ink-viewer'), /permission/i);
});

test('rejects imported sections with unknown groups and imported pages with unsafe ink data', () => {
  const missingGroup = workspace();
  missingGroup.notebooks[0].sections[0].groupId = 'not-a-group';
  assert.throws(() => Notes.validateNotesDocument(missingGroup), /missing section group/i);

  const invalidInk = workspace();
  invalidInk.notebooks[0].sections[0].pages[0].inkStrokes = [
    { color: 'url(javascript:alert(1))', width: 2, points: [[0, 0], [1, 1]] }
  ];
  assert.throws(() => Notes.validateNotesDocument(invalidInk), /invalid ink stroke/i);
});



test('one ink undo restores the original hand-drawn points before removing a recognised shape', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  const originalPoints = [[0.1, 0.15], [0.35, 0.14], [0.62, 0.16], [0.9, 0.15]];
  const recognisedPoints = [[0.1, 0.15], [0.9, 0.15]];
  const stroke = Notes.addInkStroke(notebook, page.id, {
    color: '#287fa5',
    width: 2,
    tool: 'pen',
    points: recognisedPoints,
    recognition: { type: 'line', originalPoints }
  }, 'owner-1');

  assert.deepEqual(stroke.recognition, { type: 'line', originalPoints });
  assert.equal(Notes.removeLastInkStroke(notebook, page.id, 'owner-1'), true);
  assert.equal(page.inkStrokes.length, 1);
  assert.deepEqual(page.inkStrokes[0].points, originalPoints);
  assert.equal(page.inkStrokes[0].recognition, undefined);
  assert.equal(Notes.removeLastInkStroke(notebook, page.id, 'owner-1'), true);
  assert.equal(page.inkStrokes.length, 0);
});

test('rejects invalid automatic-shape undo data when adding or importing a stroke', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  assert.throws(() => Notes.addInkStroke(notebook, page.id, {
    color: '#287fa5', width: 2, points: [[0, 0], [1, 1]],
    recognition: { type: 'pentagon', originalPoints: [[0, 0], [1, 1]] }
  }, 'owner-1'), /recognition/i);

  const imported = workspace();
  imported.notebooks[0].sections[0].pages[0].inkStrokes = [{
    color: '#287fa5', width: 2, points: [[0, 0], [1, 1]],
    recognition: { type: 'line', originalPoints: [[0, 0], [1.1, 1]] }
  }];
  assert.throws(() => Notes.validateNotesDocument(imported), /invalid ink stroke/i);
});

test('moving recognised ink invalidates the original-shape undo snapshot', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  const stroke = Notes.addInkStroke(notebook, page.id, {
    color: '#287fa5', width: 2, points: [[0.1, 0.1], [0.9, 0.1]],
    recognition: { type: 'line', originalPoints: [[0.1, 0.2], [0.5, 0.21], [0.9, 0.2]] }
  }, 'owner-1');
  Notes.updateInkStrokePoints(notebook, page.id, [{ index: 0, points: [[0.1, 0.3], [0.9, 0.3]] }], 'owner-1');
  assert.equal(stroke.recognition, undefined);
});

test('removes the most recent ink stroke without changing the written note', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  page.content = '<p>Keep this text</p>';
  Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 0], [1, 1]] }, 'owner-1');
  Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 1], [1, 0]] }, 'owner-1');
  assert.equal(Notes.removeLastInkStroke(notebook, page.id, 'owner-1'), true);
  assert.equal(page.inkStrokes.length, 1);
  assert.equal(page.content, '<p>Keep this text</p>');
});

test('clears all page ink only for editors and leaves page content intact', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  page.content = '<p>Keep this text</p>';
  Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 0], [1, 1]] }, 'owner-1');
  Notes.clearInkStrokes(notebook, page.id, 'owner-1');
  assert.deepEqual(page.inkStrokes, []);
  assert.equal(page.content, '<p>Keep this text</p>');
  Notes.setPermission(notebook, { principalId: 'erase-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.removeLastInkStroke(notebook, page.id, 'erase-viewer'), /permission/i);
  assert.throws(() => Notes.clearInkStrokes(notebook, page.id, 'erase-viewer'), /permission/i);
});

test('sets supported section colours for editors and preserves section pages', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  const pageId = section.pages[0].id;
  assert.equal(Notes.setSectionColor(notebook, section.id, '#5d6fcf', 'owner-1'), '#5d6fcf');
  assert.equal(section.color, '#5d6fcf');
  assert.equal(section.pages[0].id, pageId);
});

test('rejects unsupported section colours and viewers cannot change them', () => {
  const notebook = workspace().notebooks[0];
  const section = notebook.sections[0];
  assert.throws(() => Notes.setSectionColor(notebook, section.id, 'red', 'owner-1'), /supported section colour/i);
  Notes.setPermission(notebook, { principalId: 'colour-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.setSectionColor(notebook, section.id, '#5d6fcf', 'colour-viewer'), /permission/i);
});

test('sets supported notebook colours and rejects unsupported choices', () => {
  const notebook = workspace().notebooks[0];
  assert.equal(Notes.setNotebookColor(notebook, '#3c9474', 'owner-1'), '#3c9474');
  assert.equal(notebook.color, '#3c9474');
  assert.throws(() => Notes.setNotebookColor(notebook, 'purple', 'owner-1'), /supported notebook colour/i);
  Notes.setPermission(notebook, { principalId: 'notebook-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.setNotebookColor(notebook, '#5d6fcf', 'notebook-viewer'), /permission/i);
});

test('validates page attachment metadata and permits backup payloads only within the declared size', () => {
  const document = workspace();
  const page = document.notebooks[0].sections[0].pages[0];
  page.attachments = [{
    id: '123e4567-e89b-42d3-a456-426614174000',
    fileName: 'diagram.png',
    mimeType: 'image/png',
    sizeBytes: 1,
    sha256: '2d711642b726b04401627ca9fbac32f5da7e5b4b5a0c4e9a1f2f9b5f7a7f9e3d',
    createdAt: fixedNow()
  }];
  assert.equal(Notes.validateNotesDocument(document), document);
  page.attachments[0].dataBase64 = 'eA==';
  assert.equal(Notes.validateNotesDocument(document), document);
});

test('rejects unsafe filenames, malformed attachment IDs and mismatched backup sizes', () => {
  const unsafeName = workspace();
  unsafeName.notebooks[0].sections[0].pages[0].attachments = [{
    id: '123e4567-e89b-42d3-a456-426614174000',
    fileName: '../secret.txt', mimeType: 'text/plain', sizeBytes: 1,
    sha256: '0'.repeat(64)
  }];
  assert.throws(() => Notes.validateNotesDocument(unsafeName), /attachment metadata/i);

  const unsafeId = workspace();
  unsafeId.notebooks[0].sections[0].pages[0].attachments = [{
    id: '../escape', fileName: 'note.txt', mimeType: 'text/plain', sizeBytes: 1, sha256: '0'.repeat(64)
  }];
  assert.throws(() => Notes.validateNotesDocument(unsafeId), /attachment metadata/i);

  const mismatch = workspace();
  mismatch.notebooks[0].sections[0].pages[0].attachments = [{
    id: '123e4567-e89b-42d3-a456-426614174000',
    fileName: 'note.txt', mimeType: 'text/plain', sizeBytes: 2,
    sha256: '0'.repeat(64), dataBase64: 'eA=='
  }];
  assert.throws(() => Notes.validateNotesDocument(mismatch), /attachment backup size/i);
});

test('saves bounded page versions and restores an earlier revision', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  page.content = 'First draft';
  const first = Notes.createPageVersion(notebook, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  page.content = 'Second draft';
  const second = Notes.createPageVersion(notebook, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  assert.equal(page.versions.length, 2);
  assert.equal(Notes.restorePageVersion(notebook, page.id, first.id, 'owner-1'), true);
  assert.equal(page.content, 'First draft');
  assert.ok(page.versions.some(version => version.id === second.id));
});

test('does not create duplicate page versions and limits history to ten entries', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  page.content = 'Same text';
  const first = Notes.createPageVersion(notebook, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  assert.equal(Notes.createPageVersion(notebook, page.id, 'owner-1', { now: fixedNow, createId: ids() }), null);
  for (let i = 0; i < 12; i++) {
    page.content = `Revision ${i}`;
    Notes.createPageVersion(notebook, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  }
  assert.equal(page.versions.length, 10);
  assert.notEqual(page.versions[0].id, first.id);
});

test('viewers cannot save or restore page versions', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  const version = Notes.createPageVersion(notebook, page.id, 'owner-1', { now: fixedNow, createId: ids() });
  Notes.setPermission(notebook, { principalId: 'history-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.createPageVersion(notebook, page.id, 'history-viewer'), /permission/i);
  assert.throws(() => Notes.restorePageVersion(notebook, page.id, version.id, 'history-viewer'), /permission/i);
});

test('rejects imported page version histories above size or count limits', () => {
  const oversized = workspace();
  oversized.notebooks[0].sections[0].pages[0].versions = [{
    id: '123e4567-e89b-42d3-a456-426614174000',
    title: 'Large',
    content: 'x'.repeat(1024 * 1024 + 1),
    format: 'text',
    tags: [],
    createdAt: fixedNow()
  }];
  assert.throws(() => Notes.validateNotesDocument(oversized), /revision content limit/i);
});

test('Notes service validates page content in a browser context without Node Buffer', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/notes-service.js'), 'utf8');
  let value = 0;
  const createId = () => `123e4567-e89b-42d3-a456-${String(++value).padStart(12, '0')}`;
  const context = {
    module: { exports: {} },
    exports: {},
    window: {},
    Buffer: undefined,
    TextEncoder,
    crypto: { randomUUID: createId }
  };
  context.globalThis = context;
  vm.runInNewContext(source, context, { filename: 'notes-service.js' });
  const service = context.window.BrightdeskNotesService;
  const document = service.createNotesWorkspace({ ownerId: 'browser-owner', createId });
  document.notebooks[0].sections[0].pages[0].content = 'A note with Unicode: café';
  assert.doesNotThrow(() => service.validateNotesDocument(document));
  const revision = service.createPageVersion(document.notebooks[0], document.activePageId, 'browser-owner', {
    createId
  });
  assert.equal(revision.content, 'A note with Unicode: café');
});


test('erases a selected ink stroke while preserving the other strokes and written content', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  page.content = '<p>Keep this text</p>';
  const first = Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 0], [1, 1]] }, 'owner-1');
  const second = Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 1], [1, 0]] }, 'owner-1');
  assert.equal(Notes.removeInkStrokeAt(notebook, page.id, 0, 'owner-1'), true);
  assert.deepEqual(page.inkStrokes, [second]);
  assert.notEqual(page.inkStrokes[0], first);
  assert.equal(page.content, '<p>Keep this text</p>');
});

test('selected ink erasing rejects invalid indexes and does not change the drawing', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 0], [1, 1]] }, 'owner-1');
  assert.equal(Notes.removeInkStrokeAt(notebook, page.id, -1, 'owner-1'), false);
  assert.equal(Notes.removeInkStrokeAt(notebook, page.id, 1, 'owner-1'), false);
  assert.equal(page.inkStrokes.length, 1);
});


test('updates selected ink stroke points atomically for page editors', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  const first = Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0.1, 0.1], [0.2, 0.2]] }, 'owner-1');
  const second = Notes.addInkStroke(notebook, page.id, { color: '#111111', width: 4, points: [[0.4, 0.4], [0.5, 0.5]] }, 'owner-1');

  const changed = Notes.updateInkStrokePoints(notebook, page.id, [
    { index: 0, points: [[0.2, 0.2], [0.3, 0.3]] },
    { index: 1, points: [[0.5, 0.5], [0.6, 0.6]] }
  ], 'owner-1');

  assert.equal(changed, 2);
  assert.deepEqual(page.inkStrokes[0].points, [[0.2, 0.2], [0.3, 0.3]]);
  assert.deepEqual(page.inkStrokes[1].points, [[0.5, 0.5], [0.6, 0.6]]);
  assert.equal(page.inkStrokes[0].color, first.color);
  assert.equal(page.inkStrokes[1].width, second.width);
  assert.doesNotThrow(() => Notes.validateNotesDocument(document));
});

test('rejects invalid multi-stroke updates without partially changing ink', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0.1, 0.1], [0.2, 0.2]] }, 'owner-1');
  const original = structuredClone(page.inkStrokes);

  assert.throws(() => Notes.updateInkStrokePoints(notebook, page.id, [
    { index: 0, points: [[0.3, 0.3], [0.4, 0.4]] },
    { index: 4, points: [[0.5, 0.5], [0.6, 0.6]] }
  ], 'owner-1'), /invalid stroke index/i);
  assert.throws(() => Notes.updateInkStrokePoints(notebook, page.id, [
    { index: 0, points: [[0.3, 0.3], [1.1, 0.4]] }
  ], 'owner-1'), /coordinates/i);
  assert.deepEqual(page.inkStrokes, original);
});

test('viewers cannot move selected ink strokes', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0.1, 0.1], [0.2, 0.2]] }, 'owner-1');
  Notes.setPermission(notebook, { principalId: 'move-viewer', role: 'viewer' }, 'owner-1');

  assert.throws(() => Notes.updateInkStrokePoints(notebook, page.id, [
    { index: 0, points: [[0.2, 0.2], [0.3, 0.3]] }
  ], 'move-viewer'), /permission/i);
  assert.deepEqual(page.inkStrokes[0].points, [[0.1, 0.1], [0.2, 0.2]]);
});

test('viewers cannot erase a selected ink stroke', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.addInkStroke(notebook, page.id, { color: '#287fa5', width: 2, points: [[0, 0], [1, 1]] }, 'owner-1');
  Notes.setPermission(notebook, { principalId: 'stroke-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.removeInkStrokeAt(notebook, page.id, 0, 'stroke-viewer'), /permission/i);
  assert.equal(page.inkStrokes.length, 1);
});


test('creates, validates, updates and clears a local page reminder', () => {
  const document = workspace(), notebook = document.notebooks[0], page = document.notebooks[0].sections[0].pages[0];
  assert.equal(page.reminderAt, null);
  const reminderAt = '2026-12-13T03:30:00.000Z';
  assert.equal(Notes.setPageReminder(notebook, page.id, reminderAt, 'owner-1', { now: fixedNow }), reminderAt);
  assert.equal(page.reminderAt, reminderAt);
  assert.doesNotThrow(() => Notes.validateNotesDocument(document));
  assert.equal(Notes.setPageReminder(notebook, page.id, null, 'owner-1', { now: fixedNow }), null);
  assert.equal(page.reminderAt, null);
  assert.doesNotThrow(() => Notes.validateNotesDocument(document));
});

test('rejects invalid page reminder dates and times in updates and imported notebooks', () => {
  const document = workspace(), notebook = document.notebooks[0], page = document.notebooks[0].sections[0].pages[0];
  assert.throws(() => Notes.setPageReminder(notebook, page.id, 'tomorrow', 'owner-1'), /reminder date and time/i);
  page.reminderAt = '2026-02-30T10:00:00.000Z';
  assert.throws(() => Notes.validateNotesDocument(document), /reminder date and time/i);
});

test('viewers cannot set or clear page reminders', () => {
  const document = workspace(), notebook = document.notebooks[0], page = document.notebooks[0].sections[0].pages[0];
  Notes.setPermission(notebook, { principalId: 'reminder-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.setPageReminder(notebook, page.id, '2026-12-13T03:30:00.000Z', 'reminder-viewer'), /permission/i);
  assert.throws(() => Notes.setPageReminder(notebook, page.id, null, 'reminder-viewer'), /permission/i);
  assert.equal(page.reminderAt, null);
});


test('creates pages with a white background and allows the owner to choose a preset', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];

  assert.equal(page.backgroundColor, '#ffffff');
  assert.equal(Notes.setPageBackground(notebook, page.id, '#fff8e8', 'owner-1', { now: fixedNow }), '#fff8e8');
  assert.equal(page.backgroundColor, '#fff8e8');
  assert.doesNotThrow(() => Notes.validateNotesDocument(document));
});

test('rejects unsupported page background colours in updates and imported notebooks', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];

  assert.throws(() => Notes.setPageBackground(notebook, page.id, 'url(https://example.com)', 'owner-1'), /supported page background/i);
  page.backgroundColor = 'red; background-image:url(javascript:alert(1))';
  assert.throws(() => Notes.validateNotesDocument(document), /unsupported page background/i);
});

test('viewers cannot change a page background', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.setPermission(notebook, { principalId: 'background-viewer', role: 'viewer' }, 'owner-1');

  assert.throws(() => Notes.setPageBackground(notebook, page.id, '#edf6ff', 'background-viewer'), /permission/i);
  assert.equal(page.backgroundColor, '#ffffff');
});

test('new pages default to plain paper and can select each supported dotted grid', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];

  assert.equal(page.backgroundPattern, 'none');
  for (const pattern of ['dots-small', 'dots-medium', 'dots-large', 'dots-triangle']) {
    assert.equal(Notes.setPageBackgroundPattern(notebook, page.id, pattern, 'owner-1', { now: fixedNow }), pattern);
    assert.equal(page.backgroundPattern, pattern);
    assert.doesNotThrow(() => Notes.validateNotesDocument(document));
  }
});

test('rejects unsupported page paper patterns in updates and imported notebooks', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];

  assert.throws(() => Notes.setPageBackgroundPattern(notebook, page.id, 'url(https://example.com)', 'owner-1'), /supported page background pattern/i);
  assert.throws(
    () => Notes.createPage(notebook, notebook.sections[0].id, { title: 'Invalid pattern', backgroundPattern: 'url(https://example.com)' }, { now: fixedNow, createId: ids() }),
    /supported page background pattern/i
  );
  page.backgroundPattern = 'url(javascript:alert(1))';
  assert.throws(() => Notes.validateNotesDocument(document), /unsupported page background pattern/i);
});

test('viewers cannot change a page paper pattern', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.setPermission(notebook, { principalId: 'pattern-viewer', role: 'viewer' }, 'owner-1');

  assert.throws(() => Notes.setPageBackgroundPattern(notebook, page.id, 'dots-medium', 'pattern-viewer'), /permission/i);
  assert.equal(page.backgroundPattern, 'none');
});

test('reorders notebooks without changing their identities or content and checks both notebook permissions', () => {
  const data = workspace();
  const first = data.notebooks[0];
  const second = Notes.createNotesWorkspace({ ownerId: 'owner-1', now: fixedNow, createId: ids() }).notebooks[0];
  const third = Notes.createNotesWorkspace({ ownerId: 'owner-1', now: fixedNow, createId: ids() }).notebooks[0];
  data.notebooks.push(second, third);
  const keptPageId = second.sections[0].pages[0].id;

  const moved = Notes.moveNotebook(data, third.id, 'up', 'owner-1', { now: fixedNow });
  assert.equal(moved.moved, true);
  assert.deepEqual(data.notebooks.map(item => item.id), [first.id, third.id, second.id]);
  assert.equal(Notes.getPage(second, keptPageId).id, keptPageId);
  assert.equal(Notes.moveNotebook(data, first.id, 'up', 'owner-1', { now: fixedNow }).moved, false);

  Notes.setPermission(first, { principalId: 'notebook-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.moveNotebook(data, first.id, 'down', 'notebook-viewer'), /permission/i);
});

test('reorders sections within a notebook and preserves their pages and group assignments', () => {
  const notebook = workspace().notebooks[0];
  const first = notebook.sections[0];
  const group = Notes.createSectionGroup(notebook, { title: 'Research' }, { now: fixedNow, createId: ids() });
  const second = Notes.createSection(notebook, { title: 'Second', groupId: group.id }, { now: fixedNow, createId: ids() });
  const third = Notes.createSection(notebook, { title: 'Third' }, { now: fixedNow, createId: ids() });
  const keptPage = Notes.createPage(notebook, third.id, { title: 'Keep this page' }, { now: fixedNow, createId: ids() });

  const moved = Notes.moveSectionSibling(notebook, third.id, 'up', 'owner-1', { now: fixedNow });
  assert.equal(moved.moved, true);
  assert.deepEqual(notebook.sections.map(section => section.id), [first.id, third.id, second.id]);
  assert.deepEqual(notebook.sections.map(section => section.order), [0, 1, 2]);
  assert.equal(second.groupId, group.id);
  assert.equal(Notes.getPage(notebook, keptPage.id).id, keptPage.id);
  assert.equal(Notes.moveSectionSibling(notebook, first.id, 'up', 'owner-1', { now: fixedNow }).moved, false);

  Notes.setPermission(notebook, { principalId: 'section-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.moveSectionSibling(notebook, third.id, 'down', 'section-viewer'), /permission/i);
});

test('moves a section between notebooks only for both owners and preserves content and destination group', () => {
  const data = workspace();
  const source = data.notebooks[0];
  const target = Notes.createNotesWorkspace({ ownerId: 'owner-1', now: fixedNow, createId: ids() }).notebooks[0];
  data.notebooks.push(target);
  const sourceGroup = Notes.createSectionGroup(source, { title: 'Old group' }, { now: fixedNow, createId: ids() });
  const moving = Notes.createSection(source, { title: 'Research', groupId: sourceGroup.id }, { now: fixedNow, createId: ids() });
  const page = Notes.createPage(source, moving.id, { title: 'Research notes', content: '<p>Keep this content</p>' }, { now: fixedNow, createId: ids() });
  Notes.setPermission(source, { principalId: 'research-editor', role: 'editor' }, 'owner-1');
  Notes.setPermission(source, { principalId: 'research-editor', role: 'viewer', resourceType: 'section', resourceId: moving.id }, 'owner-1');
  Notes.setPermission(target, { principalId: 'research-editor', role: 'editor' }, 'owner-1');
  const targetGroup = Notes.createSectionGroup(target, { title: 'Imported research' }, { now: fixedNow, createId: ids() });
  data.activeNotebookId = source.id;
  data.activeSectionId = moving.id;
  data.activePageId = page.id;

  const result = Notes.moveSectionToNotebook(data, source.id, moving.id, target.id, 'owner-1', {
    targetGroupId: targetGroup.id,
    now: fixedNow
  });
  assert.equal(result.section, moving);
  assert.equal(source.sections.some(section => section.id === moving.id), false);
  assert.deepEqual(target.sections.map(section => section.id), [target.sections[0].id, moving.id]);
  assert.equal(moving.groupId, targetGroup.id);
  assert.equal(Notes.getPage(target, page.id), page);
  assert.equal(page.content, '<p>Keep this content</p>');
  assert.equal(Notes.getEffectiveRole(target, 'research-editor', { type: 'page', id: page.id }), 'viewer');
  assert.equal(data.activeNotebookId, target.id);
  assert.equal(data.activeSectionId, moving.id);
  assert.equal(data.activePageId, page.id);
  assert.equal(Notes.validateNotesDocument(data), data);
});

test('rejects cross-notebook section moves that would lose direct permissions or empty the source notebook', () => {
  const data = workspace();
  const source = data.notebooks[0];
  const target = Notes.createNotesWorkspace({ ownerId: 'owner-1', now: fixedNow, createId: ids() }).notebooks[0];
  data.notebooks.push(target);
  const moving = Notes.createSection(source, { title: 'Restricted section' }, { now: fixedNow, createId: ids() });
  Notes.setPermission(source, { principalId: 'restricted-reader', role: 'viewer' }, 'owner-1');
  Notes.setPermission(source, { principalId: 'restricted-reader', role: 'viewer', resourceType: 'section', resourceId: moving.id }, 'owner-1');

  assert.throws(() => Notes.moveSectionToNotebook(data, source.id, moving.id, target.id, 'owner-1'), /grant matching notebook access/i);
  assert.equal(source.sections.some(section => section.id === moving.id), true);
  assert.equal(source.sections.length, 2);

  const singleData = workspace();
  const singleSource = singleData.notebooks[0];
  const secondTarget = Notes.createNotesWorkspace({ ownerId: 'owner-1', now: fixedNow, createId: ids() }).notebooks[0];
  singleData.notebooks.push(secondTarget);
  assert.throws(() => Notes.moveSectionToNotebook(
    singleData, singleSource.id, singleSource.sections[0].id, secondTarget.id, 'owner-1'
  ), /at least one section/i);
  assert.equal(singleSource.sections.length, 1);
});

test('cross-notebook section moves require an owner of both notebooks and a valid target group', () => {
  const data = workspace();
  const source = data.notebooks[0];
  const target = Notes.createNotesWorkspace({ ownerId: 'owner-1', now: fixedNow, createId: ids() }).notebooks[0];
  data.notebooks.push(target);
  const moving = Notes.createSection(source, { title: 'Move me' }, { now: fixedNow, createId: ids() });
  Notes.setPermission(source, { principalId: 'editor', role: 'editor' }, 'owner-1');
  Notes.setPermission(target, { principalId: 'editor', role: 'editor' }, 'owner-1');

  assert.throws(() => Notes.moveSectionToNotebook(data, source.id, moving.id, target.id, 'editor'), /only an owner/i);
  assert.throws(() => Notes.moveSectionToNotebook(data, source.id, moving.id, target.id, 'owner-1', { targetGroupId: 'missing-group' }), /group could not be found/i);
  assert.equal(source.sections.some(section => section.id === moving.id), true);
  assert.equal(target.sections.some(section => section.id === moving.id), false);
});

test('rejects a cross-notebook section move when a source member role would change', () => {
  const data = workspace();
  const source = data.notebooks[0];
  const target = Notes.createNotesWorkspace({ ownerId: 'owner-1', now: fixedNow, createId: ids() }).notebooks[0];
  data.notebooks.push(target);
  const moving = Notes.createSection(source, { title: 'Role-sensitive section' }, { now: fixedNow, createId: ids() });
  Notes.setPermission(source, { principalId: 'source-editor', role: 'editor' }, 'owner-1');
  Notes.setPermission(target, { principalId: 'source-editor', role: 'viewer' }, 'owner-1');

  assert.throws(
    () => Notes.moveSectionToNotebook(data, source.id, moving.id, target.id, 'owner-1'),
    /would change.*editor.*viewer/i
  );
  assert.equal(source.sections.some(section => section.id === moving.id), true);
  assert.equal(target.sections.some(section => section.id === moving.id), false);
});


test('pins and unpins a page, keeping when it was pinned', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  assert.equal(page.pinnedAt, null);
  assert.equal(Notes.setPagePinned(notebook, page.id, true, 'owner-1', { now: fixedNow }), fixedNow());
  assert.equal(page.pinnedAt, fixedNow());
  assert.equal(page.updatedAt, fixedNow());
  assert.equal(Notes.setPagePinned(notebook, page.id, false, 'owner-1', { now: fixedNow }), null);
  assert.equal(page.pinnedAt, null);
});

test('a pin needs a real page, a true or false choice and permission to edit', () => {
  const notebook = workspace().notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.setPermission(notebook, { principalId: 'pin-viewer', role: 'viewer' }, 'owner-1');
  assert.throws(() => Notes.setPagePinned(notebook, page.id, 'yes', 'owner-1'), /true or false/);
  assert.throws(() => Notes.setPagePinned(notebook, 'no-such-page', true, 'owner-1'), /could not be found/);
  assert.throws(() => Notes.setPagePinned(notebook, page.id, true, 'pin-viewer'), /permission/);
  assert.equal(page.pinnedAt, null);
});

test('saved notebooks from before pinning still open, and a broken pin time is refused', () => {
  const document = workspace();
  const page = document.notebooks[0].sections[0].pages[0];
  delete page.pinnedAt;
  assert.equal(Notes.validateNotesDocument(document), document);
  page.pinnedAt = 'yesterday';
  assert.throws(() => Notes.validateNotesDocument(document), /pinned date/);
});
