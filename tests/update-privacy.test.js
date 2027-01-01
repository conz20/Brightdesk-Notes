'use strict';
// Runs the real update library with nothing sent, to see what a check would tell the update address.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const electron = require.resolve('electron');
require.cache[electron] = { id: electron, filename: electron, loaded: true, exports: {} };
const { AppImageUpdater } = require('electron-updater/out/AppImageUpdater');
const { getUpdaterPreferences } = require('../src/update-policy');

async function headersOfOneCheck(preferences) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-update-'));
  const seen = [];
  try {
    const updater = new AppImageUpdater(
      null,
      {
        version: '0.1.0',
        name: 'Brightdesk',
        isPackaged: true,
        appUpdateConfigPath: path.join(folder, 'none.yml'),
        userDataPath: folder,
        baseCachePath: folder,
        whenReady: async () => {},
        onQuit() {}
      }
    );
    updater.forceDevUpdateConfig = true;
    updater.logger = null;
    updater.on('error', () => {});
    updater.httpExecutor = {
      request: async options => {
        seen.push(options.headers);
        throw new Error('nothing is sent in a test');
      }
    };
    updater.setFeedURL({ provider: 'github', owner: 'conz20', repo: 'Brightdesk-suite' });
    Object.assign(updater, preferences);
    await assert.rejects(updater.checkForUpdates());
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
  assert.ok(seen.length, 'a check was tried');
  return seen;
}

test('an update check tells nobody which computer it came from', async () => {
  const one = await headersOfOneCheck(getUpdaterPreferences());
  const another = await headersOfOneCheck(getUpdaterPreferences());
  assert.deepEqual(one, another);
  assert.equal(one[0]['x-user-staging-id'], 'none');
});

test('without that setting the library would send a different number from each computer', async () => {
  const [one] = await headersOfOneCheck({});
  const [another] = await headersOfOneCheck({});
  assert.notEqual(one['x-user-staging-id'], another['x-user-staging-id']);
});
