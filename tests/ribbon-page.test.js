'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { FIXED, MOST, readToolbar, readHidden } = require('../src/frame/ribbon-page.js');

test('the toolbar starts with Save, Undo and Redo, and a damaged choice never breaks it', () => {
  const usual = { items: ['Save', 'Undo', 'Redo'], isBelow: false };
  for (const raw of [null, '', 'not json', '[]', '7', '{"items":"Save"}', '{"off":"Save","added":{}}']) assert.deepEqual(readToolbar(raw), usual, String(raw));
  assert.deepEqual(FIXED, usual.items);
  assert.deepEqual(readToolbar('{"items":[],"isBelow":true}'), { items: [], isBelow: true }, 'somebody may take every button away');
});

test('the order somebody chose is kept, without a name twice, one that is too long or more than there is room for', () => {
  const raw = JSON.stringify({ items: ['Bold', 'Save', 'Bold', 3, '', 'x'.repeat(200), 'Undo'] });
  assert.deepEqual(readToolbar(raw).items, ['Bold', 'Save', 'Undo']);
  const many = length => JSON.stringify({ items: Array.from({ length }, (_, at) => `Command ${at}`) });
  assert.deepEqual(
    [MOST - 1, MOST, MOST + 1].map(length => readToolbar(many(length)).items.length),
    [MOST - 1, MOST, MOST]
  );
});

test('a toolbar that was chosen with ticks is still the same one', () => {
  const raw = JSON.stringify({ off: ['Undo'], added: ['Bold', 'Italic'] });
  assert.deepEqual(readToolbar(raw), { items: ['Save', 'Redo', 'Bold', 'Italic'], isBelow: false });
});

test('Home and tabs this product does not have are never hidden', () => {
  assert.deepEqual([...readHidden('["insert","home","nothing","view"]', ['home', 'insert', 'view'])], ['insert', 'view']);
  assert.deepEqual([...readHidden('broken', ['home'])], []);
});

test('the window loads it after the list and before the settings', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const places = ['ribbon-tree', 'ribbon-page', 'settings-pages'].map(name => page.indexOf(`<script src="frame/${name}.js"></script>`));
  assert.ok(places[0] > 0 && places[0] < places[1] && places[1] < places[2], places.join(', '));
});

test('every word of the page is in every language', () => {
  const folder = path.join(__dirname, '..', 'src', 'window-words');
  for (const name of fs.readdirSync(folder).filter(file => file.endsWith('.json') && !file.startsWith('en-'))) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
    for (const phrase of ['Ribbon and toolbar', 'Ribbon', 'Quick Access Toolbar', 'Find a command', ...FIXED])
      assert.ok(words[phrase], `${name} has no words for ${phrase}`);
  }
});
