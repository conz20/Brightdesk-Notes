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
  assert.equal(metadata.name, '__folder_report.pdf');
  assert.equal(metadata.type, 'application/pdf');
});
