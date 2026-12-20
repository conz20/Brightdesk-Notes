'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const icons = { win: 'installer/icons/icon.ico', mac: 'installer/icons/icon.icns', linux: 'installer/icons/linux' };

test('both installer settings use the Brightdesk icon files on all three systems', () => {
  process.env.BRIGHTDESK_APP_ID = require('../package.json').build?.extraMetadata?.brightdeskAppId || 'notes';
  const product = require('../electron-builder.app.config.js');
  const standard = require('../package.json').build;
  for (const [system, icon] of Object.entries(icons)) {
    assert.equal(product[system].icon, icon, system);
    assert.equal(standard[system].icon, icon, system);
  }
});

test('the Windows icon holds every size from 16 to 256 pixels', () => {
  const ico = fs.readFileSync(path.join(root, icons.win));
  assert.equal(ico.readUInt16LE(2), 1, 'must be an icon file');
  const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16] || 256);
  assert.deepEqual(sizes, [16, 20, 24, 32, 40, 48, 64, 128, 256]);
});

test('the Mac icon is complete and holds the largest Dock size', () => {
  const icns = fs.readFileSync(path.join(root, icons.mac));
  assert.equal(icns.toString('latin1', 0, 4), 'icns');
  assert.equal(icns.readUInt32BE(4), icns.length, 'the file must not be cut short');
  assert.ok(icns.includes('ic10'), '1024 pixel picture');
});

test('each Linux icon is the size its name says', () => {
  const folder = path.join(root, icons.linux);
  const sizes = [16, 24, 32, 48, 64, 128, 256, 512];
  assert.deepEqual(fs.readdirSync(folder).sort(), sizes.map(size => `${size}x${size}.png`).sort());
  for (const size of sizes) {
    const png = fs.readFileSync(path.join(folder, `${size}x${size}.png`));
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});

test('the master drawing is a titled Brightdesk SVG', () => {
  const svg = fs.readFileSync(path.join(root, 'src/branding/icons/notes.svg'), 'utf8');
  assert.match(svg, /<svg\b[^>]+role="img"/);
  assert.match(svg, /<title id="title">Brightdesk Notes application icon<\/title>/);
});
