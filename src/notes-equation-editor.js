// Keeps this script's names out of the scope that all page scripts share.
(() => {
'use strict';

const MAX_EQUATION_SOURCE_LENGTH = 500;

const TOKENS = Object.freeze({
  fraction: '\\frac{}{}',
  root: '\\sqrt{}',
  power: '^{}',
  subscript: '_{}',
  alpha: '\\alpha',
  pi: '\\pi',
  sum: '\\sum',
  integral: '\\int',
  times: '\\times',
  lessEqual: '\\leq',
  infinity: '\\infty'
});

const ALLOWED_TOKENS = new Set(Object.values(TOKENS));

function insertToken(source, selectionStart, selectionEnd, token) {
  if (typeof source !== 'string') {
    throw new TypeError('Equation notation must be text.');
  }
  if (source.length > MAX_EQUATION_SOURCE_LENGTH) {
    throw new RangeError('Equation notation must be 500 characters or fewer.');
  }
  if (typeof token !== 'string' || !ALLOWED_TOKENS.has(token)) {
    throw new TypeError('Unsupported equation tool token.');
  }
  if (!Number.isInteger(selectionStart) || !Number.isInteger(selectionEnd) ||
      selectionStart < 0 || selectionEnd < selectionStart || selectionEnd > source.length) {
    throw new RangeError('The equation selection range is invalid.');
  }

  const value = source.slice(0, selectionStart) + token + source.slice(selectionEnd);
  if (value.length > MAX_EQUATION_SOURCE_LENGTH) {
    throw new RangeError('Equation notation must be 500 characters or fewer.');
  }

  const placeholder = token.indexOf('{}');
  const cursor = selectionStart + (placeholder >= 0 ? placeholder + 1 : token.length);
  return { value, cursor };
}

const api = Object.freeze({
  TOKENS,
  MAX_EQUATION_SOURCE_LENGTH,
  insertToken
});

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskNotesEquationEditor = api;
})();
