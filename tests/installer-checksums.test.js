'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkChecksums, installersIn, writeChecksums } = require('../scripts/installer-checksums');

const WORKFLOW = 'product-installers.yml';
const RELEASE_FOLDER = 'release/apps/notes';

function folderWith(files) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-checksums-'));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(folder, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return folder;
}

test('writes a sha256sum-style line for each installer and ignores everything else', () => {
  const folder = folderWith({
    'Brightdesk-0.1.0-universal.dmg': 'dmg bytes',
    'Brightdesk-0.1.0-universal.pkg': 'pkg bytes',
    'Brightdesk-0.1.0-universal.zip': 'zip bytes',
    'Brightdesk-0.1.0-universal.dmg.blockmap': 'not an installer',
    'latest-mac.yml': 'not an installer',
    'mac-universal/Brightdesk.app/Contents/Info.plist': 'inside the program'
  });
  const { file, names } = writeChecksums('mac', folder);
  assert.equal(path.basename(file), 'SHA256SUMS-mac.txt');
  assert.deepEqual(names, ['Brightdesk-0.1.0-universal.dmg', 'Brightdesk-0.1.0-universal.pkg', 'Brightdesk-0.1.0-universal.zip']);
  const expected = crypto.createHash('sha256').update('dmg bytes').digest('hex');
  assert.equal(fs.readFileSync(file, 'utf8').split('\n')[0], `${expected}  Brightdesk-0.1.0-universal.dmg`);
  assert.deepEqual(checkChecksums(folder).names, names);
});

test('checks the files of every system together, as the publish step sees them', () => {
  const win = folderWith({ 'Brightdesk Setup 0.1.0.exe': 'exe' });
  const linux = folderWith({ 'Brightdesk-0.1.0.AppImage': 'appimage', 'brightdesk_0.1.0_amd64.deb': 'deb' });
  writeChecksums('win', win);
  writeChecksums('linux', linux);
  const merged = folderWith({});
  for (const folder of [win, linux]) {
    for (const name of fs.readdirSync(folder)) fs.copyFileSync(path.join(folder, name), path.join(merged, name));
  }
  const result = checkChecksums(merged);
  assert.deepEqual(result.sumsFiles, ['SHA256SUMS-linux.txt', 'SHA256SUMS-win.txt']);
  assert.equal(result.names.length, 3);
});

test('refuses an installer that changed after its checksum was written', () => {
  const folder = folderWith({ 'Brightdesk Setup 0.1.0.exe': 'original' });
  writeChecksums('win', folder);
  fs.writeFileSync(path.join(folder, 'Brightdesk Setup 0.1.0.exe'), 'changed');
  assert.throws(() => checkChecksums(folder), /does not match its SHA-256 checksum/);
});

test('refuses an installer that has no checksum, and a listed installer that is missing', () => {
  const folder = folderWith({ 'a.deb': 'one' });
  writeChecksums('linux', folder);
  fs.writeFileSync(path.join(folder, 'b.AppImage'), 'two');
  assert.throws(() => checkChecksums(folder), /have no checksum: b\.AppImage/);
  fs.rmSync(path.join(folder, 'b.AppImage'));
  fs.rmSync(path.join(folder, 'a.deb'));
  assert.throws(() => checkChecksums(folder), /listed in SHA256SUMS-linux\.txt but is missing/);
});

test('refuses a checksum line that points outside the folder or at a file that is not an installer', () => {
  const folder = folderWith({ 'a.deb': 'one' });
  const hash = '0'.repeat(64);
  fs.writeFileSync(path.join(folder, 'SHA256SUMS-linux.txt'), `${hash}  ../outside.deb\n`);
  assert.throws(() => checkChecksums(folder), /not an installer here/);
  fs.writeFileSync(path.join(folder, 'SHA256SUMS-linux.txt'), `${hash}  notes.txt\n`);
  assert.throws(() => checkChecksums(folder), /not an installer here/);
  fs.writeFileSync(path.join(folder, 'SHA256SUMS-linux.txt'), 'not a checksum\n');
  assert.throws(() => checkChecksums(folder), /not a SHA-256 checksum/);
});

test('refuses a folder with no installers or no checksum file, and an unknown system', () => {
  const empty = folderWith({ 'notes.txt': 'x' });
  assert.deepEqual(installersIn(empty), []);
  assert.throws(() => writeChecksums('mac', empty), /No desktop installers/);
  assert.throws(() => checkChecksums(empty), /No SHA256SUMS file/);
  assert.throws(() => writeChecksums('android', empty), /Choose win, mac or linux/);
});

test('the installer workflow writes and checks checksums, and publishes only checked installers after the Intel Mac check', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', WORKFLOW), 'utf8');
  assert.ok(workflow.includes(`node scripts/installer-checksums.js write \${{ matrix.platform }} ${RELEASE_FOLDER}`));
  assert.ok(workflow.includes(`node scripts/installer-checksums.js check ${RELEASE_FOLDER}`));
  const intel = workflow.slice(workflow.indexOf('\n  intel-mac:'), workflow.indexOf('\n  publish:'));
  assert.ok(intel.includes(`node scripts/installer-checksums.js check ${RELEASE_FOLDER}`));
  const publish = workflow.slice(workflow.indexOf('\n  publish:'));
  assert.match(publish, /needs: \[build, intel-mac\]/);
  assert.match(publish, /github\.ref == 'refs\/heads\/main'/);
  assert.match(publish, /github\.actor == github\.repository_owner/);
  assert.match(publish, /sha256sum --strict -c/);
  assert.match(publish, /files: publish\/\*/);
  assert.doesNotMatch(publish, /files: release\/\*\*/);
});
