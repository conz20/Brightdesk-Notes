'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { FIXED, MOST, readToolbar, readHidden, moved } = require('../src/frame/ribbon-page.js');

test('the toolbar starts with Save, Undo and Redo, and a damaged choice never breaks it', () => {
  const usual = { off: [], added: [] };
  for (const raw of [null, '', 'not json', '[]', '7', '{"off":"Save","added":{}}']) assert.deepEqual(readToolbar(raw), usual, String(raw));
  assert.deepEqual(FIXED, ['Save', 'Undo', 'Redo']);
});

test('only real choices are read back: no name twice, nothing too long and no more than there is room for', () => {
  const raw = JSON.stringify({
    off: ['Undo', 'Paste', 'Undo'],
    added: ['Bold', 'Bold', 3, '', 'x'.repeat(200), 'Italic', 'Save']
  });
  assert.deepEqual(readToolbar(raw), {
    off: ['Undo'],
    added: ['Bold', 'Italic']
  });
  const many = JSON.stringify({
    off: [],
    added: Array.from({ length: 40 }, (_, at) => `Command ${at}`)
  });
  assert.equal(readToolbar(many).added.length, MOST);
});

test('Home and tabs this product does not have are never hidden', () => {
  assert.deepEqual([...readHidden('["insert","home","nothing","view"]', ['home', 'insert', 'view'])], ['insert', 'view']);
  assert.deepEqual([...readHidden('broken', ['home'])], []);
});

test('a command moves one place, and stays at the ends', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(moved(list, 'b', -1), ['b', 'a', 'c']);
  assert.deepEqual(moved(list, 'b', 1), ['a', 'c', 'b']);
  assert.deepEqual(moved(list, 'a', -1), list);
  assert.deepEqual(moved(list, 'c', 1), list);
  assert.deepEqual(list, ['a', 'b', 'c'], 'the list that was given stays as it was');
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
    for (const phrase of [
      'Ribbon and toolbar',
      'Ribbon',
      'Quick Access Toolbar',
      'Commands',
      'Find a command',
      'Add',
      'Remove',
      'Move up',
      'Move down',
      ...FIXED
    ])
      assert.ok(words[phrase], `${name} has no words for ${phrase}`);
  }
});
