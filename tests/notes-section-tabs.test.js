'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { COLOURS, colourAt, sectionColour, shortcutFor } = require('../src/notes-section-tabs');

const press = (key, code, more = {}) =>
  shortcutFor({
    key,
    code,
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...more
  });

test('sections next to each other get different colours, and a chosen colour wins', () => {
  const notebook = {
    sections: Array.from({ length: 12 }, (_, id) => ({ id }))
  };
  const colours = notebook.sections.map(section => sectionColour(notebook, section));
  colours.slice(1).forEach((colour, index) => assert.notEqual(colour, colours[index]));
  assert.equal(colours[COLOURS.length], colours[0]);
  notebook.sections[3].color = '#123456';
  assert.equal(sectionColour(notebook, notebook.sections[3]), '#123456');
  assert.match(colourAt(-1), /^#[0-9a-f]{6}$/);
});

test('shortcuts follow OneNote on Windows, Linux and a Mac', () => {
  assert.equal(press('n', 'KeyN'), 'newPage');
  assert.equal(press('n', 'KeyN', { ctrlKey: false, metaKey: true }), 'newPage');
  assert.equal(press('t', 'KeyT'), 'newSection');
  assert.equal(press('1', 'Digit1'), 'toDo');
  assert.equal(press('¡', 'Digit1', { altKey: true }), 'heading1');
  assert.equal(press('E', 'KeyE', { shiftKey: true }), 'email');
});

test('plain typing and the usual editing keys are left alone', () => {
  assert.equal(shortcutFor({ key: 'n', code: 'KeyN', ctrlKey: false, metaKey: false }), null);
  for (const key of ['b', 'i', 'u', 'z', 'y', 'c', 'v', 'x', 'a', 's']) assert.equal(press(key, `Key${key.toUpperCase()}`), null);
});
