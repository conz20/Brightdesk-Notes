'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Equations = require('../src/notes-equations');

test('formats linear equations with superscripts and subscripts', () => {
  const html = Equations.formatLinearEquation('E = mc^2 + x_{i+1}');

  assert.match(html, /role="math"/);
  assert.match(html, /aria-label="Equation: E = mc\^2 \+ x_\{i\+1\}"/);
  assert.match(html, /mc<sup>2<\/sup>/);
  assert.match(html, /x<sub>i\+1<\/sub>/);
  assert.match(html, /contenteditable="false"/);
});

test('escapes formula text and accessible labels before returning HTML', () => {
  const html = Equations.formatLinearEquation('<img src=x onerror=alert(1)>');

  assert.ok(!html.includes('<img'));
  assert.ok(!html.includes('onerror='));
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /aria-label="Equation: &lt;img src=x onerror=alert\(1\)&gt;"/);
});

test('supports braced superscripts and subscripts and a translated label prefix', () => {
  const html = Equations.formatLinearEquation('a^{n+1} + b_{k-2}', 'Équation : ');

  assert.match(html, /aria-label="Équation : a\^\{n\+1\} \+ b_\{k-2\}"/);
  assert.match(html, /<sup>n\+1<\/sup>/);
  assert.match(html, /<sub>k-2<\/sub>/);
});

test('rejects empty, multiline, malformed-script and oversized equations', () => {
  for (const value of ['', '   ', 'x^', 'x_{', 'x_{}', 'x^a{b}', 'x\ny', 'x'.repeat(501)]) {
    assert.throws(() => Equations.formatLinearEquation(value), /equation/i, `expected rejection for ${JSON.stringify(value)}`);
  }
});

test('reports valid equation source without throwing', () => {
  assert.equal(Equations.isValidEquationSource('F = ma'), true);
  assert.equal(Equations.isValidEquationSource('x^2 + y_1'), true);
  assert.equal(Equations.isValidEquationSource(''), false);
  assert.equal(Equations.isValidEquationSource('x^'), false);
});
