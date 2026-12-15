'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { TOKENS, insertToken, MAX_EQUATION_SOURCE_LENGTH } = require('../src/notes-equation-editor');

test('inserts a fraction template and places the cursor inside its numerator', () => {
  const result = insertToken('x + y', 4, 4, TOKENS.fraction);
  assert.equal(result.value, 'x + \\frac{}{}y');
  assert.equal(result.cursor, 10);
});

test('inserts a root template and places the cursor inside the radicand', () => {
  const result = insertToken('=', 1, 1, TOKENS.root);
  assert.equal(result.value, '=\\sqrt{}');
  assert.equal(result.cursor, 7);
});

test('inserts powers and subscripts with the cursor inside the empty group', () => {
  const power = insertToken('x', 1, 1, TOKENS.power);
  const subscript = insertToken('x', 1, 1, TOKENS.subscript);
  assert.equal(power.value, 'x^{}');
  assert.equal(power.cursor, 3);
  assert.equal(subscript.value, 'x_{}');
  assert.equal(subscript.cursor, 3);
});

test('inserts symbol tokens with the cursor after the symbol command', () => {
  const result = insertToken('a', 1, 1, TOKENS.alpha);
  assert.equal(result.value, 'a\\alpha');
  assert.equal(result.cursor, result.value.length);
});

test('replaces the selected notation range without changing surrounding text', () => {
  const result = insertToken('a + old + b', 4, 7, TOKENS.pi);
  assert.equal(result.value, 'a + \\pi + b');
  assert.equal(result.cursor, 7);
});

test('rejects unsupported tokens and invalid selection ranges', () => {
  assert.throws(() => insertToken('x', 1, 1, '<script>'), /unsupported equation tool/i);
  assert.throws(() => insertToken('x', -1, 0, TOKENS.alpha), /selection range/i);
  assert.throws(() => insertToken('x', 1, 0, TOKENS.alpha), /selection range/i);
  assert.throws(() => insertToken('x', 0, 2, TOKENS.alpha), /selection range/i);
});

test('keeps inserted notation within the equation parser size limit', () => {
  const source = 'x'.repeat(MAX_EQUATION_SOURCE_LENGTH);
  assert.throws(() => insertToken(source, source.length, source.length, TOKENS.alpha), /500 characters/i);
  assert.throws(() => insertToken('x'.repeat(MAX_EQUATION_SOURCE_LENGTH + 1), 1, 1, TOKENS.alpha), /500 characters/i);
});

