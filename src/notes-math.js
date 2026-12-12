'use strict';
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesMath = api;
})(typeof window !== 'undefined' ? window : globalThis, function() {
  const MAX_SOURCE_CHARS = 3000;
  const MAX_NESTING = 24;
  const SYMBOLS = {
    alpha:'α', beta:'β', gamma:'γ', delta:'δ', epsilon:'ε', varepsilon:'ϵ',
    zeta:'ζ', eta:'η', theta:'θ', vartheta:'ϑ', iota:'ι', kappa:'κ',
    lambda:'λ', mu:'μ', nu:'ν', xi:'ξ', pi:'π', varpi:'ϖ', rho:'ρ',
    sigma:'σ', varsigma:'ς', tau:'τ', upsilon:'υ', phi:'φ', varphi:'ϕ',
    chi:'χ', psi:'ψ', omega:'ω', Gamma:'Γ', Delta:'Δ', Theta:'Θ',
    Lambda:'Λ', Xi:'Ξ', Pi:'Π', Sigma:'Σ', Upsilon:'Υ', Phi:'Φ',
    Psi:'Ψ', Omega:'Ω', times:'×', cdot:'·', div:'÷', pm:'±', mp:'∓',
    leq:'≤', geq:'≥', neq:'≠', approx:'≈', equiv:'≡', infty:'∞',
    partial:'∂', nabla:'∇', degree:'°', forall:'∀', exists:'∃',
    in:'∈', notin:'∉', subset:'⊂', subseteq:'⊆', cup:'∪', cap:'∩',
    to:'→', rightarrow:'→', leftarrow:'←', leftrightarrow:'↔',
    Rightarrow:'⇒', Leftarrow:'⇐', mapsto:'↦', ell:'ℓ', hbar:'ℏ',
    sum:'∑', prod:'∏', int:'∫', ldots:'…', cdots:'⋯'
  };
  const OPERATOR_CHARS = new Set('+-−=<>*/(),.[]|:;!%');
  const escapeXml = value => String(value).replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'
  })[ch]);
  const tag = (name, content) => `<${name}>${content}</${name}>`;
  const row = content => tag('mrow', content);

  class Parser {
    constructor(source) { this.source = source; this.index = 0; }
    peek() { return this.source[this.index] || ''; }
    skipSpace() { while (/\s/.test(this.peek()) && this.peek()) this.index += 1; }
    parse() {
      const content = this.parseRow('', 0);
      if (this.index < this.source.length) throw new Error('The equation contains an unmatched closing group.');
      return `<math><mrow>${content || '<mrow></mrow>'}</mrow></math>`;
    }
    parseRow(stop, depth) {
      if (depth > MAX_NESTING) throw new Error('The equation is nested too deeply.');
      let output = '';
      while (this.index < this.source.length) {
        this.skipSpace();
        const ch = this.peek();
        if (!ch) break;
        if (stop && ch === stop) { this.index += 1; return output; }
        if (ch === '}' || ch === ']') break;
        const base = this.parseAtom(depth);
        output += this.parseScripts(base, depth);
      }
      if (stop) throw new Error('The equation has an unclosed group.');
      return output;
    }
    parseArgument(depth) {
      this.skipSpace();
      if (this.peek() === '{') {
        this.index += 1;
        return row(this.parseRow('}', depth + 1));
      }
      if (!this.peek()) throw new Error('An equation command is missing its argument.');
      const base = this.parseAtom(depth + 1);
      return this.parseScripts(base, depth + 1);
    }
    parseScripts(base, depth) {
      let sub = null, sup = null;
      while (true) {
        this.skipSpace();
        const marker = this.peek();
        if (marker !== '_' && marker !== '^') break;
        this.index += 1;
        const argument = this.parseArgument(depth + 1);
        if (marker === '_') sub = argument; else sup = argument;
      }
      if (sub !== null && sup !== null) return `<msubsup>${base}${sub}${sup}</msubsup>`;
      if (sub !== null) return `<msub>${base}${sub}</msub>`;
      if (sup !== null) return `<msup>${base}${sup}</msup>`;
      return base;
    }
    parseAtom(depth) {
      if (depth > MAX_NESTING) throw new Error('The equation is nested too deeply.');
      const ch = this.peek();
      if (ch === '{') { this.index += 1; return row(this.parseRow('}', depth + 1)); }
      if (ch === '\\') return this.parseCommand(depth);
      if (/[0-9]/.test(ch)) {
        let value = '';
        while (/[0-9.]/.test(this.peek()) && this.peek()) value += this.source[this.index++];
        return tag('mn', escapeXml(value));
      }
      if (/[A-Za-z]/.test(ch)) return tag('mi', escapeXml(this.source[this.index++]));
      if (OPERATOR_CHARS.has(ch)) { this.index += 1; return tag('mo', escapeXml(ch)); }
      this.index += 1;
      return tag('mtext', escapeXml(ch));
    }
    parseCommand(depth) {
      this.index += 1;
      if (!this.peek()) return tag('mtext', '\\');
      if (!/[A-Za-z]/.test(this.peek())) {
        const escaped = this.source[this.index++];
        const aliases = { '{':'{', '}':'}', '%':'%', '$':'$', '#':'#', '_':'_', '&':'&', ',':'', ';':'', '!':'', ' ':' ' };
        const value = Object.hasOwn(aliases, escaped) ? aliases[escaped] : escaped;
        return value ? tag('mo', escapeXml(value)) : '<mspace width="0.2em"></mspace>';
      }
      let command = '';
      while (/[A-Za-z]/.test(this.peek()) && this.peek()) command += this.source[this.index++];
      if (command === 'frac') {
        const numerator = this.parseArgument(depth + 1);
        const denominator = this.parseArgument(depth + 1);
        return `<mfrac>${numerator}${denominator}</mfrac>`;
      }
      if (command === 'sqrt') {
        this.skipSpace();
        if (this.peek() === '[') {
          this.index += 1;
          const index = row(this.parseRow(']', depth + 1));
          const radicand = this.parseArgument(depth + 1);
          return `<mroot>${radicand}${index}</mroot>`;
        }
        return `<msqrt>${this.parseArgument(depth + 1)}</msqrt>`;
      }
      if (command === 'text') {
        this.skipSpace();
        if (this.peek() !== '{') return tag('mtext', '\\text');
        this.index += 1;
        let value = '', nesting = 1;
        while (this.index < this.source.length && nesting) {
          const next = this.source[this.index++];
          if (next === '{') nesting += 1;
          else if (next === '}') { nesting -= 1; if (!nesting) break; }
          if (nesting) value += next;
        }
        if (nesting) throw new Error('The equation has unclosed text.');
        return tag('mtext', escapeXml(value));
      }
      if (command === 'left' || command === 'right') {
        this.skipSpace();
        if (!this.peek()) return '';
        const delimiter = this.source[this.index++];
        return delimiter === '.' ? '' : tag('mo', escapeXml(delimiter));
      }
      if (Object.hasOwn(SYMBOLS, command)) return tag('mo', escapeXml(SYMBOLS[command]));
      return tag('mtext', escapeXml('\\' + command));
    }
  }

  function texToMathML(source) {
    const input = String(source ?? '').trim();
    if (!input) throw new Error('Enter an equation first.');
    if (input.length > MAX_SOURCE_CHARS) throw new Error(`Equations must be ${MAX_SOURCE_CHARS} characters or fewer.`);
    return new Parser(input).parse();
  }

  return { MAX_SOURCE_CHARS, MAX_NESTING, texToMathML };
});
