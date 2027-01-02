'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { moved, commandsOf, popular, readFile, writeFile } = require('../src/frame/two-lists.js');

const button = caption => ({ caption, kind: 'button' });
const tabs = [
  {
    groups: [
      {
        commands: [button('Paste'), button('Zoom'), { caption: 'Font', kind: 'list' }]
      }
    ]
  },
  { groups: [{ commands: [button('Bold'), button('Paste'), button('')] }] }
];

test('the arrows move one place, and stop at the ends', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(moved(list, 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(moved(list, 1, 1), ['a', 'c', 'b']);
  for (const [at, step] of [
    [0, -1],
    [2, 1],
    [-1, 1]
  ])
    assert.equal(moved(list, at, step), list);
  assert.deepEqual(list, ['a', 'b', 'c'], 'the list that was given stays as it was');
});

test('every button is listed once, and lists and nameless things are not', () => {
  assert.deepEqual(
    commandsOf(tabs, [button('Save')]).map(one => one.caption),
    ['Save', 'Paste', 'Zoom', 'Bold']
  );
  assert.deepEqual(
    popular(commandsOf(tabs)).map(one => one.caption),
    ['Paste', 'Bold']
  );
});

test('an exported file is read back, and anything else is refused', () => {
  const choices = { items: ['Save', 'Bold'] };
  assert.deepEqual(readFile(writeFile('pages', choices)), choices);
  for (const text of ['', 'no', '[]', '{}', '{"kind":"other","version":1,"choices":{}}', '{"kind":"brightdesk-customisations","version":2,"choices":{}}'])
    assert.equal(readFile(text), null, text);
});

test('the window loads it before the pages that use it', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const at = name => page.indexOf(`<script src="frame/${name}.js"></script>`);
  assert.ok(at('ribbon-tree') > 0 && at('ribbon-tree') < at('two-lists') && at('two-lists') < at('ribbon-page'));
});
