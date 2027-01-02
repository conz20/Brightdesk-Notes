'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CHOICES, KEY, readOff, create, sections, recentShown, hideTips } = require('../src/frame/everyday-options.js');

const shelf = (kept = {}) => ({
  kept,
  getItem: key => kept[key] ?? null,
  setItem: (key, value) => void (kept[key] = value)
});
function classList() {
  const names = new Set();
  return {
    names,
    toggle: (name, on) => void (on ? names.add(name) : names.delete(name))
  };
}
const open = (kept, classes = classList()) => ({
  classes,
  choices: create({ storage: () => kept, classes })
});

test('everything is on at first, and what was kept is read back without anything damaged', () => {
  const { choices, classes } = open(shelf());
  for (const id of Object.keys(CHOICES)) assert.equal(choices.isOn(id), true, id);
  assert.deepEqual([...classes.names], []);
  for (const raw of [null, '', 'no', '{}', '7', '["nothing"]']) assert.deepEqual(readOff(raw), [], String(raw));
  assert.deepEqual(readOff('["motion","nothing","motion"]'), ['motion']);
});

test('a choice is seen at once and is the same in the next window', () => {
  const kept = shelf();
  const { choices, classes } = open(kept);
  choices.set('motion', false);
  choices.set('keys', false);
  choices.set('keys', true);
  assert.deepEqual([...classes.names], [CHOICES.motion]);
  assert.equal(kept.kept[KEY], '["motion"]');
  const next = open(kept);
  assert.equal(next.choices.isOn('motion'), false);
  assert.deepEqual([...next.classes.names], [CHOICES.motion]);
});

test('a window that may not keep anything still follows the choice', () => {
  const classes = classList();
  const choices = create({
    storage() {
      throw new Error('no');
    },
    classes
  });
  choices.set('toolbar', false);
  assert.equal(choices.isOn('toolbar'), false);
  assert.deepEqual([...classes.names], [CHOICES.toolbar]);
});

test('a product only gets what it has something for', () => {
  const { choices } = open(shelf());
  const captions = window => sections(choices, window).flatMap(section => section.items.map(item => item.caption));
  assert.deepEqual(captions({ document: { querySelector: () => null } }), [
    'Show tips for buttons',
    'Show animations',
    'Play a sound when a button is pressed'
  ]);
  let told = 0;
  const attributes = { 'aria-pressed': 'false' };
  const ribbon = {
    hasAttribute: name => name in attributes,
    getAttribute: name => attributes[name],
    click: () => void (attributes['aria-pressed'] = String(attributes['aria-pressed'] !== 'true'))
  };
  const full = {
    BrightdeskMiniToolbar: {},
    BrightdeskShortcuts: { showKeys: () => void (told += 1) },
    document: { querySelector: () => ribbon }
  };
  assert.deepEqual(captions(full), [
    'Show the small toolbar when text is selected',
    'Show tips for buttons',
    'Collapse the ribbon',
    'Show keyboard shortcuts in tips',
    'Show animations',
    'Play a sound when a button is pressed'
  ]);
  const items = sections(choices, full).flatMap(section => section.items);
  for (const item of items) {
    const before = item.current();
    item.pick();
    assert.equal(item.current(), !before, item.caption);
    item.pick();
    assert.equal(item.current(), before, item.caption);
  }
  assert.equal(told, 2, 'the tips are written again each time');
});

test('the number of recent documents is one of the numbers in the list, and all of them at first', () => {
  for (const raw of [null, '', '0', '11', 'all', '-10']) assert.equal(recentShown(raw), 50, String(raw));
  assert.deepEqual(['10', '25', '50'].map(recentShown), [10, 25, 50]);
});

test('without tips a button loses its tip under the pointer, and has it back after', () => {
  const listeners = {};
  const document = { addEventListener: (name, work) => void (listeners[name] = work) };
  const button = {
    title: 'Bold (Ctrl+B)',
    getAttribute: () => button.title,
    setAttribute: (_name, value) => void (button.title = value),
    removeAttribute: () => void (button.title = '')
  };
  const target = { closest: () => (button.title ? button : null) };
  let isShown = true;
  hideTips(document, () => isShown);
  listeners.pointerover({ target });
  assert.equal(button.title, 'Bold (Ctrl+B)', 'tips are on');
  isShown = false;
  listeners.pointerover({ target });
  assert.equal(button.title, '');
  listeners.pointerout({ target });
  assert.equal(button.title, 'Bold (Ctrl+B)');
});

test('the window loads it before the settings, and its words are in every language', () => {
  const source = path.join(__dirname, '..', 'src');
  const page = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
  const at = name => page.indexOf(`<script src="frame/${name}.js"></script>`);
  assert.ok(at('everyday-options') > 0 && at('everyday-options') < at('settings-pages'));
  const folder = path.join(source, 'window-words');
  for (const name of fs.readdirSync(folder).filter(file => file.endsWith('.json') && !file.startsWith('en-'))) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
    for (const phrase of [
      'Accessibility',
      'Display',
      'Collapse the ribbon',
      'Show the small toolbar when text is selected',
      'Show keyboard shortcuts in tips',
      'Show animations',
      'Show tips for buttons',
      'Play a sound when a button is pressed',
      'Recent documents shown'
    ])
      assert.ok(words[phrase], `${name} has no words for ${phrase}`);
  }
});
