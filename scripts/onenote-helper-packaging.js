'use strict';

const path = require('node:path');

const PLATFORM_EXECUTABLES = Object.freeze({
  win32: 'brightdesk-onenote-helper.exe',
  darwin: 'brightdesk-onenote-helper',
  linux: 'brightdesk-onenote-helper'
});

function getOneNoteHelperResource(platform = process.platform, repositoryRoot = path.resolve(__dirname, '..')) {
  const executable = PLATFORM_EXECUTABLES[platform];
  if (!executable) throw new Error('OneNote helper packaging is not supported on this operating system.');
  if (typeof repositoryRoot !== 'string' || !path.isAbsolute(repositoryRoot)) {
    throw new TypeError('An absolute repository root is required for OneNote helper packaging.');
  }
  return Object.freeze({
    from: path.join(repositoryRoot, 'native', 'onenote-helper', 'target', 'release', executable),
    to: path.posix.join('onenote-helper', executable)
  });
}

module.exports = { PLATFORM_EXECUTABLES, getOneNoteHelperResource };
