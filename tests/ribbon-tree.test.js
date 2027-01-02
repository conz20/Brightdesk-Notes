'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DRAWINGS, visible, matching } = require('../src/frame/ribbon-tree.js');

const items = [
  {
    key: 'home',
    name: 'Home',
    items: [
      {
        key: 'home/0',
        name: 'Clipboard',
        items: [{ key: 'home/0/Paste', name: 'Paste' }]
      },
      {
        key: 'home/1',
        name: 'Font',
        items: [{ key: 'home/1/Bold', name: 'Bold' }]
      }
    ]
  },
  { key: 'view', name: 'View', items: [{ key: 'view/Ruler', name: 'Ruler' }] }
];
const keys = (list, open) => visible(list, new Set(open)).map(line => `${line.level} ${line.item.key}`);

test('a group shows what is in it only after its arrow opens it', () => {
  assert.deepEqual(keys(items, []), ['1 home', '1 view']);
  assert.deepEqual(keys(items, ['home']), ['1 home', '2 home/0', '2 home/1', '1 view']);
  assert.deepEqual(keys(items, ['home', 'home/1']), ['1 home', '2 home/0', '2 home/1', '3 home/1/Bold', '1 view']);
  assert.deepEqual(keys(items, ['home/1']), ['1 home', '1 view'], 'a closed tab hides its open groups too');
});

test('each line knows the line it is under', () => {
  const lines = visible(items, new Set(['home', 'home/0']));
  assert.equal(lines.find(line => line.item.key === 'home/0/Paste').parent, 'home/0');
  assert.equal(lines.find(line => line.item.key === 'home').parent, null);
});

test('finding keeps only what matches, with the tab and group it is in, in this language and in English', () => {
  const say = words => ({ Bold: 'Fett', Ruler: 'Régle' })[words] || words;
  const names = words => visible(matching(items, words, say), null).map(line => line.item.name);
  assert.deepEqual(names('fett'), ['Home', 'Font', 'Bold']);
  assert.deepEqual(names('BOLD'), ['Home', 'Font', 'Bold']);
  assert.deepEqual(names('regle'), ['View', 'Ruler']);
  assert.deepEqual(names('clipboard'), ['Home', 'Clipboard', 'Paste'], 'a group that matches keeps all its buttons');
  assert.deepEqual(names('nothing like this'), []);
  assert.equal(matching(items, '  ', say), items);
});

test('each picture is a drawing and nothing else', () => {
  for (const [name, drawing] of Object.entries(DRAWINGS)) assert.match(drawing, /^M[-\d. a-zA-Z]+$/, name);
});

test('the window loads the list before the settings that show it', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const at = page.indexOf('<script src="frame/ribbon-tree.js"></script>');
  assert.ok(at > 0, 'ribbon-tree.js is not loaded');
  assert.ok(at < page.indexOf('<script src="frame/settings-pages.js"></script>'));
});
