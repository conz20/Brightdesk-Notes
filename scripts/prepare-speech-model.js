#!/usr/bin/env node
'use strict';

// Fetches the pinned speech files before Brightdesk is packaged. Every byte is checked; Brightdesk itself never downloads them.
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const MODEL = require('../src/frame/speech-model.json');

const root = path.resolve(__dirname, '..');
const outputFolder = path.join(root, 'release', 'speech-model');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function checkModel(folder) {
  for (const { name, size, sha256: expected } of MODEL.files) {
    const bytes = fs.readFileSync(path.join(folder, name));
    if (bytes.length !== size || sha256(bytes) !== expected) throw new Error(`The speech file ${name} is not the reviewed one.`);
  }
}

async function prepareSpeechModel(folder = outputFolder) {
  try {
    checkModel(folder);
    return folder;
  } catch {
    // Missing or different files are fetched again below.
  }
  const response = await fetch(MODEL.archive.url);
  if (!response.ok) throw new Error(`The speech files could not be downloaded (${response.status}).`);
  const archive = Buffer.from(await response.arrayBuffer());
  if (sha256(archive) !== MODEL.archive.sha256) throw new Error('The downloaded speech archive is not the reviewed one.');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-speech-'));
  try {
    fs.writeFileSync(path.join(work, 'model.tar.bz2'), archive);
    // The names are relative so that Windows tar does not read a drive letter as a host name.
    const wanted = MODEL.files.map(({ name }) => `${MODEL.archive.folder}/${name}`);
    const unpack = spawnSync('tar', ['-xjf', 'model.tar.bz2', ...wanted], {
      cwd: work,
      stdio: 'inherit'
    });
    if (unpack.error) throw unpack.error;
    if (unpack.status !== 0) throw new Error('The speech archive could not be unpacked.');
    checkModel(path.join(work, MODEL.archive.folder));
    fs.rmSync(folder, { recursive: true, force: true });
    fs.mkdirSync(folder, { recursive: true });
    for (const { name } of MODEL.files) fs.copyFileSync(path.join(work, MODEL.archive.folder, name), path.join(folder, name));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  return folder;
}

module.exports = { checkModel, prepareSpeechModel };

if (require.main === module) {
  prepareSpeechModel().then(
    folder => console.log(`Speech files ready: ${folder}`),
    error => {
      console.error(error.message);
      process.exitCode = 1;
    }
  );
}
