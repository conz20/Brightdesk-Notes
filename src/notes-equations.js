'use strict';

const MAX_EQUATION_LENGTH = 500;
const MAX_SCRIPT_LENGTH = 80;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function readScriptTerm(source, start) {
  let index = start;
  while (index < source.length && /\s/.test(source[index])) index++;
  if (index >= source.length) throw new Error('The equation has an incomplete power or subscript.');

  if (source[index] === '{') {
    const close = source.indexOf('}', index + 1);
    if (close < 0) throw new Error('The equation contains an unclosed script group.');
    const value = source.slice(index + 1, close).trim();
    if (!value || value.length > MAX_SCRIPT_LENGTH || /[{}\u0000-\u001f\u007f]/.test(value)) {
      throw new Error('The equation contains an invalid script group.');
    }
    return { value, end: close + 1 };
  }

  if (source[index] === '}' || source[index] === '^' || source[index] === '_') {
    throw new Error('The equation contains an invalid power or subscript.');
  }

  const remainder = source.slice(index);
  const word = remainder.match(/^[A-Za-z0-9]+/);
  if (word) return { value: word[0], end: index + word[0].length };

  const character = Array.from(remainder)[0];
  if (!character || /[\s{}\u0000-\u001f\u007f]/.test(character)) {
    throw new Error('The equation contains an invalid power or subscript.');
  }
  return { value: character, end: index + character.length };
}

function parseLinearEquation(value) {
  if (typeof value !== 'string') throw new Error('Enter an equation as text.');
  const source = value.trim();
  if (!source) throw new Error('Enter an equation before inserting it.');
  if (source.length > MAX_EQUATION_LENGTH) throw new Error(`An equation must be ${MAX_EQUATION_LENGTH} characters or fewer.`);
  if (/[\u0000-\u001f\u007f]/.test(source)) throw new Error('An equation must fit on one line and cannot contain control characters.');

  let html = '';
  for (let index = 0; index < source.length;) {
    const character = source[index];
    if (character === '^' || character === '_') {
      const script = readScriptTerm(source, index + 1);
      const tag = character === '^' ? 'sup' : 'sub';
      html += `<${tag}>${escapeHtml(script.value)}</${tag}>`;
      index = script.end;
      continue;
    }
    if (character === '{' || character === '}') throw new Error('Use braces only after ^ or _ to group a power or subscript.');
    html += escapeHtml(character);
    index++;
  }
  return { source, html };
}

function isValidEquationSource(value) {
  try {
    parseLinearEquation(value);
    return true;
  } catch {
    return false;
  }
}

function formatLinearEquation(value, labelPrefix = 'Equation: ') {
  const parsed = parseLinearEquation(value);
  const prefix = typeof labelPrefix === 'string' ? labelPrefix : 'Equation: ';
  if (!prefix.trim() || prefix.length > 80 || /[\u0000-\u001f\u007f]/.test(prefix)) {
    throw new Error('The equation accessibility label is invalid.');
  }
  const accessibleLabel = escapeHtml(`${prefix}${parsed.source}`);
  return `<span class="notes-equation" role="math" aria-label="${accessibleLabel}" contenteditable="false">${parsed.html}</span>`;
}

const api = { MAX_EQUATION_LENGTH, formatLinearEquation, isValidEquationSource };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskNotesEquations = api;
