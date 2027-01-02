'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { letters } = require('../src/notes-key-tips');

test('each command gets a letter from its own name where that is possible', () => {
  assert.deepEqual(letters(['Paste', 'Cut', 'Copy', 'Format Painter']), ['P', 'C', 'O', 'F']);
  assert.deepEqual(letters(['Heading 1', 'Heading 2']), ['H', 'E']);
  // A name without Latin letters still gets one.
  assert.deepEqual(letters(['123', '日本']), ['A', 'B']);
  assert.deepEqual(letters([]), []);
  // A familiar letter goes to its command first, whatever stands before it.
  assert.deepEqual(letters(['Bulleted list', 'Bold', 'Underline'], [undefined, 'B', 'U']), ['L', 'B', 'U']);
});

test('no two commands share a tip, and no tip is the beginning of another one', () => {
  for (const count of [1, 26, 27, 40, 51, 52, 90, 200]) {
    const tips = letters(Array.from({ length: count }, (_, index) => `Command ${index}`));
    assert.equal(new Set(tips).size, count, `${count} commands`);
    for (const tip of tips) {
      assert.match(tip, /^[A-Z]{1,2}$/);
      assert.ok(!tips.some(other => other !== tip && other.startsWith(tip)), `${tip} of ${count}`);
    }
  }
});
