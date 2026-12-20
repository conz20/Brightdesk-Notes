'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('the Notes installer carries the speech files, the OneNote helper and the reading files', () => {
  const before = process.env.BRIGHTDESK_APP_ID;
  process.env.BRIGHTDESK_APP_ID = 'notes';
  const place = require.resolve('../electron-builder.app.config.js');
  delete require.cache[place];
  const config = require(place);
  if (before === undefined) delete process.env.BRIGHTDESK_APP_ID;
  else process.env.BRIGHTDESK_APP_ID = before;

  const targets = config.extraResources.map(({ to }) => to);
  assert.ok(targets.includes('speech-model'));
  assert.ok(targets.some(name => /^onenote-helper\/brightdesk-onenote-helper/.test(name)));
  const helper = config.extraResources.find(({ to }) => to.startsWith('onenote-helper'));
  // The build workflow puts the helper here.
  assert.ok(fs.existsSync(path.join(root, 'vendor-onenote', 'Cargo.toml')));
  assert.ok(helper.from.startsWith(path.join(root, 'vendor-onenote', 'target', 'release')));

  const kept = config.files.find(name => name.includes('onnxruntime-web/dist'));
  const used = path.basename(require.resolve('onnxruntime-web/wasm'));
  for (const name of [used, 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) assert.ok(kept.includes(name), name);
});

test('reading, recording and protected sections add no network access', () => {
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /media-src data:;/);
  for (const name of [
    'notes-vault',
    'notes-desktop',
    'notes-reading',
    'notes-reading-service',
    'notes-reading-worker',
    'notes-recorder',
    'notes-words-window',
    'notes-lock-window',
    'notes-protection'
  ]) {
    const source = fs.readFileSync(path.join(root, 'src', `${name}.js`), 'utf8');
    assert.doesNotMatch(source, /\bfetch\(|XMLHttpRequest|WebSocket|https?:\/\/|node:https?|node:net/, name);
  }
});
