'use strict';

// Starting a page in the real program the moment the window opens: its name has the cursor once it is on the screen.
// It needs a display, so it runs with the offline acceptance checks (BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test(
  'a page chosen while the window is still starting gets the words typed next',
  { skip: process.env.BRIGHTDESK_OFFLINE_E2E !== '1' && 'set BRIGHTDESK_OFFLINE_E2E=1 to run it' },
  () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-start-'));
    const profile = path.join(folder, 'profile');
    fs.mkdirSync(profile);
    const resultFile = path.join(folder, 'result.json');
    const args = ['--disable-gpu', path.join(__dirname, 'start-typing', 'driver.js')];
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
    const run = spawnSync(require('electron'), args, {
      encoding: 'utf8',
      timeout: 120000,
      env: { ...process.env, BRIGHTDESK_START_PROFILE: profile, BRIGHTDESK_START_RESULT: resultFile }
    });
    assert.ok(fs.existsSync(resultFile), `Notes did not finish (exit ${run.status}): ${String(run.stderr).slice(-800)}`);
    const seen = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    assert.equal(seen.error, undefined, seen.error);
    assert.match(seen.name, /Zebra/);
  }
);
