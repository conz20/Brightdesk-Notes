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
  assert.ok(!/<[^>]+\\sonerror=/.test(html), 'literal input must not create an HTML event-handler attribute');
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


test('formats safe stacked fractions with nested numerator and denominator expressions', () => {
  const html = Equations.formatLinearEquation('\\frac{a^2 + 1}{b_1 + 3}');
  assert.match(html, /notes-equation-fraction/);
  assert.match(html, /notes-equation-numerator/);
  assert.match(html, /notes-equation-denominator/);
  assert.match(html, /<sup>2<\/sup>/);
  assert.match(html, /<sub>1<\/sub>/);
});

test('formats square roots and common Greek letters and operators', () => {
  const html = Equations.formatLinearEquation('\\sqrt{x^2} + \\alpha + \\theta \\times \\pi \\leq \\infty');
  assert.match(html, /notes-equation-root/);
  assert.match(html, /notes-equation-radicand/);
  assert.match(html, /√/);
  assert.match(html, /α/);
  assert.match(html, /θ/);
  assert.match(html, /×/);
  assert.match(html, /π/);
  assert.match(html, /≤/);
  assert.match(html, /∞/);
});

test('supports nested fractions and roots within superscripts and subscripts', () => {
  const html = Equations.formatLinearEquation('x^{\\frac{a}{b}} + \\sqrt{y_{i+1}}');
  assert.match(html, /<sup><span class="notes-equation-fraction">/);
  assert.match(html, /<sub>i\+1<\/sub>/);
  assert.match(html, /notes-equation-radicand/);
});

test('rejects unsupported TeX commands, missing fraction arguments and excessive nesting', () => {
  for (const value of ['\\unknown{x}', '\\frac{a}', '\\sqrt{x', 'x^{a^{b^{c^{d^{e^{f^{g^{h^{i}}}}}}}}}']) {
    assert.throws(() => Equations.formatLinearEquation(value), /equation|command|fraction|root|nesting/i);
  }
});
