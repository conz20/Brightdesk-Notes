'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/notes-service.js');
const { forEachProjectNoteAttachment } = require('../src/notes-project-attachments.js');

const me = 'local-owner';

function sample() {
  const workspace = service.createNotesWorkspace({
    ownerId: me,
    notebookTitle: 'Garden',
    pageTitle: 'Welcome'
  });
  const [notebook] = workspace.notebooks;
  const section = service.createSection(notebook, { title: 'Seeds' });
  const beans = service.createPage(notebook, section.id, { title: 'Beans' });
  service.createPage(notebook, section.id, {
    title: 'Climbing beans',
    parentPageId: beans.id
  });
  service.createPage(notebook, section.id, { title: 'Garlic' });
  return { workspace, notebook, section };
}

function withSecondNotebook() {
  const { workspace, notebook } = sample();
  const [other] = service.createNotesWorkspace({
    ownerId: me,
    notebookTitle: 'Kitchen'
  }).notebooks;
  workspace.notebooks.push(other);
  return { workspace, notebook, other };
}

test('a deleted section leaves the notebook and its pages wait in the recycle bin', () => {
  const { workspace, notebook, section } = sample();
  const result = service.recycleSection(notebook, section.id, me);
  assert.equal(result.pageCount, 3);
  assert.deepEqual(
    notebook.sections.map(item => item.title),
    ['General']
  );
  assert.deepEqual(
    service
      .listRecycledPages(notebook)
      .map(item => [item.title, item.originalSectionTitle, item.pageCount])
      .sort(),
    [
      ['Beans', 'Seeds', 2],
      ['Garlic', 'Seeds', 1]
    ]
  );
  assert.doesNotThrow(() => service.validateNotesDocument(workspace));
});

test('restoring a page brings its deleted section back once', () => {
  const { workspace, notebook, section } = sample();
  service.recycleSection(notebook, section.id, me);
  for (const entry of service.listRecycledPages(notebook)) service.restoreRecycledPage(notebook, entry.id, me);
  const seeds = notebook.sections.filter(item => item.title === 'Seeds');
  assert.equal(seeds.length, 1);
  assert.equal(seeds[0].id, section.id);
  assert.equal(seeds[0].pages.length, 3);
  assert.equal(seeds[0].pages.find(page => page.title === 'Climbing beans').parentPageId, seeds[0].pages.find(page => page.title === 'Beans').id);
  assert.doesNotThrow(() => service.validateNotesDocument(workspace));
});

test('the only section of a notebook cannot be deleted', () => {
  const { notebook, section } = sample();
  service.recycleSection(notebook, section.id, me);
  assert.throws(() => service.recycleSection(notebook, notebook.sections[0].id, me), /at least one section/);
});

test('a section is kept whole when the recycle bin has no room for it', () => {
  const { notebook, section } = sample();
  notebook.recycleBin = Array.from({ length: 499 }, (_, index) => ({
    id: `old-${index}`,
    kind: 'page'
  }));
  assert.throws(() => service.recycleSection(notebook, section.id, me), /recycle bin/i);
  assert.equal(section.pages.length, 3);
  assert.equal(notebook.recycleBin.length, 499);
});

test('someone who may only read cannot delete a section or a notebook', () => {
  const { workspace, notebook } = withSecondNotebook();
  service.setPermission(notebook, { principalId: 'guest', role: 'viewer', resourceType: 'notebook' }, me);
  assert.throws(() => service.recycleSection(notebook, notebook.sections[1].id, 'guest'), /permission/i);
  assert.throws(() => service.recycleNotebook(workspace, notebook.id, 'guest'), /owner|permission/i);
});

test('a deleted notebook can be restored just as it was', () => {
  const { workspace, notebook } = withSecondNotebook();
  const before = JSON.stringify(notebook);
  service.recycleNotebook(workspace, notebook.id, me, {
    now: () => '2026-12-19T02:00:00.000Z'
  });
  assert.deepEqual(
    workspace.notebooks.map(item => item.title),
    ['Kitchen']
  );
  assert.deepEqual(
    service.listRecycledNotebooks(workspace).map(item => [item.id, item.title, item.pageCount, item.deletedAt]),
    [[notebook.id, 'Garden', 4, '2026-12-19T02:00:00.000Z']]
  );
  assert.doesNotThrow(() => service.validateNotesDocument(workspace));
  service.restoreRecycledNotebook(workspace, notebook.id, me);
  assert.equal(JSON.stringify(workspace.notebooks.at(-1)), before);
  assert.deepEqual(service.listRecycledNotebooks(workspace), []);
});

test('the only notebook cannot be deleted', () => {
  const { workspace, notebook } = sample();
  assert.throws(() => service.recycleNotebook(workspace, notebook.id, me), /at least one notebook/);
});

test('deleting a notebook for good hands back its files so they can be removed', () => {
  const { workspace, notebook } = withSecondNotebook();
  const file = { id: 'a' };
  notebook.sections[0].pages[0].attachments = [file];
  service.recycleNotebook(workspace, notebook.id, me);
  const removed = service.permanentlyDeleteRecycledNotebook(workspace, notebook.id, me);
  assert.deepEqual(removed.attachments, [file]);
  assert.deepEqual(service.listRecycledNotebooks(workspace), []);
});

test('files in a deleted notebook are still counted as in use', () => {
  const { workspace, notebook } = withSecondNotebook();
  notebook.sections[0].pages[0].attachments = [{ id: 'photo' }];
  service.recycleNotebook(workspace, notebook.id, me);
  const seen = [];
  forEachProjectNoteAttachment({ docs: { notes: workspace } }, attachment => seen.push(attachment.id));
  assert.deepEqual(seen, ['photo']);
});

test('a damaged list of deleted notebooks is refused', () => {
  const { workspace } = sample();
  assert.throws(() => service.validateNotesDocument({ ...workspace, deletedNotebooks: 'none' }), /deleted notebook/i);
  assert.throws(
    () =>
      service.validateNotesDocument({
        ...workspace,
        deletedNotebooks: [{ deletedAt: 'soon' }]
      }),
    /deleted notebook/i
  );
});
