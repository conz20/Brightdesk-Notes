'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('Notes connects the shared local voice manager through its trusted main process', () => {
  assert.ok(main.includes('createVoiceManagerHost'));
  assert.ok(main.includes('getMainWindow: () => mainWindow'));
  assert.ok(main.includes('voiceManager?.dispose'));
});

test('Notes exposes voice manager launch only from an explicit renderer user action', () => {
  assert.ok(preload.includes('openVoiceConversionManager'));
  assert.ok(preload.includes('userActivation?.isActive !== true'));
  assert.ok(preload.includes('brightdesk:voice-conversion:open-manager'));
  assert.ok(preload.includes('open-voice-conversion'));
  assert.ok(html.includes('class="top-actions"'));
});

test('Notes pins the shared Voice infrastructure to a reviewed source commit', () => {
  assert.ok(manifest.dependencies['@brightdesk/voice'].endsWith('#7828fbeae7aabbe48d56a3d2184aa619d3716d93'));
});
