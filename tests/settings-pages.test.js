'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { GROUPS, DRAWINGS, find, grouped, together } = require('../src/frame/settings-pages.js');

const nothing = () => {};
const pages = together([
  { title: 'View', group: 'Display', items: [{ caption: 'Ruler', current: nothing, pick: nothing }] },
  { title: 'Languages', group: 'Language', about: 'Display and spelling languages', pick: nothing },
  { title: 'View', group: 'Display', items: [{ caption: 'Gridlines', current: nothing, pick: nothing }] },
  { title: 'Empty', group: 'Product', items: [] },
  { title: 'Odd', group: 'No such group', pick: nothing }
]);

test('settings for the same page come together, and a page with nothing in it is not shown', () => {
  assert.deepEqual(
    pages.map(page => page.title),
    ['View', 'Languages', 'Odd']
  );
  assert.deepEqual(
    pages[0].items.map(item => item.caption),
    ['Ruler', 'Gridlines']
  );
});

test('every page is in one group, in order, and a group with no pages is left out', () => {
  assert.deepEqual(
    grouped(pages).map(group => [group.name, group.pages.map(page => page.title)]),
    [
      ['Display', ['View']],
      ['Language', ['Languages']],
      ['Document', ['Odd']]
    ]
  );
  assert.equal(GROUPS.length, 4);
});

test('search finds pages and settings in the language on the screen and in English, whatever the accents', () => {
  const say = words => ({ Gridlines: 'Gitternetzlinien', Ruler: 'Régle' })[words] || words;
  const names = words => find(pages, words, say).map(({ page, item }) => item?.caption || page.title);
  assert.deepEqual(names('gitter'), ['Gridlines']);
  assert.deepEqual(names('GRID'), ['Gridlines']);
  assert.deepEqual(names('regle'), ['Ruler']);
  assert.deepEqual(names('view'), ['View']);
  assert.deepEqual(names('nothing like this'), []);
  assert.deepEqual(names('  '), []);
});

test('each picture is a drawing and nothing else', () => {
  for (const [name, drawing] of Object.entries(DRAWINGS)) assert.match(drawing, /^M[-\d. a-zA-Z]+$/, name);
});
