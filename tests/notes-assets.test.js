'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const assets = require('../src/notes-assets');

function file(name, type, bytes) {
  const blob = new Blob([bytes], { type });
  Object.defineProperties(blob, {
    name: { value: name },
    lastModified: { value: 1 }
  });
  return blob;
}

test('recognises supported raster image signatures', () => {
  assert.equal(assets.detectImageMime(Uint8Array.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])), 'image/png');
  assert.equal(assets.detectImageMime(Uint8Array.from([0xff,0xd8,0xff,0x00])), 'image/jpeg');
  assert.equal(assets.detectImageMime(new TextEncoder().encode('GIF89a')), 'image/gif');
  assert.equal(assets.detectImageMime(new TextEncoder().encode('RIFF0000WEBP')), 'image/webp');
  assert.equal(assets.detectImageMime(new TextEncoder().encode('<svg></svg>')), null);
});

test('accepts a PNG whose filename and content are safe', async () => {
  const png = file('photo.png', 'image/png', [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00]);
  assert.deepEqual(await assets.validateAttachmentFile(png, { imagesOnly: true }), {
    name: 'photo.png', type: 'image/png', size: 9
  });
});

test('rejects an SVG masquerading as an image', async () => {
  const svg = file('photo.png', 'image/png', '<svg onload="alert(1)"></svg>');
  await assert.rejects(assets.validateAttachmentFile(svg, { imagesOnly: true }), /PNG, JPEG, GIF or WebP/);
});

test('rejects image MIME spoofing and excessive file sizes', async () => {
  const jpeg = file('photo.png', 'image/png', [0xff,0xd8,0xff,0x00]);
  await assert.rejects(assets.validateAttachmentFile(jpeg, { imagesOnly: true }), /does not match/);
  const oversized = { name: 'large.bin', type: 'application/octet-stream', size: assets.MAX_ATTACHMENT_BYTES + 1, slice() { return new Blob([]); } };
  await assert.rejects(assets.validateAttachmentFile(oversized), /no larger than 25 MB/);
});

test('cleans unsafe attachment filenames without losing the extension', async () => {
  const attachment = file('../folder\\report.pdf', 'application/pdf', 'sample');
  const metadata = await assets.validateAttachmentFile(attachment);
  assert.equal(metadata.name, '_folder_report.pdf');
  assert.equal(metadata.type, 'application/pdf');
});

test('exports local attachments into a project backup and restores their binary content', async () => {
  class FakeObjectStore {
    constructor() { this.records = new Map(); }
    createIndex() {}
  }
  class FakeDatabase {
    constructor() {
      this.store = new FakeObjectStore();
      this.created = false;
      this.objectStoreNames = { contains: () => this.created };
    }
    createObjectStore() { this.created = true; return this.store; }
    transaction() {
      const complete = tx => Promise.resolve().then(() => tx.oncomplete?.());
      const request = (tx, read) => {
        const result = {};
        Promise.resolve().then(() => {
          try { result.result = read(); result.onsuccess?.(); }
          catch (error) { result.error = error; tx.onerror?.(); }
        });
        return result;
      };
      const tx = {
        objectStore: () => ({
          add: record => {
            if (this.store.records.has(record.id)) throw new Error('Duplicate attachment ID');
            this.store.records.set(record.id, record);
            complete(tx);
          },
          put: record => { this.store.records.set(record.id, record); complete(tx); },
          clear: () => { this.store.records.clear(); complete(tx); },
          delete: id => { this.store.records.delete(id); complete(tx); },
          get: id => request(tx, () => this.store.records.get(id) || null),
          getAll: () => request(tx, () => [...this.store.records.values()]),
          index: () => ({ getAll: pageId => request(tx, () => [...this.store.records.values()].filter(record => record.pageId === pageId)) })
        })
      };
      return tx;
    }
  }

  const database = new FakeDatabase();
  globalThis.indexedDB = {
    open() {
      const request = {};
      Promise.resolve().then(() => {
        request.result = database;
        if (!database.created) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    }
  };

  const pngBytes = Uint8Array.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  const image = file('page-image.png', 'image/png', pngBytes);
  const metadata = await assets.addAttachment('page-12345678', image, { imagesOnly: true });
  const backup = await assets.exportAll();
  assert.equal(backup.length, 1);
  assert.equal(backup[0].id, metadata.id);
  assert.equal(backup[0].dataBase64.length > 0, true);

  const extra = file('other.pdf', 'application/pdf', 'other file');
  await assets.addAttachment('page-87654321', extra);
  assert.equal((await assets.listPageAttachments('page-87654321')).length, 1);
  assert.equal(await assets.pruneUnreferenced([metadata.id]), 1);
  assert.equal((await assets.listPageAttachments('page-87654321')).length, 0);
  assert.equal((await assets.listPageAttachments('page-12345678')).length, 1);

  assert.equal(await assets.deletePageAttachments('page-12345678'), 1);
  assert.equal((await assets.listPageAttachments('page-12345678')).length, 0);

  assert.equal(await assets.importAll(backup, { replace: true }), 1);
  assert.equal((await assets.listPageAttachments('page-87654321')).length, 0);
  const restored = await assets.getAttachment(metadata.id);
  assert.equal(restored.pageId, 'page-12345678');
  assert.deepEqual([...new Uint8Array(await restored.blob.arrayBuffer())], [...pngBytes]);
});

test('keeps unsupported image formats as download-only binary attachments', async () => {
  const svg = file('diagram.svg', 'image/svg+xml', '<svg></svg>');
  assert.deepEqual(await assets.validateAttachmentFile(svg), {
    name: 'diagram.svg', type: 'application/octet-stream', size: 11
  });
});
