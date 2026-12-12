'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { texToMathML, MAX_SOURCE_CHARS } = require('../src/notes-math');

test('renders ordinary symbols and common Greek commands as MathML', () => {
  const math = texToMathML('a + \\alpha = 4');
  assert.match(math, /<mi>a<\/mi>/);
  assert.match(math, /<mo>α<\/mo>/);
  assert.match(math, /<mn>4<\/mn>/);
});

test('renders fractions, square roots and indexed roots', () => {
  assert.match(texToMathML('\\frac{a}{b}'), /<mfrac><mrow><mi>a<\/mi><\/mrow><mrow><mi>b<\/mi><\/mrow><\/mfrac>/);
  assert.match(texToMathML('\\sqrt{x}'), /<msqrt>/);
  assert.match(texToMathML('\\sqrt[3]{x}'), /<mroot>/);
});

test('attaches subscript and superscript markers to their base', () => {
  assert.match(texToMathML('x_i^2'), /<msubsup><mi>x<\/mi><mi>i<\/mi><mn>2<\/mn><\/msubsup>/);
  assert.match(texToMathML('\\sum_{i=1}^{n}'), /<msubsup>/);
});

test('keeps text and unknown commands as safely escaped literal content', () => {
  const math = texToMathML('\\text{A < B} + \\unknown');
  assert.match(math, /A &lt; B/);
  assert.match(math, /\\unknown/);
  assert.doesNotMatch(math, /<script|onload=/i);
});

test('rejects empty, oversized, over-nested and unclosed equations', () => {
  assert.throws(() => texToMathML('   '), /Enter an equation/);
  assert.throws(() => texToMathML('x'.repeat(MAX_SOURCE_CHARS + 1)), /characters or fewer/);
  assert.throws(() => texToMathML('\\frac{a}'), /unclosed group|missing its argument/);
  assert.throws(() => texToMathML('{'.repeat(30) + 'x' + '}'.repeat(30)), /nested too deeply/);
});
