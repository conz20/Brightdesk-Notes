const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const shortcuts = require('../src/frame/shortcuts.js');

const press = (key, more = {}) => ({
  key,
  code: '',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  getModifierState: () => false,
  ...more
});
const source = path.join(__dirname, '..', 'src');
const tableFile = fs.readdirSync(source).find(name => /^[a-z]+-shortcuts\.js$/.test(name));

test('Mod means Ctrl on Windows and Linux, and Command on a Mac', () => {
  assert.equal(shortcuts.matches(press('b', { ctrlKey: true }), 'Mod+B', false), true);
  assert.equal(shortcuts.matches(press('b', { metaKey: true }), 'Mod+B', false), false);
  assert.equal(shortcuts.matches(press('b', { metaKey: true }), 'Mod+B', true), true);
  assert.equal(shortcuts.matches(press('b', { ctrlKey: true }), 'Mod+B', true), false);
});

test('extra or missing Shift and Alt keys are a different shortcut', () => {
  assert.equal(shortcuts.matches(press('B', { ctrlKey: true, shiftKey: true }), 'Mod+B', false), false);
  assert.equal(shortcuts.matches(press('b', { ctrlKey: true }), 'Mod+Shift+B', false), false);
  assert.equal(shortcuts.matches(press('b', { ctrlKey: true, altKey: true }), 'Mod+B', false), false);
});

test('letters, numbers and signs are found by their place when Shift or Option changes what they type', () => {
  assert.equal(shortcuts.matches(press('!', { ctrlKey: true, shiftKey: true, code: 'Digit1' }), 'Mod+Shift+1', false), true);
  assert.equal(shortcuts.matches(press('¡', { metaKey: true, altKey: true, code: 'Digit1' }), 'Mod+Alt+1', true), true);
  assert.equal(shortcuts.matches(press('>', { ctrlKey: true, shiftKey: true, code: 'Period' }), 'Mod+Shift+.', false), true);
  assert.equal(shortcuts.matches(press('+', { ctrlKey: true, code: 'NumpadAdd' }), 'Mod++', false), true);
  assert.equal(shortcuts.matches(press('-', { ctrlKey: true, code: 'NumpadSubtract' }), 'Mod+-', false), true);
});

test('a letter follows the keyboard language, not the place of the key', () => {
  // On a French keyboard the key in the Q place types A.
  assert.equal(shortcuts.matches(press('a', { ctrlKey: true, code: 'KeyQ' }), 'Mod+A', false), true);
  assert.equal(shortcuts.matches(press('a', { ctrlKey: true, code: 'KeyQ' }), 'Mod+Q', false), false);
});

test('AltGr types a sign and never runs a shortcut', () => {
  const event = press('@', {
    ctrlKey: true,
    altKey: true,
    code: 'Digit2',
    getModifierState: name => name === 'AltGraph'
  });
  assert.equal(shortcuts.matches(event, 'Mod+Alt+2', false), false);
});

test('keys are written the way each computer writes them', () => {
  assert.equal(shortcuts.label('Mod+Shift+ArrowUp', false), 'Ctrl+Shift+Up');
  assert.equal(shortcuts.label('Mod+Shift+ArrowUp', true), '⇧⌘↑');
  assert.equal(shortcuts.label('Mod+Alt+1', true), '⌥⌘1');
  assert.equal(shortcuts.label('Mod++', false), 'Ctrl++');
  assert.equal(shortcuts.label('Shift+F3', false), 'Shift+F3');
});

test('two commands may not share the same keys unless each has its own place', () => {
  const twice = [
    { keys: 'Mod+D', does: 'One', run() {} },
    { keys: 'Mod+D', does: 'Two', run() {} }
  ];
  assert.deepEqual(shortcuts.clashes(twice), ['Mod+D']);
  twice[0].when = () => true;
  assert.deepEqual(shortcuts.clashes(twice), []);
});

test('the list for this product has no clashes and every line can be used', () => {
  assert.ok(tableFile, 'This product has its own list of shortcuts');
  const table = require(path.join(source, tableFile));
  const entries = table.groups.filter(group => !group.elsewhere).flatMap(group => group.entries);
  assert.ok(entries.length >= 10);
  assert.deepEqual(shortcuts.clashes([...shortcuts.COMMON, ...entries]), []);
  for (const entry of entries) {
    assert.ok(entry.does && !/app|standalone/i.test(entry.does), entry.does);
    assert.ok(entry.run || entry.press || entry.builtIn, `${entry.does} does something`);
    for (const keys of [entry.keys].flat()) assert.doesNotThrow(() => shortcuts.parse(keys), keys);
  }
});

test('Alt and a letter opens each tab, and no letter is used twice', () => {
  const keys = (...names) => shortcuts.tabKeys(names, ['Alt+Q'], false).map(entry => entry.keys);
  assert.deepEqual(keys('File', 'Home', 'Insert', 'View', 'Help'), ['Alt+F', 'Alt+H', 'Alt+N', 'Alt+W', 'Alt+Y']);
  assert.deepEqual(keys('Formulas', 'Mailings'), ['Alt+M', 'Alt+A']);
  assert.deepEqual(keys('Quick'), ['Alt+U']);
  assert.deepEqual(
    shortcuts.tabKeys(['Insert'], ['Alt+N'], false).map(entry => entry.keys),
    ['Alt+I']
  );
  assert.deepEqual(shortcuts.tabKeys(['Home'], [], true), []);
});

test('the window loads the shared part before the list for this product', () => {
  const html = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
  const shared = html.indexOf('frame/shortcuts.js');
  assert.ok(shared > 0);
  assert.ok(html.indexOf(tableFile) > shared);
  assert.ok(html.indexOf('"app.js"') > html.indexOf(tableFile));
});
