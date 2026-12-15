// Keeps this script's names out of the scope that all page scripts share.
(() => {
'use strict';

const MAX_EQUATION_LENGTH = 500;
const MAX_SCRIPT_LENGTH = 160;
const MAX_EQUATION_NESTING = 8;

const SYMBOLS = Object.freeze({
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ',
  lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
  phi: 'φ', varphi: 'ϕ', psi: 'ψ', omega: 'ω', chi: 'χ', kappa: 'κ', nu: 'ν', xi: 'ξ', zeta: 'ζ', eta: 'η', varepsilon: 'ϵ', ell: 'ℓ',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  times: '×', cdot: '·', div: '÷', pm: '±',
  leq: '≤', geq: '≥', neq: '≠', approx: '≈',
  in: '∈', notin: '∉', infinity: '∞', infty: '∞',
  forall: '∀', exists: '∃', land: '∧', lor: '∨',
  subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cap: '∩', cup: '∪',
  equiv: '≡', propto: '∝', perp: '⊥', parallel: '∥', degree: '°',
  to: '→', leftarrow: '←', rightarrow: '→',
  partial: '∂', nabla: '∇', sum: '∑', prod: '∏', int: '∫'
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function readBracedGroup(source, start) {
  if (source[start] !== '{') throw new Error('Equation fractions, roots and grouped scripts need braces.');
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return { value: source.slice(start + 1, index), end: index + 1 };
    }
  }
  throw new Error('The equation contains an unclosed group.');
}

function readArgument(source, start) {
  let index = start;
  while (index < source.length && /\s/.test(source[index])) index += 1;
  const group = readBracedGroup(source, index);
  if (!group.value.trim()) throw new Error('Equation fraction and root arguments cannot be empty.');
  return group;
}

function readScriptTerm(source, start) {
  let index = start;
  while (index < source.length && /\s/.test(source[index])) index += 1;
  if (index >= source.length) throw new Error('The equation has an incomplete power or subscript.');

  if (source[index] === '{') {
    const group = readBracedGroup(source, index);
    if (!group.value.trim() || group.value.length > MAX_SCRIPT_LENGTH) {
      throw new Error('The equation contains an invalid script group.');
    }
    return { value: group.value, end: group.end };
  }
  if (source[index] === '}' || source[index] === '^' || source[index] === '_') {
    throw new Error('The equation contains an invalid power or subscript.');
  }
  if (source[index] === '\\') {
    const command = source.slice(index + 1).match(/^[A-Za-z]+/);
    if (!command) throw new Error('The equation contains an invalid command.');
    const name = command[0];
    const commandEnd = index + 1 + name.length;
    if (name === 'frac') {
      const numerator = readArgument(source, commandEnd);
      const denominator = readArgument(source, numerator.end);
      return { value: source.slice(index, denominator.end), end: denominator.end };
    }
    if (name === 'sqrt' || name === 'text' || name === 'mathrm') {
      const argument = readArgument(source, commandEnd);
      return { value: source.slice(index, argument.end), end: argument.end };
    }
    return { value: source.slice(index, commandEnd), end: commandEnd };
  }

  const word = source.slice(index).match(/^[A-Za-z0-9]+/);
  if (word) return { value: word[0], end: index + word[0].length };
  const character = Array.from(source.slice(index))[0];
  if (!character || /[\s{}\u0000-\u001f\u007f]/.test(character)) {
    throw new Error('The equation contains an invalid power or subscript.');
  }
  return { value: character, end: index + character.length };
}

function parseEquationFragment(source, nesting = 0) {
  if (nesting > MAX_EQUATION_NESTING) {
    throw new Error('Equation nesting is too deep.');
  }
  let html = '';
  for (let index = 0; index < source.length;) {
    const character = source[index];

    if (character === '^' || character === '_') {
      const script = readScriptTerm(source, index + 1);
      const tag = character === '^' ? 'sup' : 'sub';
      html += '<' + tag + '>' + parseEquationFragment(script.value, nesting + 1) + '</' + tag + '>';
      index = script.end;
      continue;
    }

    if (character === '\\') {
      const command = source.slice(index + 1).match(/^[A-Za-z]+/);
      if (!command) throw new Error('The equation contains an incomplete command.');
      const name = command[0];
      index += name.length + 1;
      if (name === 'frac') {
        const numerator = readArgument(source, index);
        const denominator = readArgument(source, numerator.end);
        html += '<span class="notes-equation-fraction"><span class="notes-equation-numerator">' +
          parseEquationFragment(numerator.value, nesting + 1) +
          '</span><span class="notes-equation-denominator">' +
          parseEquationFragment(denominator.value, nesting + 1) + '</span></span>';
        index = denominator.end;
        continue;
      }
      if (name === 'sqrt') {
        const radicand = readArgument(source, index);
        html += '<span class="notes-equation-root"><span class="notes-equation-radical">√</span>' +
          '<span class="notes-equation-radicand">' + parseEquationFragment(radicand.value, nesting + 1) +
          '</span></span>';
        index = radicand.end;
        continue;
      }
      if (name === 'text' || name === 'mathrm') {
        const argument = readArgument(source, index);
        html += '<span class="notes-equation-text">' + escapeHtml(argument.value) + '</span>';
        index = argument.end;
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(SYMBOLS, name)) {
        throw new Error('Unsupported equation command: ' + name + '.');
      }
      html += escapeHtml(SYMBOLS[name]);
      continue;
    }

    if (character === '{' || character === '}') {
      throw new Error('Equation braces are only valid after ^, _, \\frac, \\sqrt, \\text or \\mathrm.');
    }
    html += escapeHtml(character);
    index += 1;
  }
  return html;
}

function parseLinearEquation(value) {
  if (typeof value !== 'string') throw new Error('Enter an equation as text.');
  const source = value.trim();
  if (!source) throw new Error('Enter an equation before inserting it.');
  if (source.length > MAX_EQUATION_LENGTH) throw new Error('An equation must be ' + MAX_EQUATION_LENGTH + ' characters or fewer.');
  if (/[\u0000-\u001f\u007f]/.test(source)) throw new Error('An equation must fit on one line and cannot contain control characters.');
  const html = parseEquationFragment(source);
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
  const accessibleLabel = escapeHtml(prefix + parsed.source);
  return '<span class="notes-equation" role="math" aria-label="' + accessibleLabel + '" contenteditable="false">' +
    parsed.html + '</span>';
}

const api = {
  MAX_EQUATION_LENGTH,
  MAX_SCRIPT_LENGTH,
  MAX_EQUATION_NESTING,
  formatLinearEquation,
  isValidEquationSource
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskNotesEquations = api;
})();
