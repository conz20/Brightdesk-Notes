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


test('reorders notebooks while preserving the active selection and valid notebook data', () => {
  const document = workspace();
  const first = document.notebooks[0];
  const second = Notes.createNotesWorkspace({ ownerId: 'owner-1', notebookTitle: 'Second', now: fixedNow, createId: ids() }).notebooks[0];
  const third = Notes.createNotesWorkspace({ ownerId: 'owner-1', notebookTitle: 'Third', now: fixedNow, createId: ids() }).notebooks[0];
  document.notebooks.push(second, third);
  document.activeNotebookId = second.id;

  const result = Notes.reorderNotebook(document, third.id, 0, 'owner-1', { now: fixedNow });

  assert.equal(result.moved, true);
  assert.deepEqual(document.notebooks.map(item => item.id), [third.id, first.id, second.id]);
  assert.equal(document.activeNotebookId, second.id);
  assert.equal(third.updatedAt, fixedNow());
  assert.doesNotThrow(() => Notes.validateNotesDocument(document));
});

test('notebook ordering rejects inaccessible notebooks without partially changing the order', () => {
  const document = workspace();
  const first = document.notebooks[0];
  const restricted = Notes.createNotesWorkspace({ ownerId: 'another-owner', notebookTitle: 'Restricted', now: fixedNow, createId: ids() }).notebooks[0];
  const third = Notes.createNotesWorkspace({ ownerId: 'owner-1', notebookTitle: 'Third', now: fixedNow, createId: ids() }).notebooks[0];
  document.notebooks.push(restricted, third);
  const original = document.notebooks.slice();

  assert.throws(() => Notes.reorderNotebook(document, third.id, 0, 'owner-1', { now: fixedNow }), /permission/i);
  assert.deepEqual(document.notebooks, original);
});

test('notebook ordering rejects invalid indexes and leaves the workspace unchanged', () => {
  const document = workspace();
  const second = Notes.createNotesWorkspace({ ownerId: 'owner-1', notebookTitle: 'Second', now: fixedNow, createId: ids() }).notebooks[0];
  document.notebooks.push(second);
  const original = document.notebooks.slice();

  assert.throws(() => Notes.reorderNotebook(document, second.id, -1, 'owner-1'), /valid notebook position/i);
  assert.throws(() => Notes.reorderNotebook(document, second.id, 2, 'owner-1'), /valid notebook position/i);
  assert.deepEqual(document.notebooks, original);
});

test('reorders sections and normalises section order without losing section contents', () => {
  const document = workspace();
  const notebook = document.notebooks[0];
  const first = notebook.sections[0];
  const second = Notes.createSection(notebook, { title: 'Second' }, { now: fixedNow, createId: ids() });
  const third = Notes.createSection(notebook, { title: 'Third' }, { now: fixedNow, createId: ids() });
  const firstPageId = first.pages[0].id;
  const secondPage = Notes.createPage(notebook, second.id, { title: 'Second page' }, { now: fixedNow, createId: ids() });
  const thirdPage = Notes.createPage(notebook, third.id, { title: 'Third page' }, { now: fixedNow, createId: ids() });

  const result = Notes.reorderSection(notebook, third.id, 0, 'owner-1', { now: fixedNow });

  assert.equal(result.moved, true);
  assert.deepEqual(notebook.sections.map(item => item.id), [third.id, first.id, second.id]);
  assert.deepEqual(notebook.sections.map(item => item.order), [0, 1, 2]);
  assert.equal(Notes.getPage(notebook, firstPageId).title, 'Quick note');
  assert.equal(Notes.getPage(notebook, secondPage.id).title, 'Second page');
  assert.equal(Notes.getPage(notebook, thirdPage.id).title, 'Third page');
  assert.equal(notebook.updatedAt, fixedNow());
  assert.doesNotThrow(() => Notes.validateNotesDocument(document));
});

test('section ordering cannot cross a section the actor may only view', () => {
  const notebook = workspace().notebooks[0];
  const first = notebook.sections[0];
  const second = Notes.createSection(notebook, { title: 'Restricted section' }, { now: fixedNow, createId: ids() });
  const third = Notes.createSection(notebook, { title: 'Third section' }, { now: fixedNow, createId: ids() });
  Notes.setPermission(notebook, {
    principalId: 'owner-1', role: 'viewer', resourceType: 'section', resourceId: second.id
  }, 'owner-1');
  const original = notebook.sections.slice();

  assert.throws(() => Notes.reorderSection(notebook, third.id, 0, 'owner-1', { now: fixedNow }), /permission/i);
  assert.deepEqual(notebook.sections, original);
  assert.equal(notebook.sections[0].id, first.id);
});

test('section ordering rejects invalid indexes and returns a no-op at the current position', () => {
  const notebook = workspace().notebooks[0];
  const first = notebook.sections[0];
  const second = Notes.createSection(notebook, { title: 'Second' }, { now: fixedNow, createId: ids() });

  const unchanged = Notes.reorderSection(notebook, first.id, 0, 'owner-1', { now: fixedNow });
  assert.equal(unchanged.moved, false);
  assert.throws(() => Notes.reorderSection(notebook, second.id, -1, 'owner-1'), /valid section position/i);
  assert.throws(() => Notes.reorderSection(notebook, second.id, 2, 'owner-1'), /valid section position/i);
  assert.deepEqual(notebook.sections.map(item => item.id), [first.id, second.id]);
});
