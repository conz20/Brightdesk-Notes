'use strict';

// The Options window in a real window, with real clicks and the network off (tests/settings-pages/driver.js does the work).
// It needs a display, so it runs with the offline acceptance checks:
//   BRIGHTDESK_OFFLINE_E2E=1 node --test tests/settings-pages.e2e.test.js              (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js  (Linux)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Only Pages has Advanced, and not every product has macros.
const has = (...names) => fs.existsSync(path.join(__dirname, '..', 'src', ...names));
const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === '1';

test(
  'the Options tab: every page, every switch, OK and Cancel, light and dark, offline',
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
      const seen = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
      const { error, problems, requests, pages, ribbon, onRibbon, ticks, toolbar } = seen;
      assert.equal(error, undefined, error);
      assert.deepEqual(problems, []);
      assert.deepEqual(requests, [], 'nothing leaves this computer');
      for (const name of [
        'General options',
        'Save',
        'Print',
        'Language',
        'Accessibility',
        'Keyboard shortcuts',
        'Check for updates',
        'Customise the ribbon',
        'Quick Access Toolbar',
        'Privacy',
        ...(has('pages-advanced-options.js') ? ['Advanced'] : []),
        ...(has('frame', 'macros.js') ? ['Macros'] : [])
      ])
        assert.ok(seen.list.includes(name), `${name} is missing from ${seen.list.join(', ')}`);
      assert.deepEqual(
        seen.first,
        {
          tab: 'options',
          inside: 'bd-file-area',
          windows: 0,
          tiles: seen.list.length,
          groups: ['Writing and proofing', 'Saving and printing', 'Personal settings']
        },
        'Options is in its own tab of File'
      );
      for (const [name, { changed, after, out }] of Object.entries(pages)) {
        for (const [setting, before, now] of changed) {
          assert.equal(now, !before, `${name}: ${setting} did not change`);
          assert.equal(after.find(one => one.name === setting).on, before, `${name}: ${setting} did not go back`);
        }
        assert.deepEqual(out, [], `${name} sticks out`);
      }
      assert.deepEqual(seen.small, {}, 'everything fits in a small window');
      const [on, off, again] = seen.effects;
      assert.deepEqual(again, on, 'the switches put everything back');
      assert.deepEqual([on.motion, off.motion], ['1s', '0s'], 'animations stop');
      assert.ok(off.tips < on.tips, `the tips have no shortcuts: ${off.tips} and ${on.tips}`);
      const hasSmallToolbar = pages['General options'].words.includes('small toolbar');
      assert.equal(off.smallToolbar === 'none', hasSmallToolbar, 'the small toolbar stays away');
      if (seen.collapse) assert.deepEqual(seen.collapse, [true, false, true], 'the ribbon is collapsed and shown again');
      assert.deepEqual(seen.moves, [seen.list.at(-2), seen.list.at(-1), 'Save'], 'Back, Forward and a picture under Show all');
      assert.deepEqual([...seen.tiles].sort(), [...seen.list].sort(), 'Show all has every page');
      assert.deepEqual(seen.closed, [false, false, false], 'OK, Cancel and Escape go back to the work');
      assert.deepEqual(seen.cancel.after, seen.cancel.before, 'Cancel puts everything back');
      for (const part of ['ticks', 'look', 'toolbar']) assert.notDeepEqual(seen.cancel.during[part], seen.cancel.before[part], `${part} is seen at once`);
      assert.deepEqual(seen.ok.after, seen.ok.kept, 'OK keeps everything');
      assert.equal(seen.isDark, true);
      assert.deepEqual(
        seen.looks.map(([look, inUse, marks]) => [look, inUse, marks]),
        ['Light', 'Dark', 'Use system setting'].map(look => [look, look, 1]),
        'the three looks can be chosen, and one of them is in use'
      );
      assert.deepEqual(
        seen.looks.slice(0, 2).map(([, , , isDark]) => isDark),
        [false, true]
      );
      for (const [words, contrast] of seen.contrast) assert.ok(contrast >= 4.5, `${words} is hard to read in the dark: ${contrast}`);
      // The Developer tab has its line too, without a tick, while it is not on the ribbon.
      const waiting = ribbon.list.some(({ level, name }) => level === 1 && name === 'Developer') ? 1 : 0;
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
      assert.deepEqual(toolbar.start, usual);
      assert.ok(toolbar.commands > 3, 'every command is offered');
      assert.equal(toolbar.twice, false, 'a button is there once');
      assert.deepEqual(toolbar.added, [...usual, wanted, other, dots]);
      assert.deepEqual(toolbar.up, [...usual, other, wanted, dots], 'Move up');
      assert.deepEqual(toolbar.down, [[...usual, wanted, other, dots], false], 'Move down, until the end');
      assert.deepEqual(toolbar.removed, [...usual, wanted, dots]);
      assert.deepEqual(toolbar.withoutUndo, ['Save', 'Redo', wanted, dots]);
      assert.deepEqual(toolbar.reset, [...usual, dots]);
      assert.deepEqual(toolbar.below, [false, true, false], 'the toolbar goes below the ribbon and back');
      assert.ok(toolbar.pressed.includes(wanted), `${wanted} was not pressed on the ribbon: ${toolbar.pressed}`);
      assert.equal(toolbar.tabAfter, toolbar.tabBefore, 'the open tab stays open');
      assert.deepEqual(toolbar.reloaded, [...usual, wanted, dots], 'the toolbar is the same after the window loads again');
      assert.equal(toolbar.hasPicture, true);
      assert.deepEqual(toolbar.dots, ['options', dots], 'the three dots open the tab at the toolbar');
      assert.deepEqual(seen.found, ['AutoSave']);
      assert.deepEqual(seen.none, [[], true]);
      assert.match(pages.Privacy.words, /Your work stays on this computer/);
      assert.equal(seen.shortcuts, true, 'Keyboard shortcuts opens the list');
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  }
);
