'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { GROUPS, PAGES, DRAWINGS, arrange, grouped, placeOf, find, remember } = require('../src/frame/settings-pages.js');

const nothing = () => {};
const item = caption => ({ caption, current: nothing, pick: nothing });
const pages = arrange([
  { page: 'display', title: 'View', items: [item('Ruler')] },
  {
    page: 'language',
    title: 'Languages',
    about: 'Display and spelling languages',
    items: [{ caption: 'Choose', pick: nothing }]
  },
  { page: 'display', title: 'View', items: [item('Gridlines')] },
  { page: 'privacy', title: '', about: 'Nothing leaves this computer' }
]);
const shape = list => list.map(page => page.id);

test('only pages with something in them are in the list, in one order and in their groups', () => {
  assert.deepEqual(shape(pages), ['display', 'language', 'privacy']);
  assert.deepEqual(
    grouped(pages).map(({ name, pages: inside }) => [name, shape(inside)]),
    [
      ['Writing and proofing', ['display', 'language']],
      ['Personal settings', ['privacy']]
    ],
    'a group without pages is left out'
  );
  assert.equal(new Set(shape(PAGES)).size, PAGES.length);
  for (const page of PAGES) {
    assert.ok(GROUPS[page.group], page.id);
    assert.match(page.tone, /^#[0-9a-f]{6}$/, page.id);
  }
});

test('the white drawing can be seen on the colour of every picture', () => {
  const light = colour =>
    [1, 3, 5]
      .map(at => parseInt(colour.slice(at, at + 2), 16) / 255)
      .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, at) => sum + v * [0.2126, 0.7152, 0.0722][at], 0);
  for (const { id, tone } of PAGES) assert.ok(1.05 / (light(tone) + 0.05) >= 4.5, `${id} ${tone}`);
});

test('two lists with one title on a page come together', () => {
  assert.equal(pages[0].sections.length, 1);
  assert.deepEqual(
    pages[0].sections[0].items.map(one => one.caption),
    ['Ruler', 'Gridlines']
  );
});

test("a product's own setting is on the page it belongs to, and under Advanced when nobody says", () => {
  assert.deepEqual(
    ['View', 'Grammar', 'While you type', 'Ribbon and toolbar', 'Slide Show'].map(title => placeOf({ title })),
    ['display', 'proofing', 'typing', 'ribbon', 'advanced']
  );
  assert.equal(placeOf({ title: 'View', page: 'save' }), 'save');
});

test('search finds pages and settings in the language on the screen and in English, whatever the accents', () => {
  const say = words => ({ Gridlines: 'Gitternetzlinien', Ruler: 'Régle' })[words] || words;
  const names = words =>
    find(pages, words, say).map(({ page, sections }) => [page.id, sections && sections.flatMap(one => (one.items || []).map(each => each.caption))]);
  assert.deepEqual(names('gitter'), [['display', ['Gridlines']]]);
  assert.deepEqual(names('GRID'), [['display', ['Gridlines']]]);
  assert.deepEqual(names('regle'), [['display', ['Ruler']]]);
  assert.deepEqual(names('view'), [['display', ['Ruler', 'Gridlines']]], 'a heading brings all that is under it');
  assert.deepEqual(names('privacy'), [['privacy', null]]);
  assert.deepEqual(names('nothing like this'), []);
  assert.deepEqual(names('  '), []);
});

test('Cancel puts back what was changed and touches nothing else', () => {
  const pressed = [];
  const state = { ruler: true, grid: false, look: 'light' };
  const turn = name => ({
    current: () => state[name],
    pick: () => {
      pressed.push(name);
      state[name] = !state[name];
    }
  });
  const look = name => ({
    isOneOf: true,
    current: () => state.look === name,
    pick: () => {
      pressed.push(name);
      state.look = name;
    }
  });
  const putBack = remember([turn('ruler'), turn('grid'), look('light'), look('dark'), { caption: 'Opens a window', pick: () => pressed.push('window') }]);
  state.grid = true;
  state.look = 'dark';
  putBack();
  assert.deepEqual(state, { ruler: true, grid: false, look: 'light' });
  assert.deepEqual(pressed, ['grid', 'light']);
});

test('each picture is a drawing and nothing else, and every page has one', () => {
  for (const [name, drawing] of Object.entries(DRAWINGS)) assert.match(drawing, /^M[-\d. a-zA-Z]+$/, name);
  for (const page of PAGES) assert.ok(DRAWINGS[page.drawing], page.id);
});

test('every word of the tab is in every language', () => {
  const folder = path.join(__dirname, '..', 'src', 'window-words');
  const words = [...GROUPS, ...PAGES.map(page => page.title), 'Options', 'OK', 'Cancel', 'Back', 'Forward', 'Show all', 'Search settings'];
  words.push(
    'No settings match that.',
    'Settings',
    'Start up',
    'Appearance',
    'Light',
    'Dark',
    'Use system setting',
    'In use',
    'Document',
    'Languages',
    'Dictation language'
  );
  for (const name of fs.readdirSync(folder).filter(file => file.endsWith('.json') && !file.startsWith('en-'))) {
    const shown = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
    for (const phrase of words) assert.ok(shown[phrase], `${name} has no words for ${phrase}`);
  }
});

test('the list on the left has the order of Word, and every page is in it once', () => {
  const { PAGES, LIST } = require('../src/frame/settings-pages.js');
  assert.deepEqual(
    LIST[0].filter(id => ['general', 'display', 'proofing', 'save', 'language', 'accessibility', 'advanced'].includes(id)),
    ['general', 'display', 'proofing', 'save', 'language', 'accessibility', 'advanced']
  );
  assert.deepEqual(LIST[1].slice(0, 2), ['ribbon', 'toolbar']);
  assert.deepEqual(LIST.flat().sort(), PAGES.map(page => page.id).sort());
});

test('a list of choices holds only its choices, not the tick boxes next to it', () => {
  const { choicesOf } = require('../src/frame/settings-pages.js');
  const theme = { caption: 'Dark', isOneOf: true };
  const tick = { caption: 'Show the small toolbar when text is selected' };
  assert.deepEqual(choicesOf([theme, tick]), { oneOf: [theme], others: [tick] });
});
