'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);

test('page scripts load together without clashing in the shared global scope', () => {
  // Classic scripts share one scope: a repeated top-level const stops the whole second file.
  const element = () => new Proxy(function () {}, {
    get: (target, key) => key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? [][Symbol.iterator].bind([]) : element(),
    set: () => true,
    apply: () => element()
  });
  const window = { document: new Proxy({}, { get: () => element() }), localStorage: { getItem: () => null, setItem() {} }, crypto: globalThis.crypto, TextEncoder, TextDecoder, URL, setTimeout, console };
  window.brightdesk = { version: '1.0.0', expectsSavedWork: () => false };
  window.addEventListener ??= () => {};
  window.window = window;
  const context = vm.createContext(window);
  assert.equal(scripts.at(-1), 'app.js');
  for (const script of scripts.slice(0, -1)) {
    assert.doesNotThrow(() => vm.runInContext(fs.readFileSync(path.join(src, script), 'utf8'), context, { filename: script }), script);
  }
  const used = new Set([...fs.readFileSync(path.join(src, 'app.js'), 'utf8').matchAll(/window\.(Brightdesk\w+)(?:\.|;|\?\.)/g)].map(match => match[1]));
  used.delete('BrightdeskNotesEditDiagramSource'); // Defined by app.js itself.
  assert.ok(used.size > 5);
  assert.deepEqual([...used].filter(name => !window[name]), []);
});

test('every element the page scripts look up by ID exists', () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
  const missing = [];
  for (const script of scripts) {
    const source = fs.readFileSync(path.join(src, script), 'utf8');
    const created = new Set([...source.matchAll(/\.id\s*=\s*'([^']+)'/g)].map(match => match[1]));
    for (const [, id, optional] of source.matchAll(/\$\('([^']+)'\)(\?\.)?/g)) {
      if (!optional && !ids.has(id) && !created.has(id)) missing.push(`${script}: ${id}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('settings and product sections are not nested inside the Forms workspace', () => {
  const start = html.indexOf('<section id="forms-wrap"');
  const end = html.indexOf('<section id="planner-wrap"');
  assert.ok(start >= 0 && end > start);
  const forms = html.slice(start, end);
  for (const tag of ['section', 'div', 'form', 'aside']) {
    const opened = forms.match(new RegExp(`<${tag}[\\s>]`, 'g')) || [];
    const closed = forms.match(new RegExp(`</${tag}>`, 'g')) || [];
    assert.equal(opened.length, closed.length, `unbalanced <${tag}> in the Forms workspace`);
  }
});
