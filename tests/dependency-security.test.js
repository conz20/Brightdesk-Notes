'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('ExcelJS uses the patched unzipper release and complete locked dependencies', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const packages = lock.packages || {};

  assert.equal(manifest.overrides.exceljs.unzipper, '0.12.5');
  assert.equal(packages['node_modules/exceljs/node_modules/unzipper'].version, '0.12.5');
  assert.equal(packages['node_modules/exceljs/node_modules/unzipper/node_modules/bluebird'].version, '3.7.2');
  assert.equal(packages['node_modules/exceljs/node_modules/unzipper/node_modules/fs-extra'].version, '11.3.1');
});
