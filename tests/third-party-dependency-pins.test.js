'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));

test('ExcelJS resolves the patched nested unzipper version', () => {
  assert.equal(manifest.overrides?.exceljs?.unzipper, '0.12.5');
  assert.equal(lock.packages?.['node_modules/exceljs/node_modules/unzipper']?.version, '0.12.5');
});
