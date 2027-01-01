'use strict';

// Opens every settings page in a real window with real clicks, and the network off.
// Run by tests/settings-pages.e2e.test.js; it writes what it found to BRIGHTDESK_SETTINGS_RESULT.

const { app, dialog, session } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const profile = process.env.BRIGHTDESK_SETTINGS_PROFILE;
const resultFile = process.env.BRIGHTDESK_SETTINGS_RESULT;
const pictures = process.env.BRIGHTDESK_SETTINGS_PICTURES;
app.setPath('userData', profile);
app.setAppPath(root);
// The names of the buttons are Australian English on every computer that runs this.
app.getPreferredSystemLanguages = () => ['en-AU'];
app.getSystemLocale = () => 'en-AU';
app.getLocale = () => 'en-AU';
app.getLocaleCountryCode = () => 'AU';
const terms = fs.readFileSync(path.join(root, 'TERMS_AND_CONDITIONS.txt'), 'utf8');
fs.writeFileSync(
  path.join(profile, 'terms-acceptance.json'),
  JSON.stringify({ accepted: true, termsSha256: crypto.createHash('sha256').update(terms).digest('hex') })
);
dialog.showMessageBox = async () => ({ response: 1 });

const wait = time => new Promise(resolve => setTimeout(resolve, time));
const result = { pages: {}, problems: [], requests: [] };
const finish = code => {
  fs.writeFileSync(resultFile, JSON.stringify(result, null, 1));
  app.exit(code);
};
app.whenReady().then(() => {
  session.defaultSession.enableNetworkEmulation({ offline: true });
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, answer) => {
    result.requests.push(details.url);
    answer({ cancel: true });
  });
});
setTimeout(() => {
  result.error = 'The window took too long.';
  finish(1);
}, 100000).unref();

let started = false;
app.on('browser-window-created', (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.on('console-message', event => {
    if (event.level === 'error') result.problems.push(event.message);
  });
  window.webContents.once('did-finish-load', () => {
    drive(window).then(
      () => finish(0),
      error => {
        result.error = String(error?.stack || error);
        finish(1);
      }
    );
  });
});

async function drive(window) {
  const contents = window.webContents;
  const page = code => contents.executeJavaScript(code, true);
  window.setContentSize(1400, 900);
  window.show();
  const picture = async name => {
    if (pictures) fs.writeFileSync(path.join(pictures, `${name}.png`), (await contents.capturePage()).toPNG());
  };
  async function click(selector, words) {
    const find = `[...document.querySelectorAll(${JSON.stringify(selector)})].find(part => part.checkVisibility() && ${JSON.stringify(words || '')}.split('|').some(name => !name || (part.getAttribute('aria-label') || part.textContent).trim() === name))`;
    for (let tries = 0; tries < 80; tries += 1) {
      const box = await page(
        `(() => { const part = ${find}; if (!part) return null; part.scrollIntoView({ block: 'nearest' }); const r = part.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`
      );
      if (box) {
        contents.sendInputEvent({ type: 'mouseDown', ...box, button: 'left', clickCount: 1 });
        contents.sendInputEvent({ type: 'mouseUp', ...box, button: 'left', clickCount: 1 });
        await wait(250);
        return;
      }
      await wait(100);
    }
    await picture('missing');
    throw new Error(`Nothing to click for ${selector} ${words || ''}`);
  }
  const rows = () =>
    page(
      `[...document.querySelectorAll('.bd-settings-page .bd-file-row')].map(row => ({ name: row.querySelector('b').textContent, pressed: row.getAttribute('aria-pressed') }))`
    );
  const title = () => page(`document.querySelector('.bd-settings-page h1')?.textContent || ''`);

  await wait(2500);
  if (!(await page(`Boolean(document.querySelector('.bd-file-area:not([hidden])'))`))) await click('button', 'File|Open File backstage');
  await click('.bd-file-rail button[data-page="options"]');
  await picture('settings');
  result.groups = await page(
    `[...document.querySelectorAll('.bd-settings-group')].map(group => [group.querySelector('h2').textContent, [...group.querySelectorAll('.bd-settings-tile')].map(tile => tile.textContent)])`
  );

  // Every page with switches: each one is turned over and back again.
  for (const name of result.groups.flatMap(([, tiles]) => tiles)) {
    if (['Languages', 'Print', 'Keyboard shortcuts', 'Check for updates'].includes(name)) continue;
    await click('.bd-settings-tile', name);
    if ((await title()) !== name) throw new Error(`${name} opened ${await title()}`);
    await picture(`page-${name.replaceAll(' ', '-')}`);
    const before = await rows();
    const changed = [];
    for (const row of before.filter(one => one.pressed !== null)) {
      const press = `[...document.querySelectorAll('.bd-settings-page .bd-file-row')].find(one => one.querySelector('b').textContent === ${JSON.stringify(row.name)}).click()`;
      await page(press);
      await wait(250);
      const now = (await rows()).find(one => one.name === row.name)?.pressed;
      changed.push([row.name, row.pressed, now]);
      if (name !== 'Appearance') {
        await page(press);
        await wait(250);
      }
    }
    result.pages[name] = { changed, after: await rows(), words: await page(`document.querySelector('.bd-settings-page').innerText`) };
    await click('.bd-settings-back');
  }

  const search = async words => {
    await page(
      `(() => { const field = document.querySelector('.bd-settings-find'); field.value = ${JSON.stringify(words)}; field.dispatchEvent(new Event('input', { bubbles: true })); })()`
    );
    await wait(200);
    return rows();
  };
  result.found = (await search('autosave')).map(row => row.name);
  await picture('search');
  result.none = [await search('zzzz'), await page(`document.querySelector('.bd-settings-page').innerText.includes('No settings match that.')`)];
  await search('');
  await click('.bd-settings-tile', 'Appearance');
  await page(`[...document.querySelectorAll('.bd-settings-page .bd-file-row')].find(row => row.querySelector('b').textContent === 'Dark').click()`);
  await wait(400);
  await click('.bd-settings-back');
  await picture('dark');
  await click('.bd-settings-tile', 'Keyboard shortcuts');
  await wait(400);
  result.shortcuts = await page(`[...document.querySelectorAll('[aria-label="Keyboard shortcuts"]:not(button)')].some(part => part.checkVisibility())`);
}

require(path.join(root, 'src', 'main.js'));
