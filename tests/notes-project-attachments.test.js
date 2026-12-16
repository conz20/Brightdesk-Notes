'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { forEachProjectNoteAttachment } = require('../src/notes-project-attachments');

function attachment(id) {
  return { id, fileName: `${id}.txt`, sizeBytes: 1, sha256: 'a'.repeat(64) };
}

test('visits active and recycled page attachments for complete project backups', () => {
  const activeAttachment = attachment('active-file');
  const recycledAttachment = attachment('recycled-file');
  const project = {
    docs: { notes: { notebooks: [{
      sections: [{ pages: [{ id: 'active-page', attachments: [activeAttachment] }] }],
      recycleBin: [{ kind: 'page', pages: [{ id: 'recycled-page', attachments: [recycledAttachment] }] }]
    }] } }
  };
  const visited = [];
  forEachProjectNoteAttachment(project, (file, page, notebook, location) => {
    visited.push({ file, page, notebook, location });
  });
  assert.deepEqual(visited.map(item => item.file.id), ['active-file', 'recycled-file']);
  assert.equal(visited[1].location, 'recycle-bin');
  assert.equal(visited[1].page.id, 'recycled-page');
});

test('visits every attachment in every nested page tree stored in the recycle bin', () => {
  const first = attachment('recycled-root');
  const second = attachment('recycled-child');
  const project = {
    docs: { notes: { notebooks: [{
      sections: [],
      recycleBin: [{ kind: 'page', pages: [
        { id: 'root', attachments: [first] },
        { id: 'child', parentPageId: 'root', attachments: [second] }
      ] }]
    }] } }
  };
  const ids = [];
  forEachProjectNoteAttachment(project, item => ids.push(item.id));
  assert.deepEqual(ids, ['recycled-root', 'recycled-child']);
});

test('rejects duplicate attachment IDs across active and recycled pages', () => {
  const shared = attachment('duplicate-file');
  const project = {
    docs: { notes: { notebooks: [{
      sections: [{ pages: [{ id: 'active', attachments: [shared] }] }],
      recycleBin: [{ kind: 'page', pages: [{ id: 'recycled', attachments: [shared] }] }]
    }] } }
  };
  assert.throws(() => forEachProjectNoteAttachment(project, () => {}), /duplicate Notes attachment ID/i);
});
