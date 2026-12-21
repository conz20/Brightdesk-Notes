'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { verifyOneNoteHelperResource } = require('../scripts/verify-onenote-helper-resource');

function fakeStat(mode = 0o755, size = 1024) {
  return { isFile: () => true, size, mode };
}

test('verifies a non-empty Windows helper resource before packaging', () => {
  const result = verifyOneNoteHelperResource({
    platform: 'win32',
    repositoryRoot: path.resolve('/workspace/brightdesk'),
    statSync: () => fakeStat(0o644, 2048)
  });
  assert.equal(result.platform, 'win32');
  assert.equal(result.bytes, 2048);
  assert.match(result.path, /brightdesk-onenote-helper\.exe$/);
  assert.match(result.destination, /onenote-helper[\\/]brightdesk-onenote-helper\.exe$/);
  assert.equal(result.universal, false);
});

test('requires executable permission for macOS and Linux helper resources', () => {
  for (const platform of ['darwin', 'linux']) {
    assert.throws(() => verifyOneNoteHelperResource({
      platform,
      repositoryRoot: path.resolve('/workspace/brightdesk'),
      statSync: () => fakeStat(0o644)
    }), /executable permissions/i);
  }
});

test('rejects missing, empty and non-regular helper resources', () => {
  const base = { platform: 'linux', repositoryRoot: path.resolve('/workspace/brightdesk') };
  assert.throws(() => verifyOneNoteHelperResource({ ...base, statSync: () => { throw new Error('missing'); } }), /helper is missing/i);
  assert.throws(() => verifyOneNoteHelperResource({ ...base, statSync: () => fakeStat(0o755, 0) }), /non-empty regular file/i);
  assert.throws(() => verifyOneNoteHelperResource({
    ...base,
    statSync: () => ({ ...fakeStat(), isFile: () => false })
  }), /non-empty regular file/i);
});

test('requires both arm64 and x86_64 slices for a universal macOS helper', () => {
  const base = { platform: 'darwin', repositoryRoot: path.resolve('/workspace/brightdesk'), statSync: () => fakeStat() };
  const good = verifyOneNoteHelperResource({
    ...base,
    run: () => ({ status: 0, stdout: 'arm64 x86_64\n' })
  });
  assert.equal(good.universal, true);
  assert.throws(() => verifyOneNoteHelperResource({
    ...base,
    run: () => ({ status: 0, stdout: 'arm64\n' })
  }), /both arm64 and x86_64/i);
  assert.throws(() => verifyOneNoteHelperResource({
    ...base,
    run: () => ({ status: 1, stdout: '' })
  }), /could not be verified/i);
});

test('the installer build makes the downloaded OneNote helper executable before checking it', () => {
  // GitHub does not keep file permissions when it passes files between machines.
  const workflow = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '.github', 'workflows', 'product-installers.yml'), 'utf8');
  const build = workflow.split('\n  build:\n')[1].split('\n  publish:\n')[0];
  const download = build.indexOf('name: Download the matching native OneNote helper');
  const restore = build.indexOf('chmod 755 vendor-onenote/target/release/brightdesk-onenote-helper');
  const verify = build.indexOf('node scripts/verify-onenote-helper-resource.js');
  assert.ok(download >= 0 && download < restore && restore < verify);
});
