const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lock = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package-lock.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

// GHSA-rwwr-mcmf-whxp: plist before 5.0.1 has uncontrolled recursion in its binary parser.
const isFixed = version => {
  const [major, minor, patch] = version.split('.').map(Number);
  return major > 5 || (major === 5 && (minor > 0 || patch >= 1));
};

test('every plist the installer maker uses has the security fix', () => {
  const copies = Object.entries(lock.packages).filter(([where]) => where === 'node_modules/plist' || where.endsWith('/node_modules/plist'));
  assert.ok(copies.length > 0, 'plist is in the lockfile');
  for (const [where, entry] of copies) assert.ok(isFixed(entry.version), `${where} is ${entry.version}`);
});

test('the fixed plist is held in place until the installer maker ships it itself', () => {
  assert.equal(pkg.overrides.plist, '6.0.0');
});
