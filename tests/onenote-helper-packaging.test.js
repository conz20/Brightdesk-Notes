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
    assert.equal(resource.from, path.join('/workspace/brightdesk', 'native', 'onenote-helper', 'target', 'release', filename));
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

