'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { getOneNoteHelperResource } = require('../scripts/onenote-helper-packaging');

test('selects the correct native helper executable for Windows, macOS and Linux', () => {
  const cases = [
    ['win32', 'brightdesk-onenote-helper.exe'],
    ['darwin', 'brightdesk-onenote-helper'],
    ['linux', 'brightdesk-onenote-helper']
  ];
  for (const [platform, filename] of cases) {
    const resource = getOneNoteHelperResource(platform, '/workspace/brightdesk');
    assert.equal(resource.from, path.join('/workspace/brightdesk', 'vendor', 'onenote', 'target', 'release', filename));
    assert.equal(resource.to, path.posix.join('onenote-helper', filename));
  }
});

test('rejects operating systems outside the supported desktop targets', () => {
  assert.throws(() => getOneNoteHelperResource('freebsd', '/workspace/brightdesk'), /not supported/i);
  assert.throws(() => getOneNoteHelperResource('android', '/workspace/brightdesk'), /not supported/i);
});

test('requires an absolute repository root for packaging paths', () => {
  assert.throws(() => getOneNoteHelperResource('linux', 'relative/project'), /absolute/i);
});


test('packaged Notes preserves both the native OneNote helper and speech resources', () => {
  const { spawnSync } = require('node:child_process');
  const root = path.resolve(__dirname, '..');
  const configPath = path.join(root, 'electron-builder.app.config.js');
  const source = [
    "process.env.BRIGHTDESK_APP_ID = 'notes';",
    `const config = require(${JSON.stringify(configPath)});`,
    'process.stdout.write(JSON.stringify(config.extraResources));'
  ].join(' ');
  const result = spawnSync(process.execPath, ['-e', source], {
    cwd: root,
    encoding: 'utf8'
  });

  assert.equal(result.status, 0, result.stderr);
  const resources = JSON.parse(result.stdout);
  const helper = resources.find(resource => resource.to?.startsWith('onenote-helper/'));
  const speech = resources.find(resource => resource.from === 'release/speech-model');

  assert.ok(helper, 'The platform-specific native OneNote Rust helper must be packaged.');
  assert.equal(path.basename(helper.from), process.platform === 'win32'
    ? 'brightdesk-onenote-helper.exe'
    : 'brightdesk-onenote-helper');
  assert.ok(speech, 'The offline speech model resources must remain packaged.');
});

test('pull-request packaging verifies the native OneNote helper from each built app bundle', () => {
  const fs = require('node:fs');
  const root = path.resolve(__dirname, '..');
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'product-installers.yml'), 'utf8');
  const verifier = fs.readFileSync(path.join(root, 'scripts', 'verify-packaged-onenote-helper.js'), 'utf8');

  assert.ok(workflow.includes('pull_request:'));
  assert.ok(workflow.includes('node scripts/verify-packaged-onenote-helper.js ${{ matrix.platform }}'));
  assert.ok(verifier.includes('app.asar.unpacked') === false);
  assert.ok(verifier.includes('onenote-helper'));
  assert.ok(verifier.includes('spawnSync'));
  assert.ok(verifier.includes('status'));
});
