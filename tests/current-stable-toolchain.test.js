'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function hasRustManifest(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === 'Cargo.toml') return true;
    if (entry.isDirectory() && !['.git', 'node_modules', 'target', 'dist', 'build', 'coverage'].includes(entry.name)) {
      if (hasRustManifest(path.join(directory, entry.name))) return true;
    }
  }
  return false;
}

test('package manifest, dependency lock and CI use current stable Brightdesk toolchains', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const lockedRoot = lock.packages && lock.packages[''];
  const packages = lock.packages || {};

  assert.equal(manifest.engines.node, '26.14.0');
  assert.equal(manifest.devDependencies.electron, '45.6.1');
  assert.equal(manifest.devDependencies['electron-builder'], '26.18.1');
  assert.equal(manifest.dependencies['fast-xml-parser'], '5.12.1');
  assert.equal(manifest.dependencies.mammoth, '1.13.0');
  assert.equal(manifest.overrides['cross-spawn'], '7.1.2');
  assert.equal(manifest.overrides.exceljs.uuid, '11.1.1');
  assert.equal(manifest.overrides['builder-util-runtime'], '9.7.1');
  assert.equal(manifest.overrides.exceljs.unzipper, '0.12.5');
  assert.equal(manifest.overrides['minimatch@^10.2.5'], '11.0.10');
  assert.equal(manifest.overrides['minimatch@^9.0.3'], '11.0.10');
  assert.equal(manifest.overrides.tar, '8.0.4');

  assert.ok(lockedRoot, 'package-lock.json must contain its root package record');
  assert.equal(lockedRoot.engines.node, manifest.engines.node);
  assert.equal(lockedRoot.devDependencies.electron, manifest.devDependencies.electron);
  assert.equal(lockedRoot.devDependencies['electron-builder'], manifest.devDependencies['electron-builder']);
  assert.equal(packages['node_modules/electron'].version, '45.6.1');
  assert.equal(packages['node_modules/electron-builder'].version, '26.18.1');
  assert.equal(packages['node_modules/cross-spawn'].version, '7.1.2');
  assert.equal(packages['node_modules/fast-xml-parser'].version, '5.12.1');
  assert.equal(packages['node_modules/minimatch'].version, '11.0.10');
  assert.equal(packages['node_modules/uuid'].version, '11.1.1');
  assert.equal(packages['node_modules/tar'].version, '8.0.4');
  assert.equal(packages['node_modules/mammoth'].version, '1.13.0');
  assert.equal(packages['node_modules/builder-util-runtime'].version, '9.7.1');
  assert.equal(packages['node_modules/electron-updater/node_modules/builder-util-runtime'], undefined);
  assert.equal(packages['node_modules/exceljs/node_modules/unzipper'].version, '0.12.5');
  assert.equal(packages['node_modules/exceljs/node_modules/unzipper/node_modules/bluebird'].version, '3.7.2');
  assert.equal(packages['node_modules/exceljs/node_modules/unzipper/node_modules/fs-extra'].version, '11.3.1');

  const workflowDir = path.join(root, '.github', 'workflows');
  const workflows = fs.readdirSync(workflowDir)
    .filter(file => /\.ya?ml$/i.test(file))
    .map(file => fs.readFileSync(path.join(workflowDir, file), 'utf8'));
  assert.ok(workflows.some(source => /node-version:\s*['"]?26\.14\.0/.test(source)), 'CI must use Node.js 26.14.0');

  if (hasRustManifest(root)) {
    assert.ok(workflows.some(source => /toolchain:\s*1\.100\.1/.test(source)), 'Rust projects must use Rust 1.100.1');
  }
});
