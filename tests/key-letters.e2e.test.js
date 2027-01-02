'use strict';

// The letters over the ribbon in the real program: Alt shows them, and they open tabs and press buttons.
// It needs a display, so it runs with the offline acceptance checks (BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline).
// Set BRIGHTDESK_KEY_LETTERS_PICTURES to a folder to keep pictures of the window.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const skip =
  (process.env.BRIGHTDESK_OFFLINE_E2E !== '1' && 'set BRIGHTDESK_OFFLINE_E2E=1 to run it') ||
  (process.platform === 'darwin' && 'a Mac has no letters over the ribbon, because Option and a letter types a sign');

test('every ribbon button can be used with Alt and the letters shown', { skip }, () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-key-letters-'));
  const profile = path.join(folder, 'profile');
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, 'result.json');
  const args = ['--disable-gpu', path.join(__dirname, 'key-letters', 'driver.js')];
  if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
  const run = spawnSync(require('electron'), args, {
    encoding: 'utf8',
    timeout: 120000,
    env: {
      ...process.env,
      BRIGHTDESK_KEY_LETTERS_PROFILE: profile,
      BRIGHTDESK_KEY_LETTERS_RESULT: resultFile
    }
  });
  assert.ok(fs.existsSync(resultFile), `The program did not finish (exit ${run.status}): ${String(run.stderr).slice(-800)}`);
  const seen = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
  fs.rmSync(folder, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 300
  });
  assert.equal(seen.error, undefined, seen.error);

  assert.equal(seen.filePage, false, 'the ribbon is in view');
  assert.deepEqual(seen.before, [], 'nothing is shown until Alt is pressed');
  assert.ok(seen.first.includes('F'), `File has its letter: ${seen.first}`);
  assert.equal(new Set(seen.first).size, seen.first.length, 'no letter is shown twice');
  for (const code of ['1', 'Q', 'ZS', 'ZK']) assert.ok(seen.first.includes(code), `Save, search, Share and the list of shortcuts have letters: ${seen.first}`);
  assert.deepEqual(seen.away, [], 'Alt puts the letters away');

  assert.equal(seen.start.overlapping, 0, 'the first letters can all be read');
  const hasTabs = seen.tabs.length > 1;
  if (!hasTabs) {
    assert.ok(seen.start.buttons > 0, 'the bar has buttons');
    const others = seen.first.filter(mark => /^([1-9FQ]|Z[SK])$/.test(mark)).length;
    assert.equal(seen.first.length - others, seen.start.buttons, `every button of the bar has letters: ${seen.first}`);
  }
  const tabs = Object.entries(seen.each);
  assert.equal(tabs.length, seen.tabs.length - 1, `every tab but File was opened: ${seen.tabs} ${Object.keys(seen.each)}`);
  assert.equal(new Set(tabs.map(([, tab]) => tab.tab)).size, tabs.length, 'each letter opens its own tab');
  for (const [letter, tab] of tabs) {
    assert.ok(tab.buttons > 0, `${tab.tab} has buttons`);
    assert.equal(tab.marks.length, tab.buttons, `every button of ${tab.tab} has letters`);
    assert.equal(new Set(tab.marks).size, tab.marks.length, `no letters are used twice in ${tab.tab}`);
    assert.equal(tab.overlapping, 0, `the letters of ${tab.tab} can all be read`);
    assert.deepEqual(tab.back, seen.first, `Esc goes back to the tabs from ${letter}`);
    assert.deepEqual(tab.left, [], 'Esc again leaves');
  }

  assert.equal(seen.pressed.times, 1, `${seen.pressed.code} presses its button once`);
  assert.deepEqual(seen.pressed.marks, []);
  assert.ok(!hasTabs || seen.together > 0, 'Alt and a tab letter together shows the letters of that tab');
  assert.deepEqual(seen.search, { letter: true, together: true }, 'Q and Alt+Q go to the search box');
  if (seen.bold) {
    assert.equal(seen.bold.before.text, 'hello');
    assert.equal(seen.bold.after.text, 'hello', 'the words stay chosen');
    assert.ok(seen.bold.before.weight < 600 && seen.bold.after.weight >= 600, `${seen.bold.code} makes the chosen words bold`);
  }
  assert.equal(seen.wrongKey.text, 'a', 'nothing is typed while the letters are shown');
  assert.ok(seen.wrongKey.marks > 0, 'a key that means nothing leaves the letters as they are');
  assert.equal(seen.typed, 'ab', 'typing goes on where it was');
  assert.equal(seen.focus, true);
  assert.equal(seen.ctrlAlt, 0, 'Ctrl+Alt is something else');
  assert.equal(seen.altClick, 0, 'Alt with a click is something else');
  assert.ok(seen.click.shown > 0);
  assert.equal(seen.click.after, 0, 'a click puts the letters away');
  assert.equal(seen.inDialog, 0, 'the ribbon cannot be used while a box is open');
});
