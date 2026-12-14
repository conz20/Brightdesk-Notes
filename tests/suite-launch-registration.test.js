'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const config = fs.readFileSync(path.join(root, 'electron-builder.app.config.js'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('Brightdesk Notes installer registration matches the Suite standalone launcher', () => {
  assert.equal(packageJson.build.appId, 'org.brightdesk.notes');
  assert.ok(config.includes('desktopName: `org.brightdesk.${appId}.desktop`'));
  assert.ok(config.includes("menuCategory: 'Brightdesk'"));
  assert.ok(config.includes("shortcutName: 'Brightdesk ' + appName"));
  assert.ok(config.includes('syncDesktopName: true'));
  assert.ok(readme.includes('macOS bundle ID: `org.brightdesk.notes`'));
  assert.ok(readme.includes('Windows Start Menu shortcut `Programs/Brightdesk/Brightdesk Notes.lnk`'));
  assert.ok(readme.includes('Linux desktop entry `org.brightdesk.notes.desktop`'));
});
