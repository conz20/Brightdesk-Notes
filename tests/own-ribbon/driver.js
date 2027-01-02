// Runs the product and makes a ribbon tab of its own through File, Options, Customise the ribbon. Started by
// tests/own-ribbon.e2e.test.js; it writes what it saw to BRIGHTDESK_RIBBON_RESULT.
'use strict';

const { app, dialog } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const profile = process.env.BRIGHTDESK_RIBBON_PROFILE;
const resultFile = process.env.BRIGHTDESK_RIBBON_RESULT;
app.setPath('userData', profile);
app.setAppPath(root);
// The same language on every computer: Windows and macOS do not listen to LANG.
app.getPreferredSystemLanguages = () => ['en-AU'];
app.getSystemLocale = () => 'en-AU';
app.getLocale = () => 'en-AU';
app.getLocaleCountryCode = () => 'AU';
const terms = fs.readFileSync(path.join(root, 'TERMS_AND_CONDITIONS.txt'), 'utf8');
fs.writeFileSync(
  path.join(profile, 'terms-acceptance.json'),
  JSON.stringify({
    accepted: true,
    termsSha256: crypto.createHash('sha256').update(terms).digest('hex')
  })
);
dialog.showMessageBox = async () => ({ response: 1 });
const wait = time => new Promise(resolve => setTimeout(resolve, time));

// Everything below runs inside the window.
const helpers = `
  window.confirm = () => true;
  const soon = async (what, find) => {
    const end = Date.now() + 30000;
    for (let found = find(); ; found = find()) {
      if (found) return found;
      if (Date.now() > end) throw new Error(what + ' did not appear in 30 seconds');
      await new Promise(r => setTimeout(r, 50));
    }
  };
  const pause = time => new Promise(r => setTimeout(r, time));
  const box = () => document.querySelector('.bd-two-lists');
  const tool = words => [...box().querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.textContent) === words);
  const list = name => box().querySelector('[role="tree"][aria-label="' + name + '"]');
  const lineOf = part => ({
    key: part.dataset.key,
    name: part.querySelector('.bd-ribbon-name').textContent,
    level: Number(part.getAttribute('aria-level')),
    hasPicture: Boolean(part.querySelector('.bd-ribbon-picture').firstElementChild),
    ticked: part.querySelector(':scope > .bd-ribbon-line > .bd-ribbon-tick')?.checked ?? null,
    isFixed: part.querySelector(':scope > .bd-ribbon-line > .bd-ribbon-tick')?.disabled ?? null
  });
  const all = name => [...list(name).querySelectorAll('[role="treeitem"]')];
  const pick = (name, test) => {
    const part = all(name).find(one => test(lineOf(one)));
    if (!part) throw new Error('No line to choose');
    part.querySelector('.bd-ribbon-line').click();
  };
  const english = part => window.BrightdeskWindowWords.nameOf((!part.hasAttribute('aria-label') && part.querySelector('.bd-caption')) || part);
  window.__ribbon = {
    async open() {
      (await soon('File', () => [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === 'File'))).click();
      await pause(200);
      (await soon('Options', () => document.querySelector('.bd-file-rail button[data-page="options"]'))).click();
      (await soon('Ribbon', () => [...document.querySelectorAll('.bd-options-list button')].find(b => b.textContent === 'Customise the ribbon'))).click();
      await soon('The ribbon page', box);
      const from = box().querySelector('label.is-left select');
      from.value = 'All commands';
      from.dispatchEvent(new Event('change', { bubbles: true }));
      return 1;
    },
    commands() {
      return all('Commands').map(lineOf);
    },
    seen(name) {
      return all(name).filter(part => part.checkVisibility()).map(part => lineOf(part).name);
    },
    arrow(name, key) {
      all(name).find(part => part.dataset.key === key).querySelector('.bd-ribbon-arrow').click();
      return 1;
    },
    choose(caption) {
      pick('Commands', line => line.name === caption);
      return 1;
    },
    mark(key) {
      pick('Your ribbon', line => line.key === key);
      return 1;
    },
    press(words) {
      const button = tool(words);
      if (!button || button.disabled) throw new Error(words + ' cannot be pressed');
      button.click();
      return 1;
    },
    tree() {
      return all('Your ribbon').map(lineOf);
    },
    tick(key) {
      const box = all('Your ribbon').find(part => part.dataset.key === key).querySelector('.bd-ribbon-tick');
      if (!box || box.disabled) throw new Error(key + ' has no tick to change');
      box.click();
      return 1;
    },
    said() {
      return box().querySelector('.bd-two-lists-said').textContent;
    },
    reset() {
      const list = box().querySelector('select[aria-label="Reset"]');
      list.selectedIndex = 1;
      list.dispatchEvent(new Event('change', { bubbles: true }));
      return 1;
    },
    close() {
      [...document.querySelectorAll('.bd-options-foot button')].find(b => b.textContent === 'OK').click();
      return 1;
    },
    tabs() {
      return [...document.querySelectorAll('#ribbon-tabs [role="tab"]')].filter(b => b.checkVisibility()).map(b => b.textContent);
    },
    async openTab(name) {
      [...document.querySelectorAll('#ribbon-tabs [role="tab"]')].find(b => b.textContent === name).click();
      await pause(300);
      return [...document.querySelectorAll('#toolbar .bd-group')].map(g => ({
        name: g.querySelector('.bd-group-label')?.textContent,
        buttons: [...g.querySelectorAll('button')].map(english),
        pictures: [...g.querySelectorAll('button')].filter(b => b.querySelector('svg, [data-own-words]')).length
      }));
    },
    // A button on this tab that can be pressed now and opens no list.
    async usable(name) {
      [...document.querySelectorAll('#ribbon-tabs [role="tab"]')].find(b => b.textContent === name).click();
      await pause(300);
      const button = [...document.querySelectorAll('#toolbar .bd-group button.bd-tool')].find(b => b.checkVisibility() && !b.disabled && !b.matches('[aria-haspopup], .has-menu') && english(b));
      return english(button);
    },
    // Writes down which real buttons are pressed, and stops them there.
    listen() {
      window.__pressed = [];
      document.addEventListener('click', event => {
        const button = event.target.closest?.('#toolbar button:not(.bd-own-command)');
        if (!button) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        window.__pressed.push(english(button));
      }, true);
      return 1;
    },
    async click(caption) {
      const button = [...document.querySelectorAll('#toolbar button.bd-own-command')].find(b => english(b) === caption);
      if (!button) throw new Error(caption + ' is not on the tab');
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      button.click();
      await pause(400);
      return 1;
    },
    saved() {
      return Object.entries(localStorage).find(([key]) => /^brightdesk-.*-own-ribbon$/.test(key))?.[1] ?? null;
    }
  };
  1`;

