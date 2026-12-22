const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lock = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package-lock.json'), 'utf8'));

// GHSA-fp33-4hh4-xjj5: mammoth 1.3.0 to 1.12.2 can hang on a crafted style map when opening Word files.
const isFixed = version => {
  const [major, minor] = version.split('.').map(Number);
  return major > 1 || (major === 1 && minor >= 13);
};

test('the Word file reader has the style-map security fix', () => {
  const entry = lock.packages['node_modules/mammoth'];
  assert.ok(entry, 'mammoth is in the lockfile');
  assert.ok(isFixed(entry.version), `mammoth is ${entry.version}`);
});
