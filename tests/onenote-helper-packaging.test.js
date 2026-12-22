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
    assert.equal(resource.from, path.join('/workspace/brightdesk', 'vendor-onenote', 'target', 'release', filename));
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

test('keeps the Notes Rust helper and speech model in the packaged resources', () => {
  const configPath = require.resolve('../electron-builder.app.config');
  const previousAppId = process.env.BRIGHTDESK_APP_ID;
  process.env.BRIGHTDESK_APP_ID = 'notes';
  delete require.cache[configPath];
  try {
    const config = require(configPath);
    assert.ok(Array.isArray(config.extraResources));
    // The helper ends in .exe on Windows.
    const filename = process.platform === 'win32' ? 'brightdesk-onenote-helper.exe' : 'brightdesk-onenote-helper';
    assert.ok(config.extraResources.some(resource => resource.to === path.posix.join('onenote-helper', filename)));
    assert.ok(config.extraResources.some(resource => resource.to === 'speech-model'));
  } finally {
    if (previousAppId === undefined) delete process.env.BRIGHTDESK_APP_ID;
    else process.env.BRIGHTDESK_APP_ID = previousAppId;
    delete require.cache[configPath];
  }
});
