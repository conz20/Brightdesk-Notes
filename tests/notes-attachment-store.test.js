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


test('previews only verified raster images and derives MIME type from the filename', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-image-preview-'));
  try {
    const source = path.join(directory, 'diagram.png');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM5sAAAAASUVORK5CYII=', 'base64');
    await fs.writeFile(source, png);
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const metadata = await store.addFile(source);

    const preview = await store.readImagePreview(metadata);
    assert.equal(preview.mimeType, 'image/png');
    assert.equal(preview.sizeBytes, png.length);
    assert.equal(Buffer.from(preview.dataBase64, 'base64').compare(png), 0);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects SVG, unsupported extensions and image files with mismatched signatures', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-image-preview-invalid-'));
  try {
    const svgPath = path.join(directory, 'picture.svg');
    const fakePngPath = path.join(directory, 'picture.png');
    await fs.writeFile(svgPath, '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    await fs.writeFile(fakePngPath, 'This is not a PNG image.');
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const svg = await store.addFile(svgPath);
    const fakePng = await store.addFile(fakePngPath);

    await assert.rejects(store.readImagePreview(svg), /PNG, JPEG, GIF and WebP/i);
    await assert.rejects(store.readImagePreview(fakePng), /image signature/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects image previews when stored bytes no longer match the attachment checksum', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-image-preview-integrity-'));
  try {
    const source = path.join(directory, 'picture.png');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM5sAAAAASUVORK5CYII=', 'base64');
    await fs.writeFile(source, png);
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const metadata = await store.addFile(source);
    const storedPath = await store.resolvePath(metadata);
    await fs.writeFile(storedPath, Buffer.from('changed bytes'));

    await assert.rejects(store.readImagePreview(metadata), /integrity check/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('imports raw Joplin resource bytes into the trusted local attachment store', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-joplin-resource-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const data = Buffer.from([0, 1, 2, 3, 4, 255]);
    const metadata = await store.importBytes('diagram.bin', data);
    assert.equal(metadata.fileName, 'diagram.bin');
    assert.equal(metadata.sizeBytes, data.length);
    assert.match(metadata.sha256, /^[a-f0-9]{64}$/);
    assert.deepEqual(await fs.readFile(await store.resolvePath(metadata)), data);
    assert.equal(await store.exportBase64(metadata), data.toString('base64'));
    assert.equal(await store.removeFile(metadata), true);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects invalid names and oversized raw imported attachment bytes', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-joplin-resource-invalid-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored'), maxAttachmentBytes: 32 });
    await assert.rejects(store.importBytes('../escape.txt', Buffer.from('safe')), /invalid attachment filename/i);
    await assert.rejects(store.importBytes('large.txt', Buffer.alloc(33)), /10 MB attachment limit/i);
    await assert.rejects(store.importBytes('bad.txt', 'not bytes'), /imported attachment data is invalid/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
