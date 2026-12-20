'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { BASE_TRANSLATION_KEYS } = require('../src/language-service');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
const notesWindowCss = fs.readFileSync(path.join(root, 'src', 'notes-product-window.css'), 'utf8');
const provenancePath = path.join(root, 'src', 'vendor', 'brightdesk-design-system', 'UPSTREAM.json');
const languageRoot = path.join(root, 'src', 'languages');
const vendorRoot = path.join(root, 'src', 'vendor', 'brightdesk-design-system');

function gitBlobSha(bytes) {
  const header = Buffer.from('blob ' + bytes.length + '\0');
  return createHash('sha1').update(Buffer.concat([header, bytes])).digest('hex');
}

test('Notes vendors the exact pinned Brightdesk design tokens and product-window shell', () => {
  const provenance = JSON.parse(fs.readFileSync(provenancePath, 'utf8'));
  assert.equal(provenance.repository, 'conz20/Brightdesk-Design-System');
  assert.equal(provenance.commit, '412995548c6b641ff744bf784e55d3fad2825824');

  for (const [sourcePath, localPath] of [
    ['css/tokens.css', 'tokens.css'],
    ['css/product-window.css', 'product-window.css']
  ]) {
    const entry = provenance.files[sourcePath];
    assert.ok(entry, sourcePath + ' provenance exists');
    assert.equal(entry.path, 'src/vendor/brightdesk-design-system/' + localPath);
    const bytes = fs.readFileSync(path.join(vendorRoot, localPath));
    assert.equal(gitBlobSha(bytes), entry.gitBlobSha, sourcePath + ' matches its pinned upstream Git blob');
  }
});

test('Notes loads canonical local tokens and shell before Notes-specific product-window overrides', () => {
  const tags = [
    'vendor/brightdesk-design-system/tokens.css',
    'vendor/brightdesk-design-system/product-window.css',
    'notes-product-window.css',
    'motion.css'
  ].map(name => '<link rel="stylesheet" href="' + name + '"');
  let previous = -1;
  for (const tag of tags) {
    const current = html.indexOf(tag);
    assert.ok(current > previous, tag + ' appears in the required local stylesheet order');
    previous = current;
    assert.doesNotMatch(tag, /https?:\/\//);
  }
  assert.match(html, /connect-src 'none'/, 'offline Notes renderer remains network-disabled');
});

test('only the Notes product launch activates the shared product-window shell', () => {
  assert.match(app, /if\s*\(launchAppId\s*===\s*['"]notes['"]\)\s*\{[^}]*classList\.add\(['"]is-product-window['"]\)/s);
  assert.match(app, /sidebar-toggle/);
});

test('Notes navigation collapse control is initially hidden from the Suite and is labelled accessibly', () => {
  const sidebar = html.match(/<aside[^>]*class="sidebar"[^>]*>/);
  assert.ok(sidebar, 'outer product navigation exists');
  assert.match(sidebar[0], /id="product-navigation"/);
  const toggle = html.match(/<button[^>]*id="sidebar-toggle"[^>]*>/);
  assert.ok(toggle, 'navigation toggle exists');
  assert.match(toggle[0], /type="button"/);
  assert.match(toggle[0], /aria-controls="product-navigation"/);
  assert.match(toggle[0], /aria-expanded="true"/);
  assert.match(toggle[0], /aria-label="Collapse product navigation"/);
  assert.match(toggle[0], /hidden/);
  assert.match(html, /data-sidebar-toggle-icon/);
});

test('navigation collapse updates the visual state and accessible expanded state together', () => {
  const match = app.match(/function setProductNavigationCompact\(collapsed\)\s*\{[\s\S]*?\n\}/);
  assert.ok(match, 'navigation state helper exists');

  const classes = new Set();
  const attrs = {};
  const icon = { textContent: '‹' };
  const sidebar = {
    classList: {
      toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); }
    }
  };
  const toggle = {
    hidden: true,
    title: '',
    setAttribute(name, value) { attrs[name] = value; },
    querySelector(selector) { return selector === '[data-sidebar-toggle-icon]' ? icon : null; }
  };
  const context = {
    document: { querySelector(selector) { return selector === '.sidebar' ? sidebar : null; } },
    $(id) { return id === 'sidebar-toggle' ? toggle : null; },
    t(key) { return ({ 'notes.navigationCollapse': 'Collapse product navigation', 'notes.navigationExpand': 'Expand product navigation' })[key] || key; }
  };
  vm.runInNewContext(match[0] + '; setProductNavigationCompact', context);
  const setCompact = vm.runInNewContext('setProductNavigationCompact', context);

  assert.equal(setCompact(true), true);
  assert.equal(classes.has('is-compact'), true);
  assert.equal(attrs['aria-expanded'], 'false');
  assert.equal(attrs['aria-label'], 'Expand product navigation');
  assert.equal(toggle.title, 'Expand product navigation');
  assert.equal(icon.textContent, '›');

  assert.equal(setCompact(false), true);
  assert.equal(classes.has('is-compact'), false);
  assert.equal(attrs['aria-expanded'], 'true');
  assert.equal(attrs['aria-label'], 'Collapse product navigation');
  assert.equal(toggle.title, 'Collapse product navigation');
  assert.equal(icon.textContent, '‹');
});

test('Notes overrides the shared generic note wrapper selector without changing the shared stylesheet', () => {
  assert.match(notesWindowCss, /html\.is-product-window\s+\.notes-notebook-workspace\s*\{/);
  assert.match(notesWindowCss, /min-height:\s*0/);
  assert.match(notesWindowCss, /flex:\s*1\s+1\s+auto/);
});

test('navigation accessibility labels are part of the validated translation contract', () => {
  assert.ok(BASE_TRANSLATION_KEYS.includes('notes.navigationCollapse'));
  assert.ok(BASE_TRANSLATION_KEYS.includes('notes.navigationExpand'));
});

test('navigation labels exist in every bundled Notes interface language', () => {
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(fs.readFileSync(path.join(languageRoot, locale + '.json'), 'utf8'));
    assert.ok(pack.translations['notes.navigationCollapse'], locale + ' collapse label');
    assert.ok(pack.translations['notes.navigationExpand'], locale + ' expand label');
  }
});

test('the buttons that the File menu presses are kept when the side list is built', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'notes-window.js'), 'utf8');
  const columns = source.slice(source.indexOf('function buildColumns(panel)'));
  const kept = columns.slice(columns.indexOf("const store = make('div', { hidden: true }"), columns.indexOf('panel.append(store);'));
  assert.ok(kept.length > 0 && columns.indexOf('panel.append(store);') < columns.indexOf('side.replaceChildren('), 'the buttons must move before the list is emptied');
  const pressed = [...source.matchAll(/\['[^']+', '[^']+', '(notes-(?:import|export|preview)-[a-z-]+)'\]/g)].map(match => match[1]);
  assert.ok(pressed.length >= 8);
  for (const id of pressed) assert.ok(kept.includes(`'${id}'`), `${id} is pressed by the File menu but not kept`);
});
