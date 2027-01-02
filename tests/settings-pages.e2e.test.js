'use strict';

// The settings pages in a real window, with real clicks and the network off (tests/settings-pages/driver.js does the work).
// It needs a display, so it runs with the offline acceptance checks:
//   BRIGHTDESK_OFFLINE_E2E=1 node --test tests/settings-pages.e2e.test.js              (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js  (Linux)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === '1';

test(
  'every settings page opens, every switch works and search finds them, offline',
  { skip: !enabled && 'set BRIGHTDESK_OFFLINE_E2E=1 to run it in a real window' },
  () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-settings-'));
    try {
      const profile = path.join(folder, 'profile');
      fs.mkdirSync(profile);
      const resultFile = path.join(folder, 'result.json');
      const args = ['--disable-gpu', path.join(__dirname, 'settings-pages', 'driver.js')];
      if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
      const run = spawnSync(require('electron'), args, {
        encoding: 'utf8',
        timeout: 180000,
        env: { ...process.env, HOME: profile, BRIGHTDESK_SETTINGS_PROFILE: profile, BRIGHTDESK_SETTINGS_RESULT: resultFile }
      });
      assert.ok(
        fs.existsSync(resultFile),
        `The window did not finish (exit ${run.status}, signal ${run.signal}).\n${(run.stderr || '').split('\n').slice(-15).join('\n')}`
      );
      const { error, problems, requests, groups, pages, found, none, shortcuts, ribbon, onRibbon, ticks, toolbar } = JSON.parse(
        fs.readFileSync(resultFile, 'utf8')
      );
      assert.equal(error, undefined, error);
      assert.deepEqual(problems, []);
      assert.deepEqual(requests, [], 'nothing leaves this computer');
      assert.deepEqual(
        groups.map(([name]) => name),
        ['Display', 'Language', 'Document', 'Product']
      );
      const all = groups.flatMap(([, names]) => names);
      for (const name of [
        'Start up',
        'Appearance',
        'Ribbon and toolbar',
        'Languages',
        'Dictate',
        'Save',
        'Print',
        'Keyboard shortcuts',
        'Check for updates',
        'Privacy'
      ])
        assert.ok(all.includes(name), `${name} is missing from ${all.join(', ')}`);
      for (const [name, { changed }] of Object.entries(pages))
        for (const [setting, before, after] of changed) {
          if (name === 'Appearance') assert.equal(after, 'true', setting);
          else assert.notEqual(after, before, `${name}: ${setting} did not change`);
        }
      // The Developer tab has its line too, without a tick, while it is not on the ribbon.
      const waiting = ribbon.list.some(({ level, name }) => level === 1 && name === 'Developer') ? 1 : 0;
      assert.ok(!pages['Ribbon and toolbar'].words.includes('Show the Developer tab'), 'its tick in the list is the only switch');
      assert.equal(ribbon.closed, onRibbon.length + waiting, 'closed, the list shows one line for each tab');
      if (waiting) assert.ok(!ticks.before.includes('Developer'), 'the Developer tab is hidden until it is ticked');
      assert.ok(ribbon.open > ribbon.closed, 'the arrow opens a tab');
      assert.deepEqual(
        ribbon.list.filter(line => !line.hasPicture),
        [],
        'every line has a picture'
      );
      const listed = [];
      for (const { level, name } of ribbon.list) {
        if (level === 1) listed.push([]);
        listed.at(-1).push(name);
      }
      const shown = listed.filter(([tab]) => tab !== 'Developer');
      onRibbon.forEach(([tab, ...names], at) => {
        assert.equal(shown[at][0], tab);
        for (const name of names) assert.ok(shown[at].includes(name), `${name} is on ${tab} but not in the list: ${shown[at].join(', ')}`);
      });
      if (ticks.hidden) {
        assert.equal(ticks.homeIsFixed, true, 'Home always stays');
        assert.deepEqual(ticks.hidden, [ticks.before[0], ...ticks.before.slice(2)], 'the tick box takes the tab away');
        assert.deepEqual(ticks.again, ticks.before, 'and brings it back');
      } else assert.equal(ticks.homeIsFixed, null, 'one tab needs no tick box');
      const usual = ['Save', 'Undo', 'Redo'];
      const dots = 'Quick Access Toolbar';
      const { wanted, other } = toolbar;
      assert.deepEqual(toolbar.before, [...usual, dots]);
      assert.deepEqual(toolbar.added, [...usual, wanted, other, dots]);
      // The list is about ticks only: every line stays in its place, and there is nothing to add, remove or move.
      const places = lines => lines.map(({ key }) => key);
      assert.deepEqual(places(toolbar.ticked), places(toolbar.start), 'a tick moves nothing in the list');
      assert.deepEqual(toolbar.buttons, [], 'there are only ticks and arrows');
      for (const { name, isButton, ticked } of toolbar.start)
        assert.equal(ticked, isButton ? usual.includes(name) : null, `${name} has the wrong tick at the start`);
      for (const { name, isButton, ticked } of toolbar.ticked)
        if (isButton) assert.equal(ticked, [...usual, wanted, other].includes(name), `${name} has the wrong tick`);
      assert.deepEqual(toolbar.removed, [...usual, wanted, dots]);
      assert.deepEqual(toolbar.withoutUndo, ['Save', 'Redo', wanted, dots]);
      assert.ok(toolbar.pressed.includes(wanted), `${wanted} was not pressed on the ribbon: ${toolbar.pressed}`);
      assert.equal(toolbar.tabAfter, toolbar.tabBefore, 'the open tab stays open');
      assert.deepEqual(toolbar.reloaded, [...usual, wanted, dots], 'the toolbar is the same after the window loads again');
      assert.equal(toolbar.hasPicture, true);
      assert.deepEqual(toolbar.dots, ['Ribbon and toolbar', dots]);
      assert.deepEqual(found, ['AutoSave']);
      assert.deepEqual(none, [[], true]);
      assert.match(pages.Privacy.words, /Your work stays on this computer/);
      assert.equal(shortcuts, true, 'Keyboard shortcuts opens the list');
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  }
);
