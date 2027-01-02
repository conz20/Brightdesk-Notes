// Runs the real program and uses the ribbon with Alt and letters, as a person without a mouse would.
// Started by tests/key-letters.e2e.test.js; it writes what it saw to BRIGHTDESK_KEY_LETTERS_RESULT.
'use strict';

const { app, dialog } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const profile = process.env.BRIGHTDESK_KEY_LETTERS_PROFILE;
const pictures = process.env.BRIGHTDESK_KEY_LETTERS_PICTURES;
app.setPath('userData', profile);
app.setAppPath(root);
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
const ALT = 1;
const CTRL = 2;

async function work(window) {
  const contents = window.webContents;
  const run = code =>
    contents.executeJavaScript(code, true).catch(error => {
      throw new Error(`${error.message} Script: ${code.slice(0, 160)}`);
    });
  contents.debugger.attach('1.3');
  const send = (method, params) => contents.debugger.sendCommand(method, params);
  const down = (key, modifiers = 0, text) =>
    send('Input.dispatchKeyEvent', {
      type: text ? 'keyDown' : 'rawKeyDown',
      key,
      modifiers,
      text
    });
  const up = (key, modifiers = 0) => send('Input.dispatchKeyEvent', { type: 'keyUp', key, modifiers });
  const press = async (key, modifiers = 0) => {
    await down(key, modifiers, key.length === 1 && !modifiers ? key : undefined);
    await up(key, modifiers);
    await wait(250);
  };
  const alt = async () => {
    await down('Alt', ALT);
    await up('Alt');
    await wait(250);
  };
  const marks = () => run(`[...document.querySelectorAll('.bd-key-tips span')].map(mark => mark.textContent)`);
  const picture = async name => {
    if (pictures) fs.writeFileSync(path.join(pictures, `${name}.png`), (await contents.capturePage()).toPNG());
  };
  const openTab = () => run(`document.querySelector('#ribbon-tabs [aria-selected="true"]')?.textContent.trim() ?? ''`);

  window.setContentSize(1400, 900);
  await wait(4000);
  // Leave the first page, where there is no ribbon to use.
  await run(`document.querySelectorAll('dialog[open]').forEach(box => box.close()); 1`);
  const filePage = `[...document.querySelectorAll('.bd-file-area')].some(part => part.getClientRects().length)`;
  for (let i = 0; i < 4 && (await run(filePage)); i += 1) await press('Escape');

  const result = { filePage: await run(filePage) };
  result.tabs = await run(
    `[...document.querySelectorAll('.bd-file, #pages-file-button, #ribbon-tabs button')].filter(button => button.getClientRects().length).map(button => button.textContent.trim())`
  );
  result.before = await marks();

  // Alt shows the tab letters, and Alt again puts them away.
  await alt();
  result.first = await marks();
  await picture('tabs');
  await alt();
  result.away = await marks();

  const look = async () => ({
    buttons: await run(
      `[...document.querySelectorAll('#toolbar :is(button, select, input)')].filter(part => part.getClientRects().length && !part.disabled && part.getAttribute('aria-disabled') !== 'true').length`
    ),
    overlapping: await run(`(() => {
      const places = [...document.querySelectorAll('.bd-key-tips span')].map(mark => mark.getBoundingClientRect());
      return places.flatMap((one, at) => places.slice(at + 1).filter(two => one.left < two.right && two.left < one.right && one.top < two.bottom && two.top < one.bottom)).length;
    })()`)
  });
  // Some windows have tabs, and some have one bar of buttons.
  const hasTabs = result.tabs.length > 1;
  await alt();
  result.start = await look();
  await alt();

  // Each tab: open it by its letter, then look at the letters of its buttons.
  result.each = {};
  for (const letter of hasTabs ? result.first.filter(mark => /^[A-Z]$/.test(mark) && mark !== 'F' && mark !== 'Q') : []) {
    await alt();
    await press(letter.toLowerCase());
    const name = await openTab();
    result.each[letter] = {
      tab: name,
      marks: await marks(),
      ...(await look())
    };
    await picture(`tab-${name.toLowerCase().replaceAll(/[^a-z]+/g, '-') || letter}`);
    // Esc goes back to the tabs, and Esc again leaves.
    await press('Escape');
    result.each[letter].back = await marks();
    await press('Escape');
    result.each[letter].left = await marks();
  }

  // The letters press the real button.
  const home = Object.keys(result.each)[0];
  await alt();
  if (hasTabs) await press(home.toLowerCase());
  const chosen = await run(`(() => {
    const button = [...document.querySelectorAll('#toolbar button')].find(part => part.getClientRects().length && !part.disabled);
    window.__pressed = 0;
    button.addEventListener('click', event => { window.__pressed += 1; event.stopImmediatePropagation(); }, { capture: true, once: true });
    const place = button.getBoundingClientRect();
    const middle = place.left + place.width / 2;
    const near = [...document.querySelectorAll('.bd-key-tips span')].map(mark => ({ code: mark.textContent, at: mark.getBoundingClientRect() }));
    return near.sort((a, b) => Math.hypot(a.at.left + a.at.width / 2 - middle, a.at.top - place.bottom) - Math.hypot(b.at.left + b.at.width / 2 - middle, b.at.top - place.bottom))[0].code;
  })()`);
  for (const letter of chosen.toLowerCase()) await press(letter);
  result.pressed = {
    code: chosen,
    times: await run('window.__pressed'),
    marks: await marks()
  };

  // Alt and a tab letter together opens the tab and shows its letters, as before but with the next step.
  if (hasTabs) {
    await down('Alt', ALT);
    await down(home.toLowerCase(), ALT);
    await up(home.toLowerCase(), ALT);
    await up('Alt');
    await wait(300);
    result.together = (await marks()).length;
    await press('Escape');
    await press('Escape');
  }

  // Search opens from its letter, and with Alt and the letter together.
  const searching = `document.activeElement?.matches('input[type="search"]') === true`;
  result.search = {};
  await alt();
  await press('q');
  result.search.letter = await run(searching);
  await run(`document.activeElement.blur(); 1`);
  await down('Alt', ALT);
  await down('q', ALT);
  await up('q', ALT);
  await up('Alt');
  await wait(250);
  result.search.together = await run(searching);
  await run(`document.activeElement.blur(); 1`);

  // In a program for writing, the letters for Bold change the chosen words and leave them chosen.
  const page = await run(`(() => {
    const editor = [...document.querySelectorAll('#editor, #notes-editor')].find(part => part.isContentEditable && part.getClientRects().length);
    if (!editor || !document.querySelector('#toolbar [aria-label^="Bold"]')) return false;
    editor.focus();
    return true;
  })()`);
  if (page) {
    for (const letter of 'hello') await press(letter);
    await run(`getSelection().modify('extend', 'backward', 'word'); 1`);
    const weight = `Number(getComputedStyle(getSelection().getRangeAt(0).startContainer.parentElement).fontWeight)`;
    const chosenWords = () => run(`({ text: String(getSelection()), weight: ${weight} })`);
    const before = await chosenWords();
    await alt();
    await press(home.toLowerCase());
    const bold = await run(`(() => {
      const place = document.querySelector('#toolbar [aria-label^="Bold"]').getBoundingClientRect();
      const marks = [...document.querySelectorAll('.bd-key-tips span')].map(mark => ({ code: mark.textContent, at: mark.getBoundingClientRect() }));
      const far = mark => Math.hypot(mark.at.left + mark.at.width / 2 - place.left - place.width / 2, mark.at.top - place.bottom);
      return marks.sort((one, two) => far(one) - far(two))[0].code;
    })()`);
    for (const letter of bold.toLowerCase()) await press(letter);
    result.bold = { code: bold, before, after: await chosenWords() };
  }

  // While the letters are shown nothing is typed, and a wrong letter does nothing.
  await run(`(() => {
    const box = document.createElement('textarea');
    box.id = 'letters-box';
    box.style.cssText = 'position:fixed;left:200px;top:500px;width:300px;height:60px;z-index:10';
    document.body.append(box);
    box.focus();
  })()`);
  const box = `document.getElementById('letters-box')`;
  await press('a');
  await alt();
  await press('9');
  result.wrongKey = {
    text: await run(`${box}.value`),
    marks: (await marks()).length
  };
  await press('Escape');
  await press('b');
  result.typed = await run(`${box}.value`);
  result.focus = await run(`document.activeElement === ${box}`);

  // Ctrl+Alt, Alt with a mouse click and Alt with another key are not a press of Alt alone.
  await down('Control', CTRL);
  await down('Alt', CTRL + ALT);
  await up('Alt', CTRL);
  await up('Control');
  await wait(200);
  result.ctrlAlt = (await marks()).length;
  await down('Alt', ALT);
  for (const type of ['mousePressed', 'mouseReleased'])
    await send('Input.dispatchMouseEvent', {
      type,
      x: 300,
      y: 530,
      button: 'left',
      clickCount: 1,
      modifiers: ALT
    });
  await up('Alt');
  await wait(200);
  result.altClick = (await marks()).length;

  // A click puts the letters away, and they stay away while a box is open.
  await alt();
  const shown = (await marks()).length;
  for (const type of ['mousePressed', 'mouseReleased'])
    await send('Input.dispatchMouseEvent', {
      type,
      x: 300,
      y: 530,
      button: 'left',
      clickCount: 1
    });
  await wait(200);
  result.click = { shown, after: (await marks()).length };
  await run(`(() => { const one = document.createElement('dialog'); one.id = 'letters-dialog'; document.body.append(one); one.showModal(); })()`);
  await alt();
  result.inDialog = (await marks()).length;
  await run(`document.getElementById('letters-dialog').remove(); 1`);

  contents.debugger.detach();
  return result;
}

let started = false;
app.on('browser-window-created', (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once('did-finish-load', () =>
    work(window)
      .catch(error => ({ error: String(error?.stack || error) }))
      .then(result => fs.writeFileSync(process.env.BRIGHTDESK_KEY_LETTERS_RESULT, JSON.stringify(result)))
      .finally(() => app.exit(0))
  );
});
require(path.join(root, 'src', 'main.js'));