async function work(window) {
  const contents = window.webContents;
  // Each step is one call. An error inside the window says which step it was in.
  const run = async code => {
    if (code === helpers) return contents.executeJavaScript(code, true);
    const { value, error } = await contents.executeJavaScript(
      `(async () => { try { return { value: await (${code}) }; } catch (error) { return { error: String(error?.stack || error) }; } })()`,
      true
    );
    if (error) throw new Error(`${code}: ${error}`);
    return value;
  };
  const key = async (keyCode, modifiers = []) => {
    contents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
    contents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
    await wait(200);
  };
  window.setContentSize(1400, 1000);
  await wait(1500);
  await run(helpers);
  await key('Escape');
  const result = {};
  result.tabsBefore = await run('__ribbon.tabs()');
  const second = result.tabsBefore[1];
  result.second = second;
  result.picks = [await run(`__ribbon.usable(${JSON.stringify(result.tabsBefore[0])})`), await run(`__ribbon.usable(${JSON.stringify(second)})`)];
  const [first, other] = result.picks.map(name => JSON.stringify(name));
  await run('__ribbon.open()');
  result.commands = await run('__ribbon.commands()');
  result.closed = await run("__ribbon.seen('Your ribbon')");
  const secondKey = (await run('__ribbon.tree()')).filter(line => line.level === 1)[1].key;
  result.secondKey = secondKey;
  await run("__ribbon.press('New tab')");
  result.newTab = await run('__ribbon.tree()');
  await run(`__ribbon.choose(${first})`);
  await run("__ribbon.press('Add')");
  await run("__ribbon.press('Add')");
  result.again = await run('__ribbon.said()');
  await run(`__ribbon.choose(${other})`);
  await run("__ribbon.press('Add')");
  await run(`__ribbon.tick(${JSON.stringify(secondKey)})`);
  // The tab gets a name of its own.
  await run("__ribbon.mark('own-t1')");
  await run("__ribbon.press('Rename')");
  await run(`(() => {
    const box = [...document.querySelectorAll('dialog[open]')].at(-1);
    const field = box.querySelector('input');
    field.value = 'My work';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    [...box.querySelectorAll('button')].find(b => b.textContent === 'Rename').click();
    return 1;
  })()`);
  await wait(200);
  await run("__ribbon.press('Move up')");
  result.movedUp = await run('__ribbon.tabs()');
  await run("__ribbon.press('Move down')");
  await run("__ribbon.press('New group')");
  result.tree = await run('__ribbon.tree()');
  const shots = process.env.BRIGHTDESK_RIBBON_SHOT;
  const shoot = async name => {
    if (shots) fs.writeFileSync(path.join(shots, name), (await contents.capturePage()).toPNG());
  };
  await wait(300);
  await shoot('editor.png');
  await run('__ribbon.close()');
  await wait(300);
  result.tabsAfter = await run('__ribbon.tabs()');
  // File is left by its own button when it is still open.
  await key('Escape');
  result.ownTab = await run("__ribbon.openTab('My work')");
  await shoot('tab.png');
  await run('__ribbon.listen()');
  await run(`__ribbon.click(${first})`);
  await run(`__ribbon.click(${other})`);
  result.pressed = await run('window.__pressed');
  result.tabsAfterPress = await run('__ribbon.tabs()');
  result.saved = await run('__ribbon.saved()');
  // The choices are still there after the window is loaded again.
  contents.reload();
  await new Promise(resolve => contents.once('did-finish-load', resolve));
  await wait(2500);
  await run(helpers);
  await key('Escape');
  result.tabsReloaded = await run('__ribbon.tabs()');
  await run('__ribbon.open()');
  await run('__ribbon.reset()');
  await run('__ribbon.close()');
  result.tabsReset = await run('__ribbon.tabs()');
  fs.writeFileSync(resultFile, JSON.stringify(result));
}

let started = false;
app.on('browser-window-created', (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once('did-finish-load', () =>
    work(window)
      .catch(error => fs.writeFileSync(resultFile, JSON.stringify({ error: String(error?.stack || error) })))
      .finally(() => app.exit(0))
  );
});
require(path.join(root, 'src', 'main.js'));
