'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.BRIGHTDESK_APP_ID = 'notes';
const config = require('../electron-builder.app.config.js');
const layout = require('../installer/mac-window/layout');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('the macOS install window shows the product, an Applications folder and a picture of the right size', () => {
  const { background, iconSize, contents, license } = config.dmg;
  assert.equal(license, 'TERMS_AND_CONDITIONS.txt');
  assert.equal(iconSize, layout.iconSize);
  assert.deepEqual(contents, [{ x: 180, y: 202 }, { x: 480, y: 202, type: 'link', path: '/Applications' }]);
  for (const [name, scale] of [[background, 1], [background.replace('.png', '@2x.png'), 2]]) {
    const png = fs.readFileSync(path.join(root, name));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [layout.width * scale, layout.height * scale], name);
  }
});

test('the install window takes its colours from the real product icon and never draws another one', () => {
  const icon = read(layout.icon);
  assert.match(icon, /<title id="title">Brightdesk Notes application icon<\/title>/);
  assert.equal(layout.productName, config.productName);
  assert.match(read('scripts/make-mac-window.js'), /const \[light, main, dark\] = icon\.match\(/);
});

test('Linux software centres get details that belong to the installed menu entry', () => {
  const details = read('installer/linux/org.brightdesk.notes.metainfo.xml');
  assert.ok(details.includes(`<id>${config.appId}</id>`));
  assert.ok(details.includes(`<launchable type="desktop-id">${config.extraMetadata.desktopName}</launchable>`));
  assert.ok(details.includes(`<name>${config.productName}</name>`));
  assert.doesNotMatch(details.replace(/<!--.*?-->|<[^>]+>/gs, ' '), /\b(?:app|standalone)\b/i);
  const [entry] = config.deb.fpm;
  const [from, to] = entry.split('=');
  assert.ok(fs.existsSync(from), from);
  assert.equal(to, '/usr/share/metainfo/org.brightdesk.notes.metainfo.xml');
});

test('nothing a customer reads gives steps for getting past a security warning', () => {
  for (const name of ['README.md', 'installer/mac-conclusion.txt', 'installer/mac-welcome.txt', 'scripts/make-mac-window.js'])
    assert.doesNotMatch(read(name), /open anyway|run anyway|privacy (?:&amp;|&|and) security/i, name);
});
