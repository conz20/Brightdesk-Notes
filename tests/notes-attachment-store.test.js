'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createNotesAttachmentStore } = require('../src/notes-attachment-store');

test('stores, verifies, exports, restores and removes a local attachment', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-attachments-'));
  const root = path.join(directory, 'stored');
  const source = path.join(directory, 'meeting.txt');
  try {
    await fs.writeFile(source, 'Keep this attachment with the notebook.', 'utf8');
    const store = createNotesAttachmentStore({ baseDirectory: root });
    const metadata = await store.addFile(source);
    assert.equal(metadata.fileName, 'meeting.txt');
    assert.equal(metadata.sizeBytes, Buffer.byteLength('Keep this attachment with the notebook.'));
    assert.match(metadata.sha256, /^[a-f0-9]{64}$/);
    const exported = await store.exportBase64(metadata);
    assert.equal(Buffer.from(exported, 'base64').toString('utf8'), 'Keep this attachment with the notebook.');
    const restored = await store.importBase64(metadata, exported);
    assert.notEqual(restored.id, metadata.id);
    assert.equal(await fs.readFile(await store.resolvePath(restored), 'utf8'), 'Keep this attachment with the notebook.');
    assert.equal(await store.removeFile(restored), true);
    await assert.rejects(store.resolvePath(restored));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects oversized source files before copying', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-attachments-large-'));
  try {
    const source = path.join(directory, 'large.bin');
    await fs.writeFile(source, Buffer.alloc(1024));
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored'), maxAttachmentBytes: 512 });
    await assert.rejects(store.addFile(source), /10 MB attachment limit|attachment size limit/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects invalid attachment IDs, filenames, base64 data and checksum mismatches', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-attachments-invalid-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    await assert.rejects(store.resolvePath({ id: '../escape', fileName: 'bad.txt' }), /invalid attachment ID/i);
    await assert.rejects(store.resolvePath({ id: '12345678-1234-4234-8234-123456789012', fileName: '../../bad.txt' }), /invalid attachment filename/i);
    await assert.rejects(store.importBase64({ fileName: 'bad.txt', sizeBytes: 1, sha256: '0'.repeat(64) }, '%%%'), /base64/i);
    await assert.rejects(store.importBase64({ fileName: 'bad.txt', sizeBytes: 1, sha256: '0'.repeat(64) }, Buffer.from('x').toString('base64')), /checksum/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
