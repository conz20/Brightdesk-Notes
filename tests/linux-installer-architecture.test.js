'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PLATFORMS, expectedFilename } = require('../scripts/verify-standalone-apps');
const { APP_SLUGS } = require('../src/standalone-downloads');

const APP_ID = 'notes';
const VERSION = '0.1.0';

test('Linux installer filenames match the x64 Electron Builder output', () => {
  assert.equal(PLATFORMS.linux.arch, 'x64');
  assert.equal(PLATFORMS.linux.debArch, 'x64');
  assert.deepEqual(PLATFORMS.linux.extensions, ['AppImage', 'deb']);

  const baseName = 'brightdesk-' + APP_SLUGS[APP_ID].toLowerCase() + '-' + VERSION + '-x64';
  assert.deepEqual(expectedFilename(APP_ID, 'linux', VERSION), [
    baseName + '.AppImage',
    baseName + '.deb'
  ]);

  const builderConfig = fs.readFileSync(path.join(__dirname, '..', 'electron-builder.app.config.js'), 'utf8');
  assert.ok(builderConfig.includes('-${version}-${arch}.${ext}'));
});
