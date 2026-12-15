#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { getOneNoteHelperResource } = require('./onenote-helper-packaging');

function verifyOneNoteHelperResource({
  platform = process.platform,
  repositoryRoot,
  statSync = fs.statSync,
  run = spawnSync
} = {}) {
  const resource = getOneNoteHelperResource(platform, repositoryRoot);
  let metadata;
  try {
    metadata = statSync(resource.from);
  } catch {
    throw new Error('The native OneNote helper is missing. Build and stage the matching platform helper before packaging Brightdesk Notes.');
  }
  if (!metadata.isFile() || !Number.isSafeInteger(metadata.size) || metadata.size <= 0) {
    throw new Error('The native OneNote helper resource is not a non-empty regular file.');
  }
  if (platform !== 'win32' && (metadata.mode & 0o111) === 0) {
    throw new Error('The native OneNote helper does not have executable permissions.');
  }

  if (platform === 'darwin') {
    const result = run('lipo', ['-archs', resource.from], { encoding: 'utf8' });
    if (result.error || result.status !== 0) {
      throw new Error('The macOS OneNote helper architecture could not be verified with lipo.');
    }
    const architectures = new Set(String(result.stdout || '').trim().split(/\s+/));
    if (!architectures.has('arm64') || !architectures.has('x86_64')) {
      throw new Error('The macOS OneNote helper must contain both arm64 and x86_64 slices for the universal Brightdesk Notes installer.');
    }
  }

  return Object.freeze({
    platform,
    path: resource.from,
    destination: resource.to,
    bytes: metadata.size,
    universal: platform === 'darwin'
  });
}

if (require.main === module) {
  try {
    const result = verifyOneNoteHelperResource({ repositoryRoot: require('node:path').resolve(__dirname, '..') });
    console.log(
      'Verified ' + result.platform + ' OneNote helper (' + result.bytes +
      ' bytes)' + (result.universal ? ' with arm64 and x86_64 slices.' : '.')
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { verifyOneNoteHelperResource };
