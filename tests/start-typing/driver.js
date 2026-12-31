// Runs Brightdesk Notes, chooses New page the moment Home shows it, and types once the page is there.
// Started by tests/start-typing.e2e.test.js; it writes what it saw to BRIGHTDESK_START_RESULT.
'use strict';

const { app, dialog } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const profile = process.env.BRIGHTDESK_START_PROFILE;
app.setPath('userData', profile);
app.setAppPath(root);
const terms = fs.readFileSync(path.join(root, 'TERMS_AND_CONDITIONS.txt'), 'utf8');
fs.writeFileSync(
  path.join(profile, 'terms-acceptance.json'),
  JSON.stringify({ accepted: true, termsSha256: crypto.createHash('sha256').update(terms).digest('hex') })
);
dialog.showMessageBox = async () => ({ response: 1 });
const wait = time => new Promise(resolve => setTimeout(resolve, time));

async function work(window) {
  const contents = window.webContents;
  const run = code => contents.executeJavaScript(code, true);
  const until = async (code, what) => {
    for (let i = 0; i < 600; i += 1) {
      if (await run(`Boolean(${code})`)) return;
      await wait(20);
    }
    throw new Error(`${what} did not appear`);
  };
  const blank = `document.querySelector('.bd-file-area [data-template=blank]')`;
  await until(`${blank}?.checkVisibility()`, 'New page on Home');
  await run(`${blank}.focus(); ${blank}.click(); 1`);
  await until(`document.getElementById('notes-page-title').checkVisibility()`, 'The name of the page');
  await wait(500);
  contents.debugger.attach('1.3');
  for (const key of 'Zebra') {
    await contents.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key });
    await contents.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key });
    await wait(60);
  }
  return { name: await run(`document.getElementById('notes-page-title').value`) };
}

let started = false;
app.on('browser-window-created', (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once('did-finish-load', () =>
    work(window)
      .catch(error => ({ error: String(error?.stack || error) }))
      .then(result => fs.writeFileSync(process.env.BRIGHTDESK_START_RESULT, JSON.stringify(result)))
      .finally(() => app.exit(0))
  );
});
require(path.join(root, 'src', 'main.js'));
