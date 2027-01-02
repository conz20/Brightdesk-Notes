'use strict';

// A ribbon of your own, checked in the real product: under File, Options, Customise the ribbon a new tab is made, named and
// filled, a usual tab is hidden, the new buttons press the real ones (also the one on the hidden tab), the choices are kept
// when the window loads again, and Reset gives back the usual tabs.
//
// It needs a display, so it runs with the offline acceptance checks:
//   BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline        (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline   (Linux)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === '1';

function runProduct() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-own-ribbon-'));
  const profile = path.join(folder, 'profile');
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, 'result.json');
  const args = ['--disable-gpu', path.join(__dirname, 'own-ribbon', 'driver.js')];
  if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
  const run = spawnSync(require('electron'), args, {
    encoding: 'utf8',
    timeout: 240000,
    env: {
      ...process.env,
      HOME: profile,
      BRIGHTDESK_RIBBON_PROFILE: profile,
      BRIGHTDESK_RIBBON_RESULT: resultFile
    }
  });
  assert.ok(
    fs.existsSync(resultFile),
    `It did not finish (exit ${run.status}): ${String(run.stderr || '')
      .split('\n')
      .slice(-10)
      .join('\n')}`
  );
  const result = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
  fs.rmSync(folder, { recursive: true, force: true });
  assert.equal(result.error, undefined, result.error);
  return result;
}

test('a person can make a ribbon tab of their own, hide a usual one, and reset it all', { skip: !enabled && 'set BRIGHTDESK_OFFLINE_E2E=1 to run it' }, () => {
  const seen = runProduct();
  const names = lines => lines.map(line => line.name);
  const usual = seen.tabsBefore;
  const [first, other] = seen.picks;
  const left = usual.filter(tab => tab !== seen.second);
  for (const command of seen.picks) assert.ok(names(seen.commands).includes(command), `${command} is not offered`);
  assert.deepEqual(
    [...seen.commands, ...seen.tree].filter(line => !line.hasPicture),
    [],
    'every line has a picture'
  );
  assert.deepEqual(
    seen.closed.filter(name => name !== 'Developer'),
    usual,
    'every tab is listed, and closed at first'
  );
  assert.deepEqual(names(seen.newTab).slice(-2), ['New tab', 'New group']);
  assert.equal(seen.again, `${first} is already in this group`);
  const tabs = seen.tree.filter(line => line.level === 1);
  assert.deepEqual(
    tabs.filter(line => !line.ticked && line.key !== 'developer').map(line => line.key),
    [seen.secondKey]
  );
  assert.deepEqual(
    tabs.filter(line => line.isFixed).map(line => line.key),
    ['home'],
    'only Home cannot be hidden'
  );
  assert.deepEqual(seen.movedUp.slice(-2), ['My work', usual.at(-1)], 'the arrow puts the tab in front of the last one');
  assert.deepEqual(names(seen.tree).slice(-5), ['My work', 'New group', first, other, 'New group']);

  assert.deepEqual(seen.tabsAfter, [...left, 'My work']);
  assert.deepEqual(seen.ownTab, [{ name: 'New group', buttons: [first, other], pictures: 2 }]);
  assert.deepEqual(seen.pressed, [first, other], 'each button presses the real one, also when its tab is hidden');
  assert.deepEqual(seen.tabsAfterPress, seen.tabsAfter);
  assert.deepEqual(JSON.parse(seen.saved).tabs[0].name, 'My work');
  assert.deepEqual(seen.tabsReloaded, seen.tabsAfter, 'the ribbon is the same after the window loads again');
  assert.deepEqual(seen.tabsReset, usual);
});
