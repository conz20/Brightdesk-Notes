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
}, 160000).unref();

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
  // The list of what is on the ribbon: its arrows are clicked, and its lines are kept to compare with the ribbon itself.
  const seenLines = () => page(`[...document.querySelectorAll('.bd-ribbon-tree [role="treeitem"]')].filter(line => line.checkVisibility()).length`);
  async function ribbonList() {
    const arrows = code => page(`[...document.querySelectorAll('.bd-ribbon-tree > li')].forEach(tab => { ${code} })`);
    await arrows(`if (tab.getAttribute('aria-expanded') === 'true') tab.querySelector('.bd-ribbon-arrow').click();`);
    result.ribbon = { closed: await seenLines() };
    await click('.bd-ribbon-tree > li > .bd-ribbon-line', '');
    result.ribbon.open = await seenLines();
    await page(
      `document.querySelectorAll('.bd-ribbon-tree > li:first-child > ul > li[aria-expanded="false"] .bd-ribbon-arrow').forEach((arrow, at) => { if (at < 3) arrow.click(); })`
    );
    await picture('ribbon-open');
    result.ribbon.list = await page(
      `[...document.querySelectorAll('.bd-ribbon-tree [role="treeitem"]')].map(line => ({ level: Number(line.getAttribute('aria-level')), name: line.querySelector('.bd-ribbon-name').textContent, hasPicture: Boolean(line.querySelector('.bd-ribbon-picture').firstElementChild) }))`
    );
  }
  const tabsNow = () => page(`[...document.querySelectorAll('#ribbon-tabs [role="tab"]')].filter(tab => !tab.hidden).map(tab => tab.textContent.trim())`);
  // The tick box next to a tab takes it off the ribbon and puts it back. Home has one that cannot be changed.
  async function hideAndShowTab() {
    const before = await tabsNow();
    const second = await page(`document.querySelectorAll('.bd-ribbon-tree > li')[1]?.dataset.key || null`);
    result.ticks = { before, homeIsFixed: await page(`document.querySelector('.bd-ribbon-tree .bd-ribbon-tick')?.disabled ?? null`) };
    if (!second) return;
    const tick = `.bd-ribbon-tree > li[data-key="${second}"] .bd-ribbon-tick`;
    await click(tick);
    result.ticks.hidden = await tabsNow();
    await click(tick);
    result.ticks.again = await tabsNow();
  }
  const toolbarNow = () =>
    page(
      `[...document.querySelectorAll(':is(.bd-quick, #pages-quick-access) button')].filter(one => !one.hidden).map(one => one.getAttribute('aria-label').replace(' document', ''))`
    );
  const toolbarList = '.bd-ribbon-tree[aria-label="Quick Access Toolbar"]';
  const findCommand = words =>
    page(
      `(() => { const field = document.querySelector('.bd-toolbar-page input[type="search"]'); field.value = ${JSON.stringify(words)}; field.dispatchEvent(new Event('input', { bubbles: true })); })()`
    );
  // Every line of the toolbar list, in its place, with its tick.
  const toolbarLines = () =>
    page(
      `[...document.querySelectorAll('${toolbarList} [role="treeitem"]')].map(line => ({ key: line.dataset.key, name: line.querySelector('.bd-ribbon-name').textContent, level: Number(line.getAttribute('aria-level')), isButton: !line.hasAttribute('aria-expanded'), ticked: line.querySelector(':scope > .bd-ribbon-line > .bd-ribbon-tick')?.checked ?? null }))`
    );
  // A tick puts any button of the ribbon in the title bar, and without the tick it is gone. Nothing in the list moves.
  async function changeToolbar() {
    await click('.bd-ribbon-parts button', 'Quick Access Toolbar');
    const start = await toolbarLines();
    result.toolbar = { before: await toolbarNow(), start };
    const names = start.filter(line => line.isButton && line.level > 1).map(line => line.name);
    const wanted = ['New slide', 'New form', 'Bold', 'Totals', 'Preview', 'Edit in grid view', 'Suggestions'].find(name => names.includes(name)) || names[0];
    const other = names.find(name => name !== wanted);
    const keyOf = name => start.find(line => line.isButton && line.name === name).key;
    const line = name => `${toolbarList} [data-key=${JSON.stringify(keyOf(name))}] > .bd-ribbon-line`;
    await findCommand(wanted);
    await click(`${line(wanted)} > .bd-ribbon-tick`);
    // The name does the same as its tick box.
    await findCommand(other);
    await click(line(other));
    Object.assign(result.toolbar, { wanted, other, added: await toolbarNow() });
    await findCommand('');
    await page(
      `(() => { const line = document.querySelector(${JSON.stringify(line(wanted))}).parentElement; for (let up = line.parentElement.closest('[role="treeitem"]'); up; up = up.parentElement.closest('[role="treeitem"]')) if (up.getAttribute('aria-expanded') === 'false') up.querySelector('.bd-ribbon-arrow').click(); })()`
    );
    await wait(300);
    await picture('toolbar');
    result.toolbar.ticked = await toolbarLines();
    result.toolbar.buttons = await page(
      `[...document.querySelectorAll('.bd-settings-page [role="tabpanel"] button')].map(button => button.textContent.trim())`
    );
    await findCommand(other);
    await click(`${line(other)} > .bd-ribbon-tick`);
    result.toolbar.removed = await toolbarNow();
    await findCommand('');
    await click(`${toolbarList} > li:nth-child(2) .bd-ribbon-tick`);
    result.toolbar.withoutUndo = await toolbarNow();
    await click(`${toolbarList} > li:nth-child(2) .bd-ribbon-tick`);
  }
  // The ribbon itself, read tab by tab with real clicks.
  async function realRibbon() {
    const tabs = await page(`[...document.querySelectorAll('#ribbon-tabs [role="tab"]')].map(tab => tab.textContent.trim())`);
    const found = [];
    for (const tab of tabs) {
      if (tabs.length > 1) await click('#ribbon-tabs [role="tab"]', tab);
      found.push([
        tab,
        ...(await page(
          `[...document.querySelectorAll('#toolbar .bd-group-label, #toolbar .ribbon-group-label, #toolbar .bd-tool-large:not(.bd-ribbon-fold) > .bd-caption, #toolbar .pages-tool-large:not(.pages-ribbon-fold) > .tool-caption')].map(part => part.textContent.trim())`
        ))
      ]);
    }
    return found;
  }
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
    if (name === 'Ribbon and toolbar') {
      await ribbonList();
      await hideAndShowTab();
      await changeToolbar();
      await click('.bd-ribbon-parts button', 'Ribbon');
    }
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
  await click('.bd-file-rail .is-back');
  result.onRibbon = await realRibbon();
  // The button in the title bar presses the real one on the ribbon, and it is still there after the window loads again.
  const pressed = () =>
    page(
      `(() => { window.__pressed = []; document.getElementById('toolbar').addEventListener('click', event => { const button = event.target.closest('button'); if (button) window.__pressed.push(button.getAttribute('aria-label') || (button.querySelector('.bd-caption, .tool-caption') || button).textContent.trim()); }, true); })()`
    );
  const openTab = () => page(`document.querySelector('#ribbon-tabs [aria-selected="true"]').textContent.trim()`);
  await pressed();
  result.toolbar.tabBefore = await openTab();
  await click('.bd-quick-own button', result.toolbar.wanted);
  await wait(300);
  result.toolbar.pressed = await page(`window.__pressed`);
  result.toolbar.tabAfter = await openTab();
  await picture('title-bar');
  await page(`document.querySelectorAll('dialog[open]').forEach(one => one.close())`);
  contents.reload();
  await new Promise(resolve => contents.once('did-finish-load', resolve));
  await wait(2500);
  result.toolbar.reloaded = await toolbarNow();
  result.toolbar.hasPicture = await page(`Boolean(document.querySelector('.bd-quick-own button svg, .bd-quick-own button span'))`);
  // The dots at its end go straight to the toolbar part of the page.
  if (await page(`Boolean(document.querySelector('.bd-file-area:not([hidden])'))`)) await click('.bd-file-rail .is-back');
  await click('.bd-quick-more');
  result.toolbar.dots = [await title(), await page(`document.querySelector('.bd-ribbon-parts [aria-selected="true"]').textContent`)];
  await click('.bd-file-rail .is-back');
  await click('button', 'File|Open File backstage');
  await click('.bd-file-rail button[data-page="options"]');
  await click('.bd-settings-tile', 'Keyboard shortcuts');
  await wait(400);
  result.shortcuts = await page(`[...document.querySelectorAll('[aria-label="Keyboard shortcuts"]:not(button)')].some(part => part.checkVisibility())`);
}

require(path.join(root, 'src', 'main.js'));
