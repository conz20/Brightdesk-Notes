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
        timeout: 120000,
        env: { ...process.env, HOME: profile, BRIGHTDESK_SETTINGS_PROFILE: profile, BRIGHTDESK_SETTINGS_RESULT: resultFile }
      });
      assert.ok(
        fs.existsSync(resultFile),
        `The window did not finish (exit ${run.status}, signal ${run.signal}).\n${(run.stderr || '').split('\n').slice(-15).join('\n')}`
      );
      const { error, problems, requests, groups, pages, found, none, shortcuts } = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
      assert.equal(error, undefined, error);
      assert.deepEqual(problems, []);
      assert.deepEqual(requests, [], 'nothing leaves this computer');
      assert.deepEqual(
        groups.map(([name]) => name),
        ['Display', 'Language', 'Document', 'Product']
      );
      const all = groups.flatMap(([, names]) => names);
      for (const name of ['Start up', 'Appearance', 'Languages', 'Dictate', 'Save', 'Print', 'Keyboard shortcuts', 'Check for updates', 'Privacy'])
        assert.ok(all.includes(name), `${name} is missing from ${all.join(', ')}`);
      for (const [name, { changed }] of Object.entries(pages))
        for (const [setting, before, after] of changed) {
          if (name === 'Appearance') assert.equal(after, 'true', setting);
          else assert.notEqual(after, before, `${name}: ${setting} did not change`);
        }
      assert.deepEqual(found, ['AutoSave']);
      assert.deepEqual(none, [[], true]);
      assert.match(pages.Privacy.words, /Your work stays on this computer/);
      assert.equal(shortcuts, true, 'Keyboard shortcuts opens the list');
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  }
);
