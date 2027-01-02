'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { FIXED, MOST, readToolbar, readHidden, isOn, ticked } = require('../src/frame/ribbon-page.js');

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

test('a tick puts a button on the toolbar, and without the tick it is gone', () => {
  const start = readToolbar(null);
  const bold = ticked(start, 'Bold', true);
  assert.deepEqual(bold, { off: [], added: ['Bold'] });
  assert.deepEqual(ticked(bold, 'Bold', true), bold, 'a button is there once');
  assert.deepEqual(ticked(bold, 'Italic', true).added, ['Bold', 'Italic'], 'a new one comes at the end');
  assert.deepEqual(ticked(bold, 'Bold', false), start);
  assert.deepEqual([isOn(start, 'Bold'), isOn(bold, 'Bold')], [false, true]);
  assert.deepEqual(start, { off: [], added: [] }, 'what was given stays as it was');
});

test('Save, Undo and Redo have a tick too', () => {
  const start = readToolbar(null);
  const without = ticked(start, 'Undo', false);
  assert.deepEqual(without, { off: ['Undo'], added: [] });
  assert.deepEqual([isOn(start, 'Undo'), isOn(without, 'Undo')], [true, false]);
  assert.deepEqual(ticked(without, 'Undo', true), start);
});

test('a full toolbar takes no more', () => {
  const full = { off: [], added: Array.from({ length: MOST }, (_, at) => `Command ${at}`) };
  assert.deepEqual(ticked(full, 'Bold', true), full);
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
