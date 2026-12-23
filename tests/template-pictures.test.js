'use strict';

// Every template on the New page has to have real pictures, and they have to show what opens today.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { search, pictureName } = require('../src/frame/template-gallery');
const settings = require('../scripts/template-picture-settings');
const { fingerprints } = require('../scripts/template-fingerprints');

const FOLDER = path.join(__dirname, '../src/template-pictures');
const kept = JSON.parse(fs.readFileSync(path.join(FOLDER, 'index.json'), 'utf8'));
const { items, themes = ['light'] } = settings;
const names = items.flatMap(item =>
  themes.flatMap(theme => Array.from({ length: item.pictures || 1 }, (_, at) => pictureName(item, { number: at + 1, dark: theme === 'dark' })))
).concat(['blank', ...(settings.starts || []).map(({ id }) => id)].flatMap(id => themes.map(theme => pictureName({ id }, { dark: theme === 'dark' }))));

test('every template is described, with its own name', () => {
  assert.ok(items.length >= 6);
  assert.equal(new Set(items.map(({ id }) => id)).size, items.length);
  assert.equal(new Set(items.map(({ name }) => name)).size, items.length);
  for (const item of items) {
    assert.match(item.id, /^[a-z0-9-]+$/);
    assert.ok(item.name && item.group && item.about.length > 30, item.id);
    assert.ok(item.inside.length >= 2 && item.inside.every(Boolean), item.id);
  }
});

test('every template has its pictures, and there are no others', () => {
  const files = fs.readdirSync(FOLDER).filter(name => name !== 'index.json');
  assert.deepEqual(files.sort(), [...names].sort());
  for (const name of names) {
    const bytes = fs.readFileSync(path.join(FOLDER, name));
    assert.equal(bytes.toString('latin1', 0, 4) + bytes.toString('latin1', 8, 12), 'RIFFWEBP', name);
    assert.ok(bytes.length > 1500 && bytes.length < 200_000, `${name} has ${bytes.length} bytes`);
  }
});

test('the pictures show what the templates hold now (run "npm run templates:pictures" after a change)', () => {
  const now = fingerprints();
  assert.deepEqual(Object.keys(kept).sort(), items.map(({ id }) => id).sort());
  for (const { id, pictures = 1 } of items) assert.deepEqual(kept[id], { made: now[id], pictures }, id);
});

test('templates can be found by name, by what they are for and by group', () => {
  for (const item of items) assert.ok(search(items, { words: item.name.toUpperCase() }).includes(item), item.name);
  const [{ group }] = items;
  assert.deepEqual(
    search(items, { group }),
    items.filter(item => item.group === group)
  );
  assert.deepEqual(search(items, { words: 'zzzz' }), []);
  assert.equal(search(items).length, items.length);
});

test('the New page is loaded by the window', () => {
  const page = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  assert.ok(page.indexOf('frame/template-gallery.js') > 0);
  assert.ok(page.indexOf('frame/template-gallery.js') < page.indexOf('frame/file-area.js'));
});

test('a ready-made page holds only what a page may keep', () => {
  const { getPageTemplate } = require('../src/notes-page-templates');
  const allowed = new Set(['p', 'h2', 'strong', 'span', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br']);
  for (const { id } of items) {
    const page = getPageTemplate(id);
    assert.ok(page.title, id);
    for (const [, tag] of page.content.matchAll(/<\/?([a-z0-9]+)/g)) assert.ok(allowed.has(tag), `${id}: ${tag}`);
    for (const [, style] of page.content.matchAll(/style="([^"]*)"/g))
      assert.match(style, /^(color: #[0-9a-f]{6}|background-color: #[0-9a-f]{6}; color: #[0-9a-f]{6})$/);
  }
  assert.equal(getPageTemplate('ready-week').content.match(/<tr>/g).length, 7);
  assert.throws(() => getPageTemplate('ready-missing'), /unknown page template/i);
});

test('templates can be found by the words shown in the chosen language', () => {
  const words = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/window-words/de-DE.json'), 'utf8'));
  globalThis.BrightdeskWindowWords = { say: text => words[text] ?? text };
  try {
    for (const item of items) {
      const german = words[item.name];
      assert.ok(german, `no German name for ${item.name}`);
      assert.ok(search(items, { words: german.toUpperCase() }).includes(item), german);
    }
    // English still finds them.
    assert.ok(search(items, { words: items[0].name }).includes(items[0]));
  } finally {
    delete globalThis.BrightdeskWindowWords;
  }
});
