'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PLATFORMS, expectedFilename } = require('../scripts/verify-standalone-apps');
const { APP_SLUGS } = require('../src/standalone-downloads');

const APP_ID = 'notes';
const VERSION = '0.1.0';

test('Linux installer filenames match Electron Builder 26.18.0 architecture labels', () => {
  assert.equal(PLATFORMS.linux.arch, 'x86_64');
  assert.equal(PLATFORMS.linux.debArch, 'amd64');
  assert.deepEqual(PLATFORMS.linux.extensions, ['AppImage', 'deb']);

  const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.equal(packageJson.devDependencies['electron-builder'], '26.18.0');

  const slug = APP_SLUGS[APP_ID].toLowerCase();
  assert.deepEqual(expectedFilename(APP_ID, 'linux', VERSION), [
    'brightdesk-' + slug + '-0.1.0-x86_64.AppImage',
    'brightdesk-' + slug + '-0.1.0-amd64.deb'
  ]);

  const builderConfig = fs.readFileSync(path.join(__dirname, '..', 'electron-builder.app.config.js'), 'utf8');
  assert.ok(builderConfig.includes('-${version}-${arch}.${ext}'));
});
