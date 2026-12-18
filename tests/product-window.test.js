const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { createHistory } = require('../src/frame/frame-history');
const { createAutosave } = require('../src/frame/autosave');

const read = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const WINDOW = 'notes-window.js';

function history() {
  const work = { text: 'a', typing: false, time: 0 };
  const steps = createHistory({
    read: () => work.text,
    restore: text => {
      work.text = text;
    },
    isTyping: () => work.typing,
    now: () => work.time
  });
  const set = (text, { typing = false, after = 10 } = {}) => {
    Object.assign(work, { text, typing, time: work.time + after });
    steps.note();
  };
  return { work, steps, set };
}

test('every action is its own step, even when two come quickly', () => {
  const { work, steps, set } = history();
  set('b');
  set('c');
  steps.undo();
  assert.equal(work.text, 'b');
  steps.undo();
  assert.equal(work.text, 'a');
  assert.equal(steps.undo(), false);
  steps.redo();
  steps.redo();
  assert.equal(work.text, 'c');
});

test('quick typing is one step, and a pause starts a new one', () => {
  const { work, steps, set } = history();
  set('ab', { typing: true });
  set('abc', { typing: true });
  set('abcd', { typing: true, after: 2000 });
  steps.undo();
  assert.equal(work.text, 'abc');
  steps.undo();
  assert.equal(work.text, 'a');
});

test('a new change after Undo clears Redo', () => {
  const { work, steps, set } = history();
  set('b');
  steps.undo();
  set('c');
  assert.equal(steps.redo(), false);
  assert.equal(work.text, 'c');
});

test('AutoSave off keeps changes waiting until Save', () => {
  let work = 'one';
  let stored = 'one';
  const autosave = createAutosave({
    enabled: false,
    read: () => work,
    write: () => {
      stored = work;
      return true;
    }
  });
  work = 'two';
  autosave.change();
  assert.equal(stored, 'one');
  assert.equal(autosave.hasUnsavedChanges(), true);
  autosave.save();
  assert.equal(stored, 'two');
  assert.equal(autosave.hasUnsavedChanges(), false);
});

test('the window belongs to Brightdesk Notes only and opens on its own', () => {
  assert.match(read('app.js'), /if \(launchAppId === 'notes'\) window\.BrightdeskProductWindow\.start\(\)/);
  assert.match(read('main.js'), /=== 'notes' \? createDesktopFrame\(\{ electron, productName: 'Brightdesk Notes'/);
  for (const file of ['frame/frame-window.css', 'notes-window.css']) {
    const loose = read(file)
      .replace(/\/\*[^]*?\*\//g, '')
      .split('\n')
      .filter(line => line.trim() && !/^(html\.bd-|@media)/.test(line));
    assert.deepEqual(loose, [], `${file} must not change the Suite`);
  }
});

test('every picture the window asks for exists', () => {
  const { ICON_PATHS } = require('../src/frame/frame-icons');
  const source = read(WINDOW) + read('frame/frame-window.js');
  const names = [...source.matchAll(/(?:icon\(|icon: |(?:bar|large|quick)\((?:\w+, )?)'([a-zA-Z]+)'/g)].map(match => match[1]);
  assert.ok(names.length > 5);
  assert.deepEqual(
    names.filter(name => !ICON_PATHS[name]),
    []
  );
});

test('questions use a box that works on the desktop', () => {
  assert.doesNotMatch(read(WINDOW), /\bprompt\(/);
});

test('paper and PDF show the work, never the window', () => {
  assert.match(read('index.html'), /href="frame\/frame-print\.css" media="print"/);
  assert.match(read('frame/frame-print.css'), /body > :not\(#bd-print\) \{ display: none !important; \}/);
});
