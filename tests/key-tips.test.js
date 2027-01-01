'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { codesFor, typedBy } = require('../src/frame/key-tips.js');

const key = (name, code = '') => ({ key: name, code });

test('a name with a first letter of its own has one letter, and names that share one have two', () => {
  assert.deepEqual(codesFor(['Sort', 'Filter', 'Group by']), ['S', 'F', 'G']);
  assert.deepEqual(codesFor(['Sort', 'Share list', 'Filter']), ['SO', 'SL', 'F']);
  assert.deepEqual(codesFor([]), []);
});

test('no letters are used twice, and none are the start of another', () => {
  const names = ['Cut', 'Copy', 'Copy look', 'Column', 'Colour', 'Color', 'Color', 'Bold', 'Élan', '3 columns', '…', 'Paste', 'Paste as', 'P'];
  const codes = codesFor(names);
  assert.ok(
    codes.every(code => /^[A-Z][A-Z1-9]?$/.test(code)),
    codes.join(' ')
  );
  for (const [at, one] of codes.entries())
    for (const [other, two] of codes.entries()) assert.ok(at === other || !two.startsWith(one), `${names[at]} ${one} and ${names[other]} ${two}`);
});

test('35 buttons can share a first letter, and a 36th goes without instead of taking a used one', () => {
  for (const count of [34, 35, 36]) {
    const codes = codesFor(Array.from({ length: count }, () => 'Same'));
    const given = codes.filter(Boolean);
    assert.equal(new Set(given).size, given.length);
    assert.equal(given.length, Math.min(count, 35));
  }
});

test('letters that belong to something else in view are left alone', () => {
  assert.deepEqual(codesFor(['Filter', 'Sort', 'FQ'], ['F', 'Q']), ['I', 'S', 'A']);
});

test('the same buttons always have the same letters', () => {
  const names = ['Add new item', 'Add column', 'Export', 'Edit in grid view'];
  assert.deepEqual(codesFor(names), codesFor([...names]));
});

test('a letter follows the keyboard language, and the place of the key where there are no Latin letters', () => {
  assert.equal(typedBy(key('a', 'KeyQ')), 'A');
  assert.equal(typedBy(key('й', 'KeyQ')), 'Q');
  assert.equal(typedBy(key('&', 'Digit1')), '1');
  assert.equal(typedBy(key('Enter', 'Enter')), '');
  assert.equal(typedBy(key(' ', 'Space')), '');
});

test('the window loads the letters before the shortcuts that start them', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const letters = html.indexOf('"frame/key-tips.js"');
  assert.ok(letters > 0);
  assert.ok(letters < html.indexOf('"frame/shortcuts.js"'));
});
