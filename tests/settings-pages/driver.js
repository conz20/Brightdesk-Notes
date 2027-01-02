'use strict';

// Opens every page of the Options tab in a real window with real clicks, and the network off.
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
    const find = `[...document.querySelectorAll(${JSON.stringify(selector)})].find(part => part.checkVisibility() && ${JSON.stringify(words || '')}.split('|').some(name => !name || (part.getAttribute('aria-label') || (part.type === 'radio' ? part.value : part.textContent)).trim() === name))`;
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
  const go = name => click('.bd-options-list button', name);
  const openOptions = async () => {
    if (!(await page(`Boolean(document.querySelector('.bd-file-area:not([hidden])'))`))) await click('button', 'File|Open File backstage');
    await click('.bd-file-rail button[data-page="options"]');
  };
  const isOpen = () => page(`Boolean(document.querySelector('.bd-options')?.checkVisibility())`);
  const title = () => page(`document.querySelector('.bd-options-page h2')?.textContent || ''`);
  // The tick boxes of the page, without the ones in a list with arrows.
  const ticks = () =>
    page(`[...document.querySelectorAll('.bd-options-tick')].map(line => ({ name: line.textContent.trim(), on: line.querySelector('input').checked }))`);
  const chosen = () => page(`document.querySelector('.bd-options-looks input:checked')?.value`);
  const choose = value => click('.bd-options-looks input', value);
  // Nothing may stick out of the window or of its page.
  const sticksOut = () =>
    page(
      `(() => { const box = document.querySelector('.bd-options'); const page = box.querySelector('.bd-options-page'); const out = []; if (page.scrollWidth > page.clientWidth + 1) out.push('page ' + page.scrollWidth + ' > ' + page.clientWidth); const r = box.getBoundingClientRect(); if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push('window'); for (const part of box.querySelectorAll('.bd-options-top > *, .bd-options-foot > *')) { const p = part.getBoundingClientRect(); if (p.left < r.left || p.right > r.right) out.push(part.className || part.tagName); } return out; })()`
    );
  // The list of what is on the ribbon: its arrows are clicked, and its lines are kept to compare with the ribbon itself.
  const tree = '.bd-options-page .bd-ribbon-tree:not([aria-label="Commands"])';
  const seenLines = () => page(`[...document.querySelectorAll('${tree} [role="treeitem"]')].filter(line => line.checkVisibility()).length`);
  async function ribbonList() {
    const arrows = code => page(`[...document.querySelectorAll('${tree} > li')].forEach(tab => { ${code} })`);
    await arrows(`if (tab.getAttribute('aria-expanded') === 'true') tab.querySelector('.bd-ribbon-arrow').click();`);
    result.ribbon = { closed: await seenLines() };
    await click(`${tree} > li > .bd-ribbon-line > .bd-ribbon-arrow`, '');
    result.ribbon.open = await seenLines();
    await page(
      `document.querySelectorAll('${tree} > li:first-child > ul > li[aria-expanded="false"] .bd-ribbon-arrow').forEach((arrow, at) => { if (at < 3) arrow.click(); })`
    );
    await picture('ribbon-open');
    result.ribbon.list = await page(
      `[...document.querySelectorAll('${tree} [role="treeitem"]')].map(line => ({ level: Number(line.getAttribute('aria-level')), name: line.querySelector('.bd-ribbon-name').textContent, hasPicture: Boolean(line.querySelector('.bd-ribbon-picture').firstElementChild) }))`
    );
  }
  const tabsNow = () => page(`[...document.querySelectorAll('#ribbon-tabs [role="tab"]')].filter(tab => !tab.hidden).map(tab => tab.textContent.trim())`);
  // The tick box next to a tab takes it off the ribbon and puts it back. Home has one that cannot be changed.
  async function hideAndShowTab() {
    const before = await tabsNow();
    const second = await page(`document.querySelectorAll('${tree} > li')[1]?.dataset.key || null`);
    result.ticks = { before, homeIsFixed: await page(`document.querySelector('${tree} .bd-ribbon-tick')?.disabled ?? null`) };
    if (!second) return;
    const tick = `${tree} > li[data-key="${second}"] .bd-ribbon-tick`;
    await click(tick);
    result.ticks.hidden = await tabsNow();
    await click(tick);
    result.ticks.again = await tabsNow();
  }
  const toolbarNow = () =>
    page(
      `[...document.querySelectorAll(':is(.bd-quick, #pages-quick-access) button')].filter(one => !one.hidden).map(one => one.getAttribute('aria-label').replace(' document', ''))`
    );
  const nameIn = (list, name) =>
    page(
      `(() => { const line = [...document.querySelectorAll('.bd-options-page .bd-ribbon-tree[aria-label="${list}"] [role="treeitem"]')].find(one => one.querySelector('.bd-ribbon-name').textContent === ${JSON.stringify(name)}); if (!line) return false; line.querySelector('.bd-ribbon-line').click(); return true; })()`
    );
  const rightNames = () =>
    page(`[...document.querySelectorAll('.bd-options-page .bd-ribbon-tree[aria-label="Quick Access Toolbar"] .bd-ribbon-name')].map(one => one.textContent)`);
  const commandNames = () =>
    page(`[...document.querySelectorAll('.bd-options-page .bd-ribbon-tree[aria-label="Commands"] .bd-ribbon-name')].map(one => one.textContent)`);
  const source = text =>
    page(
      `(() => { const list = document.querySelector('.bd-two-lists label.is-left select'); list.value = ${JSON.stringify(text)}; list.dispatchEvent(new Event('change', { bubbles: true })); return list.value; })()`
    );
  const press = name => click('.bd-two-lists button', name);
  const canPress = name =>
    page(
      `![...document.querySelectorAll('.bd-two-lists button')].find(one => (one.getAttribute('aria-label') || one.textContent) === ${JSON.stringify(name)}).disabled`
    );
  // Two lists, as in Word: Add and Remove between them, and arrows for the order.
  async function changeToolbar() {
    await go('Quick Access Toolbar');
    result.toolbar = { before: await toolbarNow(), start: await rightNames() };
    await source('All commands');
    const names = (await commandNames()).filter(name => !['Save', 'Undo', 'Redo'].includes(name));
    const wanted = ['New slide', 'New form', 'Bold', 'Totals', 'Preview', 'Edit in grid view', 'Suggestions'].find(name => names.includes(name)) || names[0];
    const other = names.find(name => name !== wanted);
    result.toolbar.commands = names.length;
    await nameIn('Commands', wanted);
    await press('Add');
    result.toolbar.twice = await canPress('Add');
    await nameIn('Commands', other);
    await press('Add');
    Object.assign(result.toolbar, { wanted, other, added: await toolbarNow() });
    await picture('toolbar');
    await press('Move up');
    result.toolbar.up = await toolbarNow();
    await press('Move down');
    result.toolbar.down = [await toolbarNow(), await canPress('Move down')];
    await press('Remove');
    result.toolbar.removed = await toolbarNow();
    await nameIn('Quick Access Toolbar', 'Undo');
    await press('Remove');
    result.toolbar.withoutUndo = await toolbarNow();
    await page(
      `(() => { const list = document.querySelector('.bd-two-lists select[aria-label="Reset"]'); list.selectedIndex = 1; list.dispatchEvent(new Event('change', { bubbles: true })); })()`
    );
    result.toolbar.reset = await toolbarNow();
    await nameIn('Commands', wanted);
    await press('Add');
  }
  // Where the toolbar is when its tick says so.
  const toolbarPlace = () =>
    page(
      `(() => { const bar = document.querySelector('.bd-quick, #pages-quick-access').getBoundingClientRect(); return bar.top >= document.getElementById('toolbar').getBoundingClientRect().bottom - 1; })()`
    );
  async function toolbarBelow() {
    const places = [await toolbarPlace()];
    for (let turn = 0; turn < 2; turn += 1) {
      await openOptions();
      await go('Quick Access Toolbar');
      await click('.bd-options-tick', 'Show below the ribbon');
      await click('.bd-options-foot button', 'OK');
      await wait(300);
      if (!turn) await picture('toolbar-below');
      places.push(await toolbarPlace());
    }
    return places;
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

  await wait(2500);
  await openOptions();
  result.list = await page(`[...document.querySelectorAll('.bd-options-list button')].map(line => line.textContent)`);
  // It is a tab of File, with every page as a picture, and nothing lies over another tab.
  const inTab = () =>
    page(
      `({ tab: document.querySelector('.bd-file-rail [aria-current="page"]')?.dataset.page, inside: document.querySelector('.bd-options').parentElement.className, windows: document.querySelectorAll('dialog[open]').length, tiles: document.querySelectorAll('.bd-options-tiles button').length, groups: [...document.querySelectorAll('.bd-options-all h2')].map(one => one.textContent) })`
    );
  result.first = await inTab();
  // Every page opens, and every switch is turned over and back again.
  for (const name of result.list) {
    await go(name);
    if ((await title()) !== name) throw new Error(`${name} opened ${await title()}`);
    await picture(`light-${name.replaceAll(' ', '-')}`);
    if (name === 'Customise the ribbon') {
      await ribbonList();
      await hideAndShowTab();
    }
    if (name === 'Quick Access Toolbar') await changeToolbar();
    const changed = [];
    for (const { name: setting, on } of await ticks()) {
      await click('.bd-options-tick', setting);
      const now = (await ticks()).find(one => one.name === setting)?.on;
      changed.push([setting, on, now]);
      await click('.bd-options-tick', setting);
    }
    result.pages[name] = { changed, after: await ticks(), words: await page(`document.querySelector('.bd-options-page').innerText`), out: await sticksOut() };
  }

  // What the switches of Accessibility and the ribbon do is really done, and undone.
  const effects = () =>
    page(
      `(() => { const probe = document.createElement('div'); probe.style.transition = 'opacity 1s'; probe.className = 'bd-mini-toolbar'; document.body.append(probe); const look = getComputedStyle(probe); const found = { motion: look.transitionDuration, smallToolbar: look.display, tips: [...document.querySelectorAll('#toolbar button')].map(one => one.title).join('').length }; probe.remove(); return found; })()`
    );
  const ribbonShows = async () => {
    await click('.bd-options-foot button', 'OK');
    await wait(300);
    const shows = await page(`document.getElementById('toolbar').checkVisibility()`);
    await openOptions();
    return shows;
  };
  const turnAll = async () => {
    for (const name of ['General options', 'Accessibility']) {
      await go(name);
      for (const { name: setting } of await ticks())
        if (setting.startsWith('Show') && !setting.startsWith('Show the Home')) await click('.bd-options-tick', setting);
    }
  };
  result.effects = [await effects()];
  await turnAll();
  result.effects.push(await effects());
  await turnAll();
  result.effects.push(await effects());
  await go('Customise the ribbon');
  if ((await ticks()).some(one => one.name === 'Collapse the ribbon')) {
    result.collapse = [await ribbonShows()];
    for (let turn = 0; turn < 2; turn += 1) {
      await go('Customise the ribbon');
      await click('.bd-options-tick', 'Collapse the ribbon');
      result.collapse.push(await ribbonShows());
    }
  }
  await go(result.list.at(-2));
  await go(result.list.at(-1));

  // Back, Forward, Show all and search.
  await click('.bd-options-top button', 'Back');
  result.moves = [await title()];
  await click('.bd-options-top button', 'Forward');
  result.moves.push(await title());
  await click('.bd-options-top button', 'Show all');
  await picture('light-all');
  result.tiles = await page(`[...document.querySelectorAll('.bd-options-tiles button')].map(tile => tile.textContent)`);
  await click('.bd-options-tiles button', 'Save');
  result.moves.push(await title());
  const search = async words => {
    await page(
      `(() => { const field = document.querySelector('.bd-options-top input'); field.value = ${JSON.stringify(words)}; field.dispatchEvent(new Event('input', { bubbles: true })); })()`
    );
    await wait(200);
    return ticks();
  };
  result.found = (await search('autosave')).map(one => one.name);
  await picture('light-search');
  result.none = [await search('zzzz'), await page(`document.querySelector('.bd-options-page').innerText.includes('No settings match that.')`)];
  await search('');

  // Cancel puts everything back: a switch, the colours, a tab and the toolbar.
  const state = async () => {
    await go('General options');
    return { ticks: await ticks(), look: await chosen(), tabs: await tabsNow(), toolbar: await toolbarNow() };
  };
  const changeAll = async look => {
    await go('General options');
    for (const { name } of await ticks()) await click('.bd-options-tick', name);
    await choose(look);
    await go('Customise the ribbon');
    if (result.ticks.hidden) await click(`${tree} > li:nth-child(2) > .bd-ribbon-line > .bd-ribbon-tick`);
    await go('Quick Access Toolbar');
    if (await nameIn('Quick Access Toolbar', 'Undo')) await press('Remove');
    else {
      await source('All commands');
      await nameIn('Commands', 'Undo');
      await press('Add');
      for (let moves = 0; moves < 2; moves += 1) await press('Move up');
    }
    await wait(300);
  };
  await click('.bd-options-foot button', 'OK');
  result.closed = [await isOpen()];
  await openOptions();
  const before = await state();
  await changeAll('Dark');
  const during = await state();
  await click('.bd-options-foot button', 'Cancel');
  result.closed.push(await isOpen());
  await openOptions();
  result.cancel = { before, during, after: await state() };
  // Every look is there as a row, and says which one is in use.
  result.looks = [];
  await go('General options');
  for (const look of await page(`[...document.querySelectorAll('.bd-options-looks input')].map(one => one.value)`)) {
    await choose(look);
    await wait(200);
    result.looks.push([
      look,
      await chosen(),
      await page(`[...document.querySelectorAll('.bd-options-look small')].filter(one => one.checkVisibility()).length`),
      await page(`document.documentElement.matches('.bd-dark, .pages-dark-mode')`)
    ]);
  }
  await choose(before.look);
  // OK keeps it, and so does leaving the tab.
  await changeAll('Dark');
  const kept = await state();
  await click('.bd-options-foot button', 'OK');
  await openOptions();
  await go('Save');
  contents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
  contents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
  await wait(300);
  result.closed.push(await isOpen());
  await openOptions();
  result.ok = { kept, after: await state() };
  result.isDark = await page(`document.documentElement.matches('.bd-dark, .pages-dark-mode')`);
  for (const name of result.list) {
    await go(name);
    if (name === 'Customise the ribbon') await click(`${tree} > li:first-child .bd-ribbon-arrow`, '');
    await wait(150);
    await picture(`dark-${name.replaceAll(' ', '-')}`);
  }
  await click('.bd-options-top button', 'Show all');
  await picture('dark-all');
  // The words can be read on what is behind them, in the dark too.
  result.contrast = await page(
    `(() => { const rgb = colour => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = colour; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; }; const light = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0); const behind = part => { for (let p = part; p; p = p.parentElement) { const c = rgb(getComputedStyle(p).backgroundColor); if (c[3] > 250) return c; } return [255, 255, 255, 255]; }; return [...document.querySelectorAll('.bd-options h1, .bd-options-list button, .bd-options-tiles button, .bd-options-foot button')].map(part => { const [a, b] = [light(rgb(getComputedStyle(part).color)), light(behind(part))].sort((x, y) => y - x); return [part.textContent, Math.round((a + .05) / (b + .05) * 10) / 10]; }); })()`
  );
  // Everything as it was at the start, for what follows.
  await changeAll(before.look);
  await click('.bd-options-foot button', 'OK');
  await wait(300);

  // In a small window everything still fits.
  window.setContentSize(700, 560);
  await wait(500);
  await openOptions();
  result.small = {};
  for (const name of result.list) {
    await go(name);
    const out = await sticksOut();
    if (out.length) result.small[name] = out;
  }
  await picture('small');
  await click('.bd-options-foot button', 'OK');
  window.setContentSize(1400, 900);
  await wait(500);

  result.toolbar.below = await toolbarBelow();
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
  // The dots at its end go straight to the toolbar, over the work.
  if (await page(`Boolean(document.querySelector('.bd-file-area:not([hidden])'))`)) await click('.bd-file-rail .is-back');
  await click('.bd-quick-more');
  result.toolbar.dots = [(await inTab()).tab, await title()];
  await click('.bd-options-foot button', 'OK');
  await openOptions();
  await go('Keyboard shortcuts');
  await click('.bd-options-more button', 'Keyboard shortcuts');
  await wait(400);
  result.shortcuts = await page(
    `[...document.querySelectorAll('[aria-label="Keyboard shortcuts"]:not(button, section)')].some(part => part.checkVisibility())`
  );
}

require(path.join(root, 'src', 'main.js'));
