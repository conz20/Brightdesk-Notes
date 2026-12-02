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
  assert.equal(manifest.engines.node, '26.13.1');
  assert.equal(manifest.devDependencies.electron, '45.5.0');
  assert.equal(manifest.devDependencies['electron-builder'], '26.18.1');
  assert.ok(lockedRoot, 'package-lock.json must contain its root package record');
  assert.equal(lockedRoot.devDependencies.electron, manifest.devDependencies.electron);
  assert.equal(lockedRoot.devDependencies['electron-builder'], manifest.devDependencies['electron-builder']);

  const workflowDir = path.join(root, '.github', 'workflows');
  const workflows = fs.readdirSync(workflowDir)
    .filter(file => /\.ya?ml$/i.test(file))
    .map(file => fs.readFileSync(path.join(workflowDir, file), 'utf8'));
  assert.ok(workflows.some(source => /node-version:\s*['"]?26\.13\.1/.test(source)), 'CI must use Node.js 26.13.1');

  if (hasRustManifest(root)) {
    assert.ok(workflows.some(source => /toolchain:\s*1\.100\.1/.test(source)), 'Rust projects must use Rust 1.100.1');
  }
});
