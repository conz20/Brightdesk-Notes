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


test('reads verified local UTF-8 text attachments for notebook search', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-text-search-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const original = '\uFEFFPlan for tomorrow\nReview the launch checklist.\u0000';
    const metadata = await store.importBytes('meeting-notes.md', Buffer.from(original, 'utf8'));

    const result = await store.readTextForSearch(metadata);
    assert.equal(result.fileName, 'meeting-notes.md');
    assert.equal(result.text, 'Plan for tomorrow\nReview the launch checklist.');
    assert.equal(result.sizeBytes, Buffer.byteLength(original));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects unsupported, oversized and invalid UTF-8 text search attachments', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-text-search-invalid-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const binary = await store.importBytes('archive.zip', Buffer.from('not text'));
    const large = await store.importBytes('large.txt', Buffer.alloc(1024 * 1024 + 1, 0x61));
    const invalid = await store.importBytes('broken.md', Buffer.from([0xc3, 0x28]));

    await assert.rejects(store.readTextForSearch(binary), /text files only/i);
    await assert.rejects(store.readTextForSearch(large), /1 MB search limit/i);
    await assert.rejects(store.readTextForSearch(invalid), /valid UTF-8 text/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects text attachment search when the stored content no longer matches its checksum', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-text-search-integrity-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const metadata = await store.importBytes('minutes.txt', Buffer.from('original text'));
    await fs.writeFile(await store.resolvePath(metadata), 'changed text');

    await assert.rejects(store.readTextForSearch(metadata), /integrity check/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('previews verified UTF-8 text attachments as bounded plain text', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-text-preview-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const original = '\uFEFFMeeting notes\nOwners: Casey and Morgan.\u0000';
    const metadata = await store.importBytes('meeting-notes.md', Buffer.from(original, 'utf8'));

    const result = await store.readTextPreview(metadata);
    assert.equal(result.fileName, 'meeting-notes.md');
    assert.equal(result.text, 'Meeting notes\nOwners: Casey and Morgan.');
    assert.equal(result.sizeBytes, Buffer.byteLength(original));
    assert.equal(result.truncated, false);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('truncates text previews at the fixed display limit', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-text-preview-long-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const content = 'a'.repeat(20_001);
    const metadata = await store.importBytes('long.txt', Buffer.from(content, 'utf8'));

    const result = await store.readTextPreview(metadata);
    assert.equal(result.text.length, 20_000);
    assert.equal(result.text, content.slice(0, 20_000));
    assert.equal(result.truncated, true);
    assert.equal(result.sizeBytes, Buffer.byteLength(content));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects binary, oversized, invalid UTF-8 and changed text preview attachments', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-text-preview-invalid-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const binary = await store.importBytes('archive.zip', Buffer.from('not text'));
    const large = await store.importBytes('large.csv', Buffer.alloc(1024 * 1024 + 1, 0x61));
    const invalid = await store.importBytes('broken.json', Buffer.from([0xc3, 0x28]));
    const changed = await store.importBytes('changed.txt', Buffer.from('original text'));
    await fs.writeFile(await store.resolvePath(changed), 'changed text');

    await assert.rejects(store.readTextPreview(binary), /text files only/i);
    await assert.rejects(store.readTextPreview(large), /1 MB search limit/i);
    await assert.rejects(store.readTextPreview(invalid), /valid UTF-8 text/i);
    await assert.rejects(store.readTextPreview(changed), /integrity check/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('rejects imported raster-image bytes that do not match their claimed extension', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-import-image-signature-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    await assert.rejects(
      store.importBytes('diagram.png', Buffer.from('not a PNG')),
      /does not match its supported image signature/i
    );
    await assert.rejects(
      store.importBytes('animation.gif', Buffer.from('not a GIF')),
      /does not match its supported image signature/i
    );
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const imported = await store.importBytes('diagram.png', validPng);
    assert.equal(imported.fileName, 'diagram.png');
    assert.equal(imported.sizeBytes, validPng.length);
    assert.equal(Buffer.from(await store.exportBase64(imported), 'base64').compare(validPng), 0);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('stages and restores a multi-file attachment removal', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-attachment-stage-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const first = await store.importBytes('first.bin', Buffer.from([1, 2, 3]));
    const second = await store.importBytes('second.bin', Buffer.from([4, 5, 6]));
    const transactionId = await store.stageRemoveFiles([first, second]);

    assert.match(transactionId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    await assert.rejects(store.resolvePath(first), /ENOENT/);
    await assert.rejects(store.resolvePath(second), /ENOENT/);

    const restored = await store.restoreStagedFiles(transactionId);
    assert.equal(restored.restored, 2);
    assert.equal(Buffer.from(await store.exportBase64(first), 'base64').compare(Buffer.from([1, 2, 3])), 0);
    assert.equal(Buffer.from(await store.exportBase64(second), 'base64').compare(Buffer.from([4, 5, 6])), 0);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('commits a staged attachment removal only after the caller saves its record change', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-attachment-commit-'));
  try {
    const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
    const first = await store.importBytes('first.bin', Buffer.from([7, 8, 9]));
    const second = await store.importBytes('second.bin', Buffer.from([10, 11, 12]));
    const transactionId = await store.stageRemoveFiles([first, second]);
    const result = await store.commitStagedRemoval(transactionId);

    assert.deepEqual(result, { committed: true, cleanupPending: false });
    await assert.rejects(store.resolvePath(first), /ENOENT/);
    await assert.rejects(store.resolvePath(second), /ENOENT/);
    assert.deepEqual(await store.commitStagedRemoval(transactionId), { committed: true, cleanupPending: false });
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('restores uncommitted staged attachments when a new store instance opens', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-attachment-restart-'));
  try {
    const root = path.join(directory, 'stored');
    const firstStore = createNotesAttachmentStore({ baseDirectory: root });
    const attachment = await firstStore.importBytes('survives.bin', Buffer.from([21, 22, 23]));
    await firstStore.stageRemoveFiles([attachment]);

    const reopenedStore = createNotesAttachmentStore({ baseDirectory: root });
    assert.equal(Buffer.from(await reopenedStore.exportBase64(attachment), 'base64').compare(Buffer.from([21, 22, 23])), 0);
    const names = await fs.readdir(root);
    assert.equal(names.some(name => name.startsWith('.pending-delete-')), false);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('removes committed staged files on the next store open after interrupted cleanup', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-attachment-committed-restart-'));
  try {
    const root = path.join(directory, 'stored');
    const firstStore = createNotesAttachmentStore({ baseDirectory: root });
    const attachment = await firstStore.importBytes('removed.bin', Buffer.from([31, 32, 33]));
    const transactionId = await firstStore.stageRemoveFiles([attachment]);
    const transactionDirectory = path.join(root, `.pending-delete-${transactionId}`);
    await fs.writeFile(path.join(transactionDirectory, 'COMMITTED'), 'permanent deletion committed\\n', { mode: 0o600 });

    const reopenedStore = createNotesAttachmentStore({ baseDirectory: root });
    await assert.rejects(reopenedStore.resolvePath(attachment), /ENOENT/);
    const names = await fs.readdir(root);
    assert.equal(names.some(name => name.startsWith('.pending-delete-')), false);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('rolls back earlier file moves when a later attachment cannot be staged', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-attachment-stage-failure-'));
  const root = path.join(directory, 'stored');
  try {
    const store = createNotesAttachmentStore({ baseDirectory: root });
    const first = await store.importBytes('first.bin', Buffer.from([41, 42, 43]));
    const second = await store.importBytes('second.bin', Buffer.from([44, 45, 46]));
    const originalRename = fs.rename;
    let stagedMoves = 0;

    fs.rename = async (source, destination) => {
      if (destination.includes(`${path.sep}.pending-delete-`)) {
        stagedMoves += 1;
        if (stagedMoves === 2) {
          const error = new Error('simulated storage failure');
          error.code = 'EIO';
          throw error;
        }
      }
      return originalRename(source, destination);
    };
    try {
      await assert.rejects(store.stageRemoveFiles([first, second]), /simulated storage failure/);
    } finally {
      fs.rename = originalRename;
    }

    assert.equal(stagedMoves, 2);
    assert.equal(Buffer.from(await store.exportBase64(first), 'base64').compare(Buffer.from([41, 42, 43])), 0);
    assert.equal(Buffer.from(await store.exportBase64(second), 'base64').compare(Buffer.from([44, 45, 46])), 0);
    const names = await fs.readdir(root);
    assert.equal(names.some(name => name.startsWith('.pending-delete-')), false);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
