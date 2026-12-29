'use strict';

// Writes and checks the SHA-256 checksums of the desktop installers in one folder, in the same format as
// `sha256sum`, so a customer can confirm a download is the one that was built and tested.
//
//   node scripts/installer-checksums.js write <win|mac|linux> <folder>   writes <folder>/SHA256SUMS-<platform>.txt
//   node scripts/installer-checksums.js check <folder>                    checks every SHA256SUMS-*.txt in <folder>

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PLATFORMS = ['win', 'mac', 'linux'];
const INSTALLER = /\.(exe|dmg|pkg|zip|AppImage|deb)$/;
const SUMS_FILE = /^SHA256SUMS-(win|mac|linux)\.txt$/;
const LINE = /^([0-9a-f]{64}) {2}(.+)$/;

function installersIn(folder) {
  return fs.readdirSync(folder, { withFileTypes: true })
    .filter(entry => entry.isFile() && INSTALLER.test(entry.name))
    .map(entry => entry.name)
    .sort();
}

function sha256Of(file) {
  const hash = crypto.createHash('sha256');
  const buffer = Buffer.alloc(1024 * 1024);
  const fd = fs.openSync(file, 'r');
  try {
    let read;
    while ((read = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, read));
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function writeChecksums(platform, folder) {
  if (!PLATFORMS.includes(platform)) throw new Error(`Choose win, mac or linux, not ${platform}.`);
  const names = installersIn(folder);
  if (names.length === 0) throw new Error(`No desktop installers were found in ${folder}.`);
  const file = path.join(folder, `SHA256SUMS-${platform}.txt`);
  fs.writeFileSync(file, names.map(name => `${sha256Of(path.join(folder, name))}  ${name}`).join('\n') + '\n');
  return { file, names };
}

function checkChecksums(folder) {
  const sumsFiles = fs.readdirSync(folder).filter(name => SUMS_FILE.test(name)).sort();
  if (sumsFiles.length === 0) throw new Error(`No SHA256SUMS file was found in ${folder}.`);
  const listed = new Set();
  for (const sumsFile of sumsFiles) {
    const lines = fs.readFileSync(path.join(folder, sumsFile), 'utf8').split('\n').filter(Boolean);
    if (lines.length === 0) throw new Error(`${sumsFile} lists no installers.`);
    for (const line of lines) {
      const match = LINE.exec(line);
      if (!match) throw new Error(`${sumsFile} has a line that is not a SHA-256 checksum: ${line}`);
      const [, expected, name] = match;
      if (name !== path.basename(name) || !INSTALLER.test(name)) throw new Error(`${sumsFile} names a file that is not an installer here: ${name}`);
      if (listed.has(name)) throw new Error(`${name} is listed twice.`);
      const file = path.join(folder, name);
      if (!fs.existsSync(file)) throw new Error(`${name} is listed in ${sumsFile} but is missing.`);
      if (sha256Of(file) !== expected) throw new Error(`${name} does not match its SHA-256 checksum in ${sumsFile}.`);
      listed.add(name);
    }
  }
  const unlisted = installersIn(folder).filter(name => !listed.has(name));
  if (unlisted.length > 0) throw new Error(`These installers have no checksum: ${unlisted.join(', ')}.`);
  return { sumsFiles, names: [...listed].sort() };
}

if (require.main === module) {
  try {
    const [command, ...rest] = process.argv.slice(2);
    if (command === 'write' && rest.length === 2) {
      const { file, names } = writeChecksums(rest[0], rest[1]);
      console.log(`Wrote ${path.basename(file)} for ${names.length} installer(s): ${names.join(', ')}`);
    } else if (command === 'check' && rest.length === 1) {
      const { sumsFiles, names } = checkChecksums(rest[0]);
      console.log(`Checked ${names.length} installer(s) against ${sumsFiles.join(', ')}: every SHA-256 checksum matches.`);
    } else {
      throw new Error('Usage: installer-checksums.js write <win|mac|linux> <folder> | check <folder>');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkChecksums, installersIn, sha256Of, writeChecksums };
