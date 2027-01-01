const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const startOnHome = require('../src/frame/start-on-home');

const memory = () => {
  const kept = new Map();
  return {
    getItem: key => (kept.has(key) ? kept.get(key) : null),
    setItem: (key, value) => kept.set(key, String(value))
  };
};
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the window opens on Home until the person turns that off', () => {
  const storage = memory();
  assert.equal(startOnHome.isOn(storage, 'Brightdesk Test'), true);
  assert.equal(startOnHome.set(storage, 'Brightdesk Test', false), true);
  assert.equal(startOnHome.isOn(storage, 'Brightdesk Test'), false);
  assert.equal(startOnHome.isOn(storage, 'Brightdesk Other'), true, 'each product keeps its own choice');
  startOnHome.set(storage, 'Brightdesk Test', true);
  assert.equal(startOnHome.isOn(storage, 'Brightdesk Test'), true);
});

test('Home still opens when the choice cannot be read or kept', () => {
  const broken = {
    getItem() {
      throw new Error('storage is unavailable');
    },
    setItem() {
      throw new Error('storage is full');
    }
  };
  assert.equal(startOnHome.isOn(broken, 'Brightdesk Test'), true);
  assert.equal(startOnHome.set(broken, 'Brightdesk Test', false), false);
});

test('the File area opens Home at the start, waits for an open dialog, and offers the switch under Options', () => {
  const area = read('src/frame/file-area.js');
  assert.match(area, /function openAtStart\(\) \{/);
  assert.match(area, /startRule\.isOn\(localStorage, product\.name\)/);
  assert.match(area, /addEventListener\('close', openAtStart, \{ once: true \}\)/);
  assert.match(area, /else open\('home'\);/);
  assert.match(read('src/frame/settings-pages.js'), /`Show the Home page when \$\{product\.name\} starts`/);
  assert.match(area, /return Object\.freeze\(\{ open, close, openAtStart,/);
});

test('the window loads the rule before the File area and asks for Home once it has started', () => {
  const page = read('src/index.html');
  const rule = page.indexOf('<script src="frame/start-on-home.js"></script>');
  assert.ok(rule > 0, 'the rule is loaded');
  assert.ok(rule < page.indexOf('<script src="frame/file-area.js"></script>'), 'before the File area');
  const starter = fs.existsSync(path.join(__dirname, '..', 'src/pages-window.js')) ? read('src/pages-window.js') : read('src/frame/frame-window.js');
  assert.match(starter, /openAtStart\(\)/);
});
