'use strict';

// The start-screen additions to Home (src/frame/file-home.js): the greeting, pinning to Favourites,
// remembering a folded New section, and how the File area hands Home to them without changing it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const home = require('../src/frame/file-home.js');
const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

const memory = () => {
  const kept = new Map();
  return { getItem: key => (kept.has(key) ? kept.get(key) : null), setItem: (key, value) => kept.set(key, String(value)), kept };
};
const at = hour => new Date(2027, 0, 3, hour, 30);

test('the greeting follows the time of day, like Word', () => {
  assert.equal(home.greeting(at(4)), 'Good evening');
  assert.equal(home.greeting(at(5)), 'Good morning');
  assert.equal(home.greeting(at(11)), 'Good morning');
  assert.equal(home.greeting(at(12)), 'Good afternoon');
  assert.equal(home.greeting(at(17)), 'Good afternoon');
  assert.equal(home.greeting(at(18)), 'Good evening');
  assert.equal(home.greeting(at(23)), 'Good evening');
});

test('a document pinned to Favourites stays pinned, and a second press unpins it', () => {
  const storage = memory();
  const first = home.createFavourites(storage, 'Brightdesk Notes');
  assert.equal(first.has('doc-1'), false);
  assert.equal(first.toggle('doc-1'), true);
  assert.equal(first.toggle('doc-2'), true);
  const later = home.createFavourites(storage, 'Brightdesk Notes');
  assert.deepEqual(later.list(), ['doc-1', 'doc-2']);
  assert.equal(later.toggle('doc-1'), false);
  assert.deepEqual(later.list(), ['doc-2']);
});

test('each product keeps its own Favourites', () => {
  const storage = memory();
  home.createFavourites(storage, 'Brightdesk Notes').toggle('doc-1');
  assert.deepEqual(home.createFavourites(storage, 'Another Brightdesk product').list(), []);
});

test('damaged or missing storage never breaks Home', () => {
  const damaged = memory();
  damaged.setItem('brightdesk:Brightdesk Notes:favourites', '{not json');
  assert.deepEqual(home.createFavourites(damaged, 'Brightdesk Notes').list(), []);
  damaged.setItem('brightdesk:Brightdesk Notes:favourites', JSON.stringify([1, '', 'ok']));
  assert.deepEqual(home.createFavourites(damaged, 'Brightdesk Notes').list(), ['ok']);

  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
  const favourites = home.createFavourites(broken, 'Brightdesk Notes');
  assert.deepEqual(favourites.list(), []);
  assert.equal(favourites.toggle('doc-1'), true, 'the press still shows as pinned for now');
  assert.equal(home.createFold(broken, 'Brightdesk Notes').isFolded(), false);
  assert.deepEqual(home.createFavourites(undefined, 'Brightdesk Notes').list(), []);
});

test('a folded New section is remembered for the next time Home opens', () => {
  const storage = memory();
  const fold = home.createFold(storage, 'Brightdesk Notes');
  assert.equal(fold.isFolded(), false);
  fold.set(true);
  assert.equal(home.createFold(storage, 'Brightdesk Notes').isFolded(), true);
  fold.set(false);
  assert.equal(home.createFold(storage, 'Brightdesk Notes').isFolded(), false);
});

test('Home keeps everything it showed and hands it to the start-screen additions', () => {
  const area = read('frame/file-area.js');
  const start = area.indexOf('      home: () =>');
  const homePage = area.slice(start, area.indexOf('      new: () =>', start));
  assert.ok(homePage.includes('extendHome('), 'Home is passed to the additions');
  for (const part of ['page(', 'product.name', 'newTiles()', "gallery?.few(() => show('new')", "make('h2', { text: 'Recent' })", 'recentRows()']) {
    assert.ok(homePage.includes(part), `Home still shows ${part}`);
  }
  assert.ok(area.includes('window.BrightdeskFileHome\n        ? window.BrightdeskFileHome.extend('), 'Home works as before when the additions are missing');
  assert.ok(area.includes('found.dataset.recentId = String(id);'), 'each recent row carries its id for pinning');
});

test('every page with the File area loads the additions first', () => {
  const pages = [];
  const walk = folder => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory() && entry.name !== 'vendor') walk(full);
      else if (entry.name.endsWith('.html')) pages.push(full);
    }
  };
  walk(path.join(__dirname, '..', 'src'));
  const withArea = pages.filter(file => /frame\/file-area\.js"><\/script>/.test(fs.readFileSync(file, 'utf8')));
  assert.ok(withArea.length > 0, 'a page loads the File area');
  for (const file of withArea) {
    const html = fs.readFileSync(file, 'utf8');
    const additions = html.search(/<script src="(\.\.\/)*frame\/file-home\.js"><\/script>/);
    assert.ok(additions > 0, `${path.basename(file)} loads the additions`);
    assert.ok(additions < html.search(/<script src="(\.\.\/)*frame\/file-area\.js"><\/script>/), `${path.basename(file)} loads them first`);
  }
});

test('the additions take their colours from the File area, so light and dark both work', () => {
  const source = read('frame/file-home.js');
  const colours = source.match(/#[0-9a-f]{3,8}\b|rgb\(/gi) || [];
  assert.deepEqual(colours, [], 'no fixed colours');
  assert.ok(source.includes('var(--fa-accent)') && source.includes('var(--fa-ink)'));
});

test('Brightdesk asks for no account: Home adds no account, sign-in or cloud place', () => {
  const source = read('frame/file-home.js');
  assert.doesNotMatch(source, /account|sign[ -]?in|onedrive|cloud/i);
});
