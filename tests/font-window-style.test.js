'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const folder = path.join(__dirname, '..', 'src', 'vendor', 'brightdesk-type-preview', 'ui');

test('the size of the font window is never given to the other dialogs', () => {
  const styles = fs.readFileSync(path.join(folder, 'styles.mjs'), 'utf8');
  const rules = styles.split('\n').filter(line => /\.bd-dialog(?![\w-])/.test(line) && line.includes('{'));
  assert.equal(rules.length, 3);
  for (const rule of rules) assert.match(rule, /^\.bd-type\.bd-dialog/);
  assert.ok(fs.readFileSync(path.join(folder, 'font-menu.mjs'), 'utf8').includes("class: 'bd-type bd-dialog'"), 'the font window carries both names');
});
