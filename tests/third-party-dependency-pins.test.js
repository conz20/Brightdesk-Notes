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
  // npm may nest the override under exceljs or hoist it to the top level; either way
  // ExcelJS must resolve the patched version and no older unzipper may remain.
  const resolved = lock.packages?.['node_modules/exceljs/node_modules/unzipper']
    ?? lock.packages?.['node_modules/unzipper'];
  assert.equal(resolved?.version, '0.12.5');
  const allUnzippers = Object.entries(lock.packages ?? {})
    .filter(([key]) => key.endsWith('node_modules/unzipper'))
    .map(([, entry]) => entry.version);
  assert.deepEqual([...new Set(allUnzippers)], ['0.12.5']);
});
