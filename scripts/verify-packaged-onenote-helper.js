#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const APP_OUTPUT = path.join(ROOT, 'release', 'apps', 'notes');
const EXECUTABLE = process.platform === 'win32'
  ? 'brightdesk-onenote-helper.exe'
  : 'brightdesk-onenote-helper';

const RESOURCE_PATHS = Object.freeze({
  win: ['win-unpacked', 'resources'],
  mac: ['mac-universal', 'Brightdesk Notes.app', 'Contents', 'Resources'],
  linux: ['linux-unpacked', 'resources']
});

function packagedHelperPath(platform) {
  const resourceRoot = RESOURCE_PATHS[platform];
  if (!resourceRoot) throw new Error('Choose win, mac or linux.');
  return path.join(APP_OUTPUT, ...resourceRoot, 'onenote-helper', platform === 'win' ? 'brightdesk-onenote-helper.exe' : 'brightdesk-onenote-helper');
}

function verifyPackagedOneNoteHelper(platform = process.argv[2]) {
  const helperPath = packagedHelperPath(platform);
  if (!fs.existsSync(helperPath) || !fs.statSync(helperPath).isFile()) {
    throw new Error('The packaged Brightdesk Notes Rust helper is missing: ' + helperPath);
  }
  if (platform !== 'win' && (fs.statSync(helperPath).mode & 0o111) === 0) {
    throw new Error('The packaged Brightdesk Notes Rust helper is not executable: ' + helperPath);
  }

  // Launch the helper from its actual packaged resource path in a fresh,
  // empty local directory. A missing synthetic OneNote file should return a
  // structured protocol error; successful protocol startup proves that the
  // customer-installed native binary is executable without the network.
  const workingDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-notes-helper-smoke-'));
  try {
    const request = {
      protocolVersion: 1,
      operation: 'inspect-section',
      inputPath: 'synthetic-missing-section.one'
    };
    const result = spawnSync(helperPath, [], {
      cwd: workingDirectory,
      input: JSON.stringify(request),
      encoding: 'utf8',
      timeout: 15000,
      maxBuffer: 1024 * 1024,
      windowsHide: true
    });

    if (result.error) throw result.error;
    assert.equal(result.signal, null, 'The packaged helper must not be terminated by a signal.');
    assert.ok(result.stdout.trim(), 'The packaged helper must return a protocol response.');
    const response = JSON.parse(result.stdout.trim());
    assert.equal(response.protocolVersion, 1);
    assert.equal(response.status, 'error');
    assert.ok(response.error && typeof response.error.code === 'string');
    assert.equal(result.stderr.trim(), '', 'The packaged helper must not emit unexpected diagnostics.');
    process.stdout.write('Verified packaged Brightdesk Notes Rust helper on ' + platform + '.\n');
    process.stdout.write(JSON.stringify({
      helper: path.relative(ROOT, helperPath),
      protocolVersion: response.protocolVersion,
      expectedSyntheticResult: response.error.code
    }, null, 2) + '\n');
    return { helperPath, response };
  } finally {
    fs.rmSync(workingDirectory, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try {
    verifyPackagedOneNoteHelper();
  } catch (error) {
    process.stderr.write((error && error.stack) || String(error));
    process.stderr.write('\n');
    process.exitCode = 1;
  }
}

module.exports = { packagedHelperPath, verifyPackagedOneNoteHelper };
