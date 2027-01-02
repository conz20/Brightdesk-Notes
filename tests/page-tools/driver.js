// Runs Brightdesk Notes and uses the page tools as a person would, with real key presses.
// Started by tests/notes-page-tools.e2e.test.js; it writes what it saw to BRIGHTDESK_TOOLS_RESULT.
'use strict';

const { app, BrowserWindow, dialog, ipcMain, session, systemPreferences } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const profile = process.env.BRIGHTDESK_TOOLS_PROFILE;
const resultFile = process.env.BRIGHTDESK_TOOLS_RESULT;
const pictures = process.env.BRIGHTDESK_TOOLS_PICTURES;
app.setPath('userData', profile);
// A pretend microphone that beeps, so recording is tested without a real one.
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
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
dialog.showOpenDialog = async () => ({
  canceled: false,
  filePaths: [process.env.BRIGHTDESK_TOOLS_FOLDER]
});
// A Mac asks the person for the microphone, and nobody is there to answer during a test.
if (process.platform === 'darwin') systemPreferences.askForMediaAccess = async () => true;
const wait = time => new Promise(resolve => setTimeout(resolve, time));

const requests = [];
const problems = [];
app.whenReady().then(() =>
  session.defaultSession.webRequest.onBeforeRequest((details, answer) => {
    const inside = /^(?:file|data|blob|devtools|brightdesk[\w-]*):/.test(details.url);
    if (!inside) requests.push(details.url);
    answer({ cancel: !inside });
  })
);

async function work(window) {
  const contents = window.webContents;
  contents.on('console-message', event => {
    if (event.level === 'error') problems.push(event.message);
  });
  const run = code => contents.executeJavaScript(`(async () => { ${code} })()`, true);
  contents.debugger.attach('1.3');
  const send = (method, params) => contents.debugger.sendCommand(method, params);
  const KEYS = {
    Enter: [13, '\r'],
    Tab: [9],
    Escape: [27],
    Shift: [16],
    ' ': [32, ' '],
    F3: [114],
    ArrowLeft: [37]
  };
  const press = async (key, modifiers = 0) => {
    const [code, text] = KEYS[key] || [key.toUpperCase().charCodeAt(0), modifiers ? undefined : key];
    const common = {
      key,
      code: /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : /^\d$/.test(key) ? `Digit${key}` : key === ' ' ? 'Space' : key,
      windowsVirtualKeyCode: code,
      modifiers
    };
    await send('Input.dispatchKeyEvent', {
      type: text ? 'keyDown' : 'rawKeyDown',
      ...common,
      ...(text ? { text } : {})
    });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
    await wait(60);
  };
  // Shortcuts use Command on a Mac. With BRIGHTDESK_TOOLS_AS_MAC the window believes it is on one, to try that elsewhere.
  const asMac = process.env.BRIGHTDESK_TOOLS_AS_MAC === '1';
  const CTRL = process.platform === 'darwin' || asMac ? 4 : 2;
  const typeKeys = async text => {
    for (const letter of text) {
      if (letter === '\n') await press('Enter');
      else if (letter === ' ') await press(' ');
      else
        for (const type of ['keyDown', 'keyUp'])
          await send('Input.dispatchKeyEvent', {
            type,
            key: letter,
            ...(type === 'keyDown' ? { text: letter } : {})
          });
    }
    await wait(200);
  };
  const clickAt = async ({ x, y }) => {
    for (const type of ['mousePressed', 'mouseReleased'])
      await send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        clickCount: 1
      });
    await wait(250);
  };
  // Presses a button or menu line that can be seen, by its words.
  const pressButton = async words => {
    const spot = await run(`const words = ${JSON.stringify(words)};
      const all = [...document.querySelectorAll('.bd-menu button, dialog[open] button, #toolbar button, #ribbon-tabs button, .notes-find-bar button, .bd-pane button, .notes-part-tools button')];
      const button = all.find(item => item.checkVisibility() && window.BrightdeskWindowWords.nameOf(item) === words);
      if (!button) return null;
      button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const box = button.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };`);
    if (!spot) throw new Error(`There is no button "${words}"`);
    await clickAt(spot);
  };
  const tab = async name => {
    await run(`state.ribbonTab = ${JSON.stringify(name)}; renderToolbar();`);
    await wait(250);
  };
  const newPage = async () => {
    await run(
      "createNotesPage(null, 'section'); $('notes-editor').focus(); getSelection().selectAllChildren($('notes-editor')); getSelection().collapseToEnd();"
    );
    await wait(250);
  };
  const saved = () =>
    run(
      "return { title: activeNotesPage().title, content: activeNotesPage().content, text: $('notes-editor').innerText, status: $('save-status').textContent };"
    );
  const cursorIn = (selector, index = 0) =>
    run(
      `$('notes-editor').focus(); const item = $('notes-editor').querySelectorAll(${JSON.stringify(selector)})[${index}]; getSelection().selectAllChildren(item); getSelection().collapseToEnd();`
    );
  const picture = async name => {
    if (!pictures) return;
    await wait(300);
    fs.writeFileSync(path.join(pictures, `${name}.png`), (await window.capturePage()).toPNG());
  };

  if (asMac) await send('Emulation.setUserAgentOverride', { userAgent: contents.getUserAgent(), platform: 'MacIntel' });
  window.setContentSize(1500, 950);
  const end = Date.now() + 30000;
  while (
    !(await run("return Boolean(window.BrightdeskNotesPage && document.querySelector('.bd-share') && document.querySelector('#toolbar button'));")) &&
    Date.now() < end
  )
    await wait(300);
  await wait(1500);
  await run(
    "document.querySelector('.bd-file-area') && document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); window.confirm = () => true;"
  );
  await wait(400);
  await press('Escape');
  await wait(500);
  const result = {};

  // Sums
  await newPage();
  await typeKeys('Paint 3*12.50= \n2+2=\nroom=\n');
  result.sums = await saved();

  // Tags on lines, and the same one taken off again
  await newPage();
  await typeKeys('Passport');
  await press('4', CTRL);
  await typeKeys('\nAnn');
  await press('7', CTRL);
  await typeKeys('\nNothing');
  await press('9', CTRL);
  await press('9', CTRL);
  result.tagged = await saved();
  await run('window.BrightdeskNotesTools.findTags();');
  await wait(300);
  result.tagPane = await run("return $('notes-tags-list').innerText;");
  await pressButton('Make a summary page');
  result.tagPage = await saved();

  // A table: the tab comes with the cursor and goes when it leaves
  await newPage();
  await run(
    "document.execCommand('insertHTML', false, '<table><tbody><tr><td>Name</td><td>Age</td></tr><tr><td>Bo</td><td>10</td></tr><tr><td>Al</td><td>9</td></tr></tbody></table><p>After</p>'); saveActiveNotesPage();"
  );
  await cursorIn('td', 3);
  await wait(300);
  const tabs = () => run("return [...document.querySelectorAll('#ribbon-tabs button')].map(item => item.textContent);");
  result.tabsInTable = await tabs();
  await pressButton('Table tools');
  await pressButton('Header row');
  await pressButton('Sort A to Z');
  result.sorted = await run(
    "return [...$('notes-editor').querySelectorAll('tr')].map(row => [...row.cells].map(cell => cell.tagName + ':' + cell.textContent));"
  );
  await cursorIn('td', 0);
  await pressButton('Row below');
  await pressButton('Column right');
  result.grown = await run("return [...$('notes-editor').querySelectorAll('tr')].map(row => row.cells.length);");
  await cursorIn('td', 0);
  await pressButton('Cell colour');
  await pressButton('Yellow');
  await pressButton('Merge cells');
  result.merged = await saved();
  await picture('table');
  await run('renderNotesWorkspace();');
  result.reopened = await run(
    "const cell = $('notes-editor').querySelector('td[colspan]'); return cell && { span: cell.colSpan, colour: cell.style.backgroundColor };"
  );
  await cursorIn('td[colspan]');
  await wait(200);
  await pressButton('Table tools');
  await pressButton('Split cell');
  await pressButton('Delete column');
  await pressButton('Delete row');
  result.shrunk = await run("return [...$('notes-editor').querySelectorAll('tr')].map(row => row.cells.length);");
  await cursorIn('td:last-child', 1);
  await press('Tab');
  result.afterTab = await run("return $('notes-editor').querySelectorAll('tr').length;");
  await cursorIn('p', (await run("return $('notes-editor').querySelectorAll('p').length;")) - 1);
  await wait(300);
  result.tabsAfter = await tabs();
  result.tabAfter = await run('return state.ribbonTab;');

  // Merging down and across, checked against how the browser itself lays the table out
  result.grids = await run(`
    const editor = $('notes-editor');
    const count = () => { const rows = [...editor.querySelector('table').rows]; const filled = rows.map(() => 0);
      rows.forEach((row, y) => [...row.cells].forEach(cell => { for (let down = 0; down < cell.rowSpan; down++) filled[y + down] += cell.colSpan; })); return filled; };
    const at = async (selector, caption) => { getSelection().collapse(editor.querySelector(selector), 0); await new Promise(done => setTimeout(done, 60)); state.ribbonTab = 'table'; renderToolbar();
      [...document.querySelectorAll('#toolbar button')].find(item => item.textContent === caption).click(); await new Promise(done => setTimeout(done, 60)); return count(); };
    const table = '<table><tbody><tr><td rowspan="2" class="x">a</td><td>b</td><td>c</td></tr><tr><td colspan="2">d</td></tr><tr><td>e</td><td>f</td><td>g</td></tr></tbody></table><p>x</p>';
    const all = {};
    for (const [caption, selector] of [['Row above', 'tr:nth-child(2) td'], ['Row below', 'tr:nth-child(1) td:nth-child(2)'], ['Column left', 'tr:nth-child(3) td:nth-child(3)'], ['Column right', 'tr:nth-child(1) td'], ['Delete row', 'tr:nth-child(1) td:nth-child(2)'], ['Delete column', 'tr:nth-child(3) td:nth-child(2)'], ['Split cell', 'tr:nth-child(1) td'], ['Merge cells', 'tr:nth-child(2) td']]) {
      editor.innerHTML = table; editor.focus(); all[caption] = await at(selector, caption);
    }
    editor.innerHTML = '<p>Done</p>'; saveActiveNotesPage(); return all;`);
  await run("state.ribbonTab = 'home'; renderToolbar();");

  // Find on page, also when part of the word is bold
  await newPage();
  await run(
    "document.execCommand('insertHTML', false, '<p>Red apple, green ap<b>ple</b></p><p>APPLE pie</p><pre>const apple = 1; // note\\nreturn \"text\";</pre><p>pear</p>'); saveActiveNotesPage(); getSelection().removeAllRanges();"
  );
  const before = await saved();
  await pressButton('Find on page');
  await typeKeys('apple');
  result.found = await run("return { count: document.querySelector('.notes-find-bar span').textContent, marks: CSS.highlights.get('notes-found').size };");
  await press('Enter');
  await press('F3');
  result.foundThird = await run("return document.querySelector('.notes-find-bar span').textContent;");
  await picture('find');
  await press('Escape');
  await wait(400);
  result.afterFind = await run(
    "return { open: Boolean(document.querySelector('.notes-find-bar')), picked: getSelection().toString(), words: CSS.highlights.get('notes-code-word').size, texts: CSS.highlights.get('notes-code-text').size, notes: CSS.highlights.get('notes-code-note').size };"
  );
  result.findChangedNothing = (await saved()).content === before.content;

  // Code: Enter keeps one block, two at the end leave it
  await newPage();
  await typeKeys('one');
  await pressButton('More styles');
  await pressButton('Code');
  await typeKeys('\ntwo\n\nout');
  result.code = (await saved()).content;

  // Symbols, calendar
  await newPage();
  await typeKeys('Cost ');
  await tab('insert');
  await pressButton('Symbols');
  await picture('symbols');
  await pressButton('€');
  await typeKeys('5');
  result.symbol = (await saved()).text;
  await pressButton('Calendar');
  await run("const field = document.querySelector('dialog[open] input[type=month]'); field.value = '2027-02';");
  await run("document.querySelector('dialog[open] .is-main').click();");
  await wait(400);
  result.calendar = (await saved()).content;
  await picture('calendar');

  // A template of one's own, used for new pages in this section
  await run('window.BrightdeskFrame.ask = undefined;').catch(() => {});
  await run("$('notes-page-title').value = 'Lab'; $('notes-page-title').dispatchEvent(new Event('change'));");
  await tab('insert');
  await pressButton('New page');
  await pressButton('Save page as template');
  await run("document.querySelector('dialog[open] input').value = 'Lab report'; document.querySelector('dialog[open] .is-main').click();");
  await wait(300);
  await run(
    "window.BrightdeskNotesService.setSectionTemplate(activeNotesNotebook(), activeNotesSection().id, getNotesWorkspace().pageTemplates[0].id, 'local-owner');"
  );
  await newPage();
  result.fromTemplate = await saved();
  await run("window.BrightdeskNotesService.setSectionTemplate(activeNotesNotebook(), activeNotesSection().id, '', 'local-owner');");

  // A locked page
  await newPage();
  await typeKeys('Keep this');
  await tab('review');
  await pressButton('Lock page');
  await run("$('notes-editor').focus();");
  await typeKeys('X');
  await run("window.BrightdeskNotesTools.tagLine('sneaky'); $('notes-editor').append('direct'); saveActiveNotesPage();");
  await wait(200);
  result.locked = await saved();
  await picture('locked');
  await pressButton('Unlock page');
  await run("$('notes-editor').focus(); getSelection().selectAllChildren($('notes-editor')); getSelection().collapseToEnd();");
  await typeKeys('!');
  result.unlocked = await saved();

  // Direction, copies, level, links, back and forward
  await tab('view');
  await pressButton('Right to left');
  result.direction = await run("return [$('notes-editor').dir, activeNotesPage().direction];");
  const names = "[...document.querySelectorAll('#notes-page-list .notes-nav-item')].map(item => item.textContent + '|' + item.style.paddingLeft)";
  await run("$('notes-page-title').value = 'Original'; $('notes-page-title').dispatchEvent(new Event('change'));");
  const count = await run(`return ${names}.length;`);
  await run("await window.BrightdeskNotesPage.duplicate('page');");
  result.duplicated = {
    more: (await run(`return ${names}.length;`)) - count,
    ...(await saved())
  };
  await run('window.BrightdeskNotesPage.changeLevel(true);');
  result.level = await run('return Boolean(activeNotesPage().parentPageId);');
  const here = await run('return activeNotesPage().id;');
  await pressButton('Back');
  result.back = (await run('return activeNotesPage().id;')) !== here;
  await pressButton('Forward');
  result.forward = (await run('return activeNotesPage().id;')) === here;
  await run('window.BrightdeskNotesPage.copyLink();');
  await wait(200);
  result.linkStatus = await run("return $('save-status').textContent;");
  await newPage();
  await run("await window.brightdesk.useClipboard('paste');");
  await wait(500);
  result.pastedLink = (await saved()).content.includes(`href="brightdesk-notes:${here}"`);
  await run('window.BrightdeskNotesPage.showRecent();');
  await picture('recent');
  result.recent = await run("return $('notes-recent-list').querySelectorAll('button').length;");

  // The accessibility check
  await newPage();
  await run(
    "document.execCommand('insertHTML', false, '<h1>A</h1><h3>B</h3><table><tbody><tr><td>1</td></tr><tr><td>2</td></tr></tbody></table><p><a href=\"https://example.com/\">https://example.com/</a></p>'); saveActiveNotesPage(); window.BrightdeskNotesPage.checkAccessibility();"
  );
  result.problems = await run("return [...$('notes-check-list').querySelectorAll('button > span')].map(item => item.textContent);");

  // Drawing replay leaves the drawing as it was
  await run(
    "window.BrightdeskNotesService.addInkStroke(activeNotesNotebook(), activeNotesPage().id, { color: '#112233', width: 3, points: [[0.1,0.1],[0.5,0.5],[0.9,0.2]] }, 'local-owner'); persist();"
  );
  await tab('draw');
  await wait(300);
  const ink = await run('return JSON.stringify(activeNotesPage().inkStrokes);');
  await run("state.notesInkColor = '#b3261e'; state.notesInkWidth = 6; selectNotesInkTool('pen');");
  await wait(200);
  await pressButton('Keep this pen');
  await run("state.notesInkColor = '#287fa5'; state.notesInkWidth = 2; selectNotesInkTool('pen');");
  await wait(200);
  await picture('pens');
  await run("document.querySelector('.notes-pen-line').closest('button').click();");
  result.pen = await run(
    "return [state.notesInkColor, state.notesInkWidth, state.notesInkTool, JSON.parse(localStorage.getItem('brightdesk-notes-pens')).length];"
  );
  // The ruler lies in the middle. A shaky line along its upper edge comes out straight.
  await pressButton('Ruler');
  await wait(200);
  const bar = await run(
    "const box = document.querySelector('.notes-ruler').getBoundingClientRect(); return { x: box.x, y: box.y, width: box.width, height: box.height };"
  );
  const penAt = (type, across, down) =>
    send('Input.dispatchMouseEvent', { type, x: bar.x + bar.width * across, y: bar.y + down, button: 'left', buttons: 1, clickCount: 1 });
  const strokesBefore = await run('return activeNotesPage().inkStrokes.length;');
  await penAt('mousePressed', 0.2, -8);
  for (const [across, down] of [
    [0.3, -14],
    [0.45, -3],
    [0.6, -12],
    [0.8, -5]
  ])
    await penAt('mouseMoved', across, down);
  await penAt('mouseReleased', 0.8, -5);
  await wait(200);
  await picture('ruler');
  result.ruler = await run(`const strokes = activeNotesPage().inkStrokes; const points = strokes.at(-1).points;
    const heights = points.map(point => point[1]);
    return { added: strokes.length - ${strokesBefore}, points: points.length, bend: Math.max(...heights) - Math.min(...heights), long: points.at(-1)[0] - points[0][0] > 0.2 };`);
  await run("document.querySelector('.notes-ruler button').click(); document.querySelector('.notes-ruler button').click();");
  await picture('ruler-turned');
  result.rulerAngle = await run("return document.querySelector('.notes-ruler output').textContent;");
  await pressButton('Ruler');
  result.rulerGone = await run("return !document.querySelector('.notes-ruler');");
  // The kept drawing is put back, so that replay is still compared with it.
  await run(`activeNotesPage().inkStrokes = ${ink}; renderNotesInk();`);
  await pressButton('Replay');
  await wait(1600);
  result.replay = (await run('return JSON.stringify(activeNotesPage().inkStrokes);')) === ink;
  await run("state.notesInkOpen = false; state.ribbonTab = 'home'; renderNotesWorkspace(); renderToolbar();");

  // A folder of Markdown notes
  await run('await window.BrightdeskNotesPage.importFolder();');
  await wait(800);
  result.folder =
    await run(`const book = activeNotesNotebook(); return { title: book.title, sections: book.sections.map(section => [section.title, section.pages.map(page => page.title)]),
    home: book.sections[0].pages[0].content, rome: book.sections[1].pages[0], ids: Object.fromEntries(book.sections.flatMap(section => section.pages.map(page => [page.title, page.id]))) };`);
  await run('openNotesInternalPage(activeNotesNotebook().sections[1].pages[0].id);');
  await wait(800);
  result.pictureShown = await run(
    "const item = $('notes-editor').querySelector('.notes-part-view img'); return item && { alt: item.alt, wide: item.naturalWidth > item.naturalHeight };"
  );
  await run(
    "$('notes-editor').querySelector('.notes-part-view').scrollIntoView(); [...document.querySelectorAll('.notes-part-tools button')].find(item => item.textContent === 'Rotate').click();"
  );
  await wait(800);
  result.pictureTurned = await run(
    "const item = $('notes-editor').querySelector('.notes-part-view img'); return { wide: item.naturalWidth > item.naturalHeight, kept: activeNotesPage().content.includes('\\n90\\n') };"
  );
  // The picture now stands upright, 20 by 40. A frame over its upper half leaves 20 by 20.
  await pressButton('Crop');
  const stage = await run(
    "const box = document.querySelector('.notes-crop-stage').getBoundingClientRect(); return { x: box.x, y: box.y, width: box.width, height: box.height };"
  );
  const drag = (type, across, down) =>
    send('Input.dispatchMouseEvent', { type, x: stage.x + stage.width * across, y: stage.y + stage.height * down, button: 'left', buttons: 1, clickCount: 1 });
  await drag('mousePressed', 0.001, 0.001);
  await drag('mouseMoved', 0.6, 0.3);
  await drag('mouseMoved', 0.999, 0.5);
  await drag('mouseReleased', 0.999, 0.5);
  await picture('crop');
  await run("document.querySelector('dialog[open] .is-main').click();");
  await wait(600);
  result.pictureCropped = await run(
    "const item = $('notes-editor').querySelector('.notes-part-view img'); return { size: [item.naturalWidth, item.naturalHeight], crop: window.BrightdeskNotesParts.readFile($('notes-editor').querySelector('pre.notes-part').textContent).crop };"
  );
  await run("await window.BrightdeskNotesPage.duplicate('page');");
  await wait(600);
  result.copiedPicture = await run(
    "const page = activeNotesPage(); return { files: page.attachments.length, shown: Boolean($('notes-editor').querySelector('.notes-part-view img')), own: page.attachments[0].id !== activeNotesNotebook().sections[1].pages[0].attachments[0].id };"
  );

  // Several pages at once: Ctrl picks one more, Shift picks everything between
  await run(`const service = window.BrightdeskNotesService; const book = activeNotesNotebook(); const section = activeNotesSection();
    for (const title of ['Pick A', 'Pick B', 'Pick C', 'Pick D', 'Pick E']) service.createPage(book, section.id, { title });
    getNotesWorkspace().activePageId = section.pages.find(page => page.title === 'Pick A').id; persist(); renderNotesWorkspace();`);
  const pageButton = name =>
    run(`const button = [...document.querySelectorAll('#notes-page-list button')].find(item => item.textContent === ${JSON.stringify(name)});
    button.scrollIntoView({ block: 'nearest' }); const box = button.getBoundingClientRect(); return { x: box.x + 40, y: box.y + box.height / 2 };`);
  const clickPage = async (name, modifiers = 0, button = 'left') => {
    const spot = await pageButton(name);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...spot, button, clickCount: 1, modifiers });
    await wait(150);
  };
  const pickedNow = () => run("return [...document.querySelectorAll('#notes-page-list [aria-pressed=true]')].map(item => item.textContent);");
  const titles = () => run("return activeNotesSection().pages.map(page => page.title).filter(title => title.startsWith('Pick'));");
  await clickPage('Pick C', CTRL);
  result.pick = { withControl: await pickedNow() };
  await clickPage('Pick C', 0, 'right');
  await picture('pick');
  await pressButton('Move page');
  await wait(200);
  await picture('pick-move');
  result.pick.goesTo = await run("return document.querySelector('dialog[open] select').selectedOptions[0].text;");
  await run("document.querySelector('dialog[open] .is-main').click();");
  await wait(400);
  result.pick.afterMove = await titles();
  result.pick.arrived = await run(
    `return activeNotesNotebook().sections.find(section => section.title === ${JSON.stringify(result.pick.goesTo)}).pages.map(page => page.title).filter(title => title.startsWith('Pick'));`
  );
  await clickPage('Pick B');
  result.pick.afterClick = await pickedNow();
  await clickPage('Pick E', 8);
  result.pick.withShift = await pickedNow();
  await clickPage('Pick D', CTRL);
  await run("document.querySelector('#notes-page-list [aria-pressed=true]').focus();");
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 });
  await wait(200);
  await run("document.querySelector('dialog[open] .is-main').click();");
  await wait(400);
  result.pick.afterDelete = await titles();
  result.pick.inBin = await run('return activeNotesNotebook().recycleBin.map(entry => entry.title).sort();');

  // Copies of picked pages have files of their own
  await clickPage('Pick D');
  await clickPage('Rome', CTRL);
  const pagesBefore = await run('return activeNotesSection().pages.length;');
  await clickPage('Rome', 0, 'right');
  await pressButton('Duplicate');
  await wait(1000);
  result.pick.copies = await run(`const pages = activeNotesSection().pages; const files = pages.flatMap(page => page.attachments || []).map(file => file.id);
    return { added: pages.length - ${pagesBefore}, files: files.length, own: new Set(files).size === files.length, picked: document.querySelectorAll('#notes-page-list [aria-pressed]').length };`);

  // Linked notes: what is written while a source is named gets a link to it, and what was there does not
  await run(`const service = window.BrightdeskNotesService; const section = activeNotesSection();
    getNotesWorkspace().activePageId = service.createPage(activeNotesNotebook(), section.id, { title: 'Reading', content: '<p>Old words</p>', format: 'html' }).id; persist(); renderNotesWorkspace();`);
  await tab('review');
  await pressButton('Linked notes');
  const nameSource = async words => {
    await run(`const box = $('notes-linked-source'); box.value = ${JSON.stringify(words)}; box.focus();`);
    await press('Enter');
    await wait(150);
  };
  await nameSource('not a source');
  result.linked = { refused: await run("return [$('notes-linked-problem').textContent !== '', window.BrightdeskNotesLinked.isOn()];") };
  await nameSource('example.com/article');
  await run("getSelection().selectAllChildren($('notes-editor')); getSelection().collapseToEnd();");
  await typeKeys('\nFirst new\nSecond new');
  await wait(300);
  result.linked.whileWriting = await run("return [...$('notes-editor').querySelectorAll('a')].map(link => link.parentElement.textContent);");
  await picture('linked');
  await pressButton('Stop');
  await run("getSelection().selectAllChildren($('notes-editor')); getSelection().collapseToEnd();");
  await wait(300);
  await run('renderNotesWorkspace();');
  result.linked.kept = await run(
    "return [...$('notes-editor').children].map(block => [block.textContent.replace(/\\s+/g, ' ').trim(), block.querySelector('a')?.getAttribute('href') || '']);"
  );
  result.linked.saved = await run('return (activeNotesPage().content.match(/https:\\/\\/example\\.com\\/article/g) || []).length;');
  result.linked.listed = await run("return $('notes-linked-list').children.length;");

  // Thesaurus: the word at the cursor is looked up, and a chosen word takes its place
  await run(`const service = window.BrightdeskNotesService; const section = activeNotesSection();
    getNotesWorkspace().activePageId = service.createPage(activeNotesNotebook(), section.id, { title: 'Letter', content: '<p>A <b>Happy</b> day</p>', format: 'html' }).id; persist(); renderNotesWorkspace();`);
  await tab('review');
  await run("$('notes-editor').focus(); getSelection().collapse($('notes-editor').querySelector('b').firstChild, 2);");
  await pressButton('Thesaurus');
  await wait(900);
  const choose = word => run(`[...document.querySelectorAll('.notes-thesaurus-word')].find(button => button.textContent === ${JSON.stringify(word)}).click();`);
  result.thesaurus = { asked: await run("return [$('notes-thesaurus-box').value, document.querySelector('.notes-thesaurus-part h4')?.textContent];") };
  await picture('thesaurus');
  await choose('blissful');
  await choose('golden');
  result.thesaurus.chosen = await run(
    "return [$('notes-editor').textContent, $('notes-editor').querySelector('b')?.textContent, activeNotesPage().content.includes('Golden')];"
  );
  await run("document.execCommand('undo'); document.execCommand('undo');");
  result.thesaurus.undone = await run("return $('notes-editor').textContent;");
  await run("$('notes-thesaurus-box').value = 'qzxv'; $('notes-thesaurus-box').focus();");
  await press('Enter');
  await wait(200);
  result.thesaurus.unknown = await run(
    "return [$('notes-thesaurus-state').textContent, document.querySelectorAll('.notes-thesaurus-part').length, $('notes-editor').textContent];"
  );
  await run("$('notes-thesaurus-box').value = 'quickly'; $('notes-thesaurus-find').click();");
  await wait(200);
  await run('window.BrightdeskNotesPage.toggleLock();');
  await run("document.querySelector('.notes-thesaurus-word').click();");
  await wait(200);
  result.thesaurus.locked = await run("return $('notes-editor').textContent;");
  await run('window.BrightdeskNotesPage.toggleLock();');

  // A page in its own window: what is typed in either window reaches the other, and only the main window saves
  await run(`const service = window.BrightdeskNotesService; const section = activeNotesSection();
    getNotesWorkspace().activePageId = service.createPage(activeNotesNotebook(), section.id, { title: 'Plan', content: '<p>First</p>', format: 'html' }).id; persist(); renderNotesWorkspace();`);
  await tab('view');
  await pressButton('Page in new window');
  await wait(1800);
  const second = BrowserWindow.getAllWindows().find(item => item !== window && /note-page\.html/.test(item.webContents.getURL()));
  const there = code => second.webContents.executeJavaScript(`(async () => { ${code} })()`, true);
  result.pageWindow = {
    opened: await there(
      "return [document.getElementById('note-page-editor').textContent, document.getElementById('note-page-title').value, typeof window.brightdesk];"
    )
  };
  await there(
    "const page = document.getElementById('note-page-editor'); page.focus(); getSelection().selectAllChildren(page); getSelection().collapseToEnd(); document.execCommand('insertText', false, ' and second');"
  );
  await wait(700);
  result.pageWindow.toMain = await run(
    "return [$('notes-editor').textContent, /First and second/.test(activeNotesPage().content), JSON.parse(localStorage.getItem('brightdesk-docs-v3')) !== null];"
  );
  result.pageWindow.cursorStays = await there(
    "return getSelection().anchorOffset > 0 && document.getElementById('note-page-editor').textContent === 'First and second';"
  );
  await run(
    "$('notes-editor').focus(); getSelection().selectAllChildren($('notes-editor')); getSelection().collapseToEnd(); document.execCommand('insertText', false, ' and third');"
  );
  await wait(900);
  result.pageWindow.fromMain = await there("return document.getElementById('note-page-editor').textContent;");
  await there("window.brightdeskNotePage.change({ edition: 1, title: 'Old', html: '<p>Old words</p>' });");
  await wait(600);
  result.pageWindow.oldIsRefused = await run("return [activeNotesPage().title, $('notes-editor').textContent];");
  await there(
    "const page = document.getElementById('note-page-editor'); page.insertAdjacentHTML('beforeend', '<p>Safe<video></video><img src=\"https://example.com/a.png\"></p>'); page.dispatchEvent(new Event('input', { bubbles: true }));"
  );
  await wait(600);
  result.pageWindow.cleaned = await run('return [/Safe/.test(activeNotesPage().content), /<video|<img|example\\.com/.test(activeNotesPage().content)];');
  // The words can be read in light and in dark, and the tools are one row above the page.
  const looks = () =>
    there(`const shown = selector => getComputedStyle(document.querySelector(selector));
      const light = colour => { const [r, g, b] = colour.match(/[\\d.]+/g).map(Number); return (r * 299 + g * 587 + b * 114) / 1000; };
      const tools = document.querySelector('.note-page-tools').getBoundingClientRect();
      return [Math.abs(light(shown('#note-page-editor').color) - light(shown('.note-page main').backgroundColor)) > 110, tools.height < 60 && tools.width >= innerWidth - 1];`);
  result.pageWindow.light = await looks();
  if (pictures) fs.writeFileSync(path.join(pictures, 'page-window.png'), (await second.webContents.capturePage()).toPNG());
  await run("document.documentElement.classList.add('bd-dark');");
  await wait(1100);
  result.pageWindow.dark = await looks();
  if (pictures) fs.writeFileSync(path.join(pictures, 'page-window-dark.png'), (await second.webContents.capturePage()).toPNG());
  await run("document.documentElement.classList.remove('bd-dark');");
  await wait(600);
  // One button for light and dark, and the page window follows
  const isDark = "return document.documentElement.classList.contains('bd-dark');";
  result.look = {
    buttons: await run(
      "return [...document.querySelectorAll('#toolbar button')].map(button => window.BrightdeskWindowWords.nameOf(button)).filter(name => ['Light', 'Dark', 'Light or dark', 'Match my computer'].includes(name));"
    )
  };
  // A computer can ask for less motion, as some test machines do. Then the look changes at once.
  const motion = value => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const sweeps = "document.getAnimations().filter(item => /view-transition/.test(item.effect?.pseudoElement || '')).length";
  await motion('reduce');
  const still = [];
  for (let turn = 0; turn < 2; turn++) {
    await pressButton('Light or dark');
    await wait(150);
    still.push(await run(`return [document.documentElement.classList.contains('bd-dark'), ${sweeps}];`));
  }
  result.look.still = still;
  await motion('no-preference');
  window.moveTop();
  for (const name of ['dark', 'light']) {
    await pressButton('Light or dark');
    if (name === 'dark') {
      // Stop the sweep in the middle: the left half is dark and the right half is still light.
      result.look.half = await run(`return new Promise(done => {
        const end = Date.now() + 5000;
        const look = () => {
          const moving = document.getAnimations().filter(item => /view-transition-(old|new)/.test(item.effect?.pseudoElement || '') && item.effect.getTiming().duration === 520);
          if (moving.length < 2) return Date.now() > end ? done('no sweep: ' + document.visibilityState + ', less motion: ' + matchMedia('(prefers-reduced-motion: reduce)').matches) : setTimeout(look, 5);
          document.getAnimations().forEach(item => { item.pause(); item.currentTime = 260; });
          const turn = new DOMMatrix(getComputedStyle(document.querySelector('.bd-theme-half svg')).transform);
          done(Math.round(Math.abs(Math.atan2(turn.b, turn.a)) * 180 / Math.PI));
        };
        look();
      });`);
      await wait(300);
      const middle = await window.capturePage();
      if (pictures) fs.writeFileSync(path.join(pictures, 'half-and-half.png'), middle.toPNG());
      const { width, height } = middle.getSize();
      const pixels = middle.toBitmap();
      const shade = across => {
        const at = (Math.round(height * 0.75) * width + Math.round(width * across)) * 4;
        return (pixels[at] + pixels[at + 1] + pixels[at + 2]) / 3;
      };
      result.look.halfShades = [shade(0.4) < 90, shade(0.7) > 200];
      await run('document.getAnimations().forEach(item => item.play());');
    }
    await wait(1100);
    result.look.left = await run("return document.getAnimations().filter(item => /view-transition/.test(item.effect?.pseudoElement || '')).length;");
    result.look[name] = [await run(isDark), await there(isDark)];
    result.look[`${name}Words`] =
      await run(`const light = colour => { const [r, g, b] = colour.match(/[\\d.]+/g).map(Number); return (r * 299 + g * 587 + b * 114) / 1000; };
      const behind = light(getComputedStyle(document.querySelector('.bd-pane:not([hidden])')).backgroundColor);
      const words = [...document.querySelectorAll('.notes-thesaurus-word, #notes-thesaurus-box')];
      return words.length > 1 && words.every(word => Math.abs(light(getComputedStyle(word).color) - behind) > 110);`);
    await picture(`view-${name}`);
  }
  await send('Emulation.setEmulatedMedia', { features: [] });
  result.pageWindow.buttons = await there(
    "return [...document.querySelectorAll('.note-page-tools button')].map(button => Boolean(button.title && (button.textContent || button.querySelector('path, circle, rect, line')?.getAttribute('d') !== 'undefined')));"
  );
  await run('window.BrightdeskNotesPage.toggleLock();');
  await wait(900);
  result.pageWindow.locked = await there(
    "return [document.getElementById('note-page-editor').isContentEditable, document.getElementById('note-page-title').readOnly];"
  );
  await run('window.BrightdeskNotesPage.toggleLock();');
  await wait(600);
  await run(
    "const section = activeNotesSection(); section.pages = section.pages.filter(item => item.title !== 'Plan'); getNotesWorkspace().activePageId = section.pages[0].id; persist(); renderNotesWorkspace();"
  );
  await wait(1200);
  result.pageWindow.closesWithPage = second.isDestroyed();

  // Live captions: the pretend microphone beeps, and a stand-in for the speech files answers each sound
  await run(`const service = window.BrightdeskNotesService; const section = activeNotesSection();
    getNotesWorkspace().activePageId = service.createPage(activeNotesNotebook(), section.id, { title: 'Talk', content: '<p>Start</p>', format: 'html' }).id; persist(); renderNotesWorkspace();`);
  const speech = { started: [], stopped: 0, heard: 0 };
  for (const name of ['start', 'recognise', 'stop']) ipcMain.removeHandler(`speech:${name}`);
  let speechFails = false;
  ipcMain.handle('speech:start', (_event, language) => {
    if (speechFails) throw new Error('The speech files are missing from this copy.');
    speech.started.push(language);
  });
  ipcMain.handle('speech:recognise', () => `Sentence ${(speech.heard += 1)}.`);
  ipcMain.handle('speech:stop', () => {
    speech.stopped += 1;
  });
  const captionBar = "document.querySelector('#notes-captions')";
  const waitFor = async (code, longest = 30000) => {
    for (let waited = 0; waited < longest; waited += 250) {
      if (await run(`return Boolean(${code});`)) return true;
      await wait(250);
    }
    return false;
  };
  await tab('review');
  await pressButton('Live captions');
  result.captions = { shown: await waitFor(`${captionBar}?.querySelectorAll('.notes-captions-lines p').length >= 2`) };
  await picture('captions');
  result.captions.order = await run(`return [...${captionBar}.querySelectorAll('.notes-captions-lines p')].slice(0, 2).map(line => line.textContent);`);
  // While the microphone listens, the bar can be seen on the File page too.
  await run("document.querySelector('.bd-file').click();");
  await wait(400);
  result.captions.seen = await run(
    `const place = ${captionBar}.getBoundingClientRect(); return ${captionBar}.contains(document.elementFromPoint(place.left + place.width / 2, place.top + 20));`
  );
  await picture('captions-file');
  await press('Escape');
  await wait(400);
  result.captions.untouched = await run("return $('notes-editor').textContent;");
  await run(`const list = ${captionBar}.querySelector('select'); list.value = 'de'; list.dispatchEvent(new Event('change'));`);
  await wait(600);
  await run(`[...${captionBar}.querySelectorAll('button')].find(button => button.title === 'Put on page').click();`);
  result.captions.page = await run(
    "return [/^StartSentence 1\\. Sentence 2\\./.test($('notes-editor').textContent), activeNotesPage().content.includes('Sentence 1. Sentence 2.')];"
  );
  await run(`[...${captionBar}.querySelectorAll('button')].find(button => button.title === 'Close').click();`);
  await wait(300);
  result.captions.closed = [
    await run(`return ${captionBar} === null;`),
    speech.started.join(),
    speech.stopped > 0,
    await run("return document.querySelector('[data-notes-captions]').getAttribute('aria-pressed');")
  ];
  speechFails = true;
  await pressButton('Live captions');
  result.captions.missing =
    (await waitFor(`${captionBar} === null`)) && (await run("return document.body.textContent.includes('The speech files are missing from this copy.');"));
  speechFails = false;

  // Notes linked to a moment in a recording: written while recording, and clicked afterwards
  await run(`const service = window.BrightdeskNotesService; const section = activeNotesSection();
    getNotesWorkspace().activePageId = service.createPage(activeNotesNotebook(), section.id, { title: 'Lecture', content: '<p>Before</p>', format: 'html' }).id; persist(); renderNotesWorkspace();`);
  await run('await window.BrightdeskNotesRecorder.start();');
  result.moments = { recording: await run('return window.BrightdeskNotesRecorder.isOn();') };
  await run("$('notes-editor').focus(); getSelection().selectAllChildren($('notes-editor')); getSelection().collapseToEnd();");
  await wait(4500);
  await typeKeys('\nEarly words');
  await wait(2000);
  await typeKeys('\nLater words');
  await picture('recording');
  result.moments.offered = await run("return document.querySelector('.notes-recorder-choice input').checked;");
  await run('await window.BrightdeskNotesRecorder.stop();');
  await wait(500);
  const moments = () =>
    run(
      "return [...$('notes-editor').querySelectorAll('a')].map(link => [link.parentElement.textContent.split('▶')[0].trim(), link.textContent, link.getAttribute('href')]);"
    );
  const found = await moments();
  const [sound] = await run('return activeNotesPage().attachments;');
  const secondsOf = link => Number(link[2].split('#')[1]);
  result.moments.words = found.map(link => link[0]);
  result.moments.right =
    found.length === 2 &&
    found.every(link => link[2].startsWith(`brightdesk-notes:${sound.id}#`)) &&
    secondsOf(found[0]) >= 1 &&
    secondsOf(found[1]) > secondsOf(found[0]);
  await run('renderNotesWorkspace();');
  result.moments.kept = (await moments()).length;
  await run("$('notes-editor').querySelectorAll('a')[1].click();");
  await wait(2500);
  result.moments.played =
    found.length === 2 &&
    (await run(
      `const player = document.querySelector('.notes-moment-bar audio'); return Boolean(player) && player.currentTime >= ${secondsOf(found[1] || ['', '', '#0'])};`
    ));
  await tab('insert');
  await picture('moments');
  await run("document.querySelector('.notes-moment-bar button')?.click();");
  // A copy of the page plays its own copy of the recording.
  await run("await window.BrightdeskNotesPage.duplicate('page');");
  await wait(600);
  result.moments.copied = await run(
    "const page = activeNotesPage(); return page.title.startsWith('Lecture') && page.attachments.length === 1 && page.content.split(page.attachments[0].id + '#').length === 3;"
  );

  // Key tips: Alt alone shows the letters, and they press the tabs, the commands and the lines of a menu
  const alt = async () => {
    for (const type of ['rawKeyDown', 'keyUp'])
      await send('Input.dispatchKeyEvent', { type, key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: type === 'keyUp' ? 0 : 1 });
    await wait(150);
  };
  const tips = () => run("return [...document.querySelectorAll('.bd-key-tips span')].map(tip => tip.textContent);");
  const tipOf = words =>
    run(
      `return [...document.querySelectorAll('#toolbar button, .bd-menu button')].find(item => item.getClientRects().length && (item.getAttribute('aria-label') || item.textContent).trim() === ${JSON.stringify(words)})?.dataset.keyTip;`
    );
  // How many tips stand on the words of a command.
  const tipsOnWords = () =>
    run(`const tips = [...document.querySelectorAll('.bd-key-tips span')].map(tip => tip.getBoundingClientRect());
      const words = [...document.querySelectorAll('#toolbar .bd-caption')].filter(item => item.getClientRects().length).map(item => item.getBoundingClientRect());
      return words.filter(one => tips.some(tip => Math.min(one.right, tip.right) - Math.max(one.left, tip.left) > 4 && Math.min(one.bottom, tip.bottom) - Math.max(one.top, tip.top) > 5)).length;`);
  const tipsTouching = () =>
    run(`const tips = [...document.querySelectorAll('.bd-key-tips span')].map(tip => tip.getBoundingClientRect());
      return tips.filter((one, index) => tips.some((tip, other) => other > index && Math.min(one.right, tip.right) - Math.max(one.left, tip.left) > 2 && Math.min(one.bottom, tip.bottom) - Math.max(one.top, tip.top) > 2)).length;`);
  const pressTip = async tip => {
    for (const letter of tip || '') await press(letter.toLowerCase());
    await wait(250);
  };
  await run(`const service = window.BrightdeskNotesService; const section = activeNotesSection();
    getNotesWorkspace().activePageId = service.createPage(activeNotesNotebook(), section.id, { title: 'Keys', content: '<p>Some words</p>', format: 'html' }).id; persist(); renderNotesWorkspace();`);
  await tab('view');
  await run("$('notes-editor').focus(); getSelection().selectAllChildren($('notes-editor').querySelector('p'));");
  await alt();
  const onTabs = await tips();
  await picture('tips-tabs');
  await pressTip('H');
  const onTools = await tips();
  await picture('tips-tools');
  result.tips = {
    tabs: onTabs.length >= 8 && onTabs.includes('H'),
    tab: await run('return state.ribbonTab;'),
    tools: onTools.length > 25 && new Set(onTools).size === onTools.length
  };
  result.tips.letter = await tipOf('Bold');
  result.tips.onWords = await tipsOnWords();
  result.tips.touching = await tipsTouching();
  await pressTip(await tipOf('Bold'));
  result.tips.bold = await run("return /<(b|strong)>|font-weight/.test($('notes-editor').innerHTML) && $('notes-editor').textContent.trim() === 'Some words';");
  result.tips.closed = (await tips()).length === 0;
  await alt();
  await pressTip('H');
  await pressTip(await tipOf('More styles'));
  result.tips.menu = await run(
    "return document.querySelectorAll('.bd-menu button').length > 0 && document.querySelectorAll('.bd-key-tips span').length === document.querySelectorAll('.bd-menu button').length;"
  );
  await picture('tips-menu');
  await press('Escape');
  result.tips.escaped = (await tips()).length === 0 && (await run("return !document.querySelector('.bd-menu');"));
  // Alt together with a letter is still the shortcut it was, and shows no tips.
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 1 });
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'x', code: 'KeyX', windowsVirtualKeyCode: 88, modifiers: 1 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'x', code: 'KeyX', windowsVirtualKeyCode: 88, modifiers: 1 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18 });
  await wait(150);
  result.tips.withLetter = (await tips()).length;

  // Ribbon commands: a command that is left out goes from the ribbon at once, and its shortcut still works
  await tab('view');
  await pressButton('Ribbon commands');
  await wait(200);
  const setCommand = async (key, on) => {
    await run(`const box = document.querySelector('[data-command="${key}"]'); if (box.checked !== ${on}) box.click();`);
    await wait(200);
  };
  const openTab = async name => {
    await run(
      `const list = document.querySelector('.notes-ribbon-dialog select'); list.value = ${JSON.stringify(name)}; list.dispatchEvent(new Event('change'));`
    );
    await wait(250);
  };
  const shownTools = () =>
    run(
      "return [...document.querySelectorAll('#toolbar button')].filter(item => item.getClientRects().length).map(item => (item.getAttribute('aria-label') || item.textContent).trim());"
    );
  const closeDialog = async () => {
    await run("document.querySelector('dialog[open]').close();");
    await wait(250);
  };
  await openTab('home');
  await setCommand('home/Basic text/Bold', false);
  await setCommand('home/Voice/Dictate', false);
  await picture('ribbon');
  const without = await shownTools();
  await openTab('draw');
  await setCommand('draw/Draw/Replay', false);
  const drawWithout = await shownTools();
  await closeDialog();
  result.ribbon = {
    back: await run('return state.ribbonTab;'),
    gone: !without.includes('Bold') && !without.includes('Dictate') && without.includes('Italic'),
    draw: !drawWithout.includes('Replay') && drawWithout.includes('Ruler')
  };
  await tab('home');
  result.ribbon.group = await run(
    "return [...document.querySelectorAll('#toolbar .bd-group')].filter(box => box.getClientRects().length).every(box => box.getAttribute('aria-label') !== 'Voice');"
  );
  const boldByKeys = async title => {
    await run(`const service = window.BrightdeskNotesService; const section = activeNotesSection();
      getNotesWorkspace().activePageId = service.createPage(activeNotesNotebook(), section.id, { title: ${JSON.stringify(title)}, content: '<p>Plain</p>', format: 'html' }).id; persist(); renderNotesWorkspace();
      $('notes-editor').focus(); getSelection().selectAllChildren($('notes-editor').querySelector('p'));`);
    await press('Shift');
    await press('b', CTRL);
    await wait(150);
    return run("return /<(b|strong)>|font-weight/.test($('notes-editor').innerHTML);");
  };
  result.ribbon.shortcut = await boldByKeys('Bold hidden');
  await tab('view');
  await pressButton('Ribbon commands');
  await pressButton('Show all commands');
  await closeDialog();
  await tab('home');
  const withAll = await shownTools();
  result.ribbon.all = withAll.includes('Bold') && withAll.includes('Dictate');
  result.ribbon.shortcutShown = await boldByKeys('Bold shown');

  // Columns: the words stand beside each other, on the page, after it is drawn again, and in print
  await run(`const service = window.BrightdeskNotesService; const section = activeNotesSection();
    const words = '<h2>Morning</h2>' + Array.from({ length: 14 }, (_, index) => '<p>Line ' + (index + 1) + ' of the day, with a few more words behind it.</p>').join('');
    getNotesWorkspace().activePageId = service.createPage(activeNotesNotebook(), section.id, { title: 'Columns', content: words, format: 'html' }).id; persist(); renderNotesWorkspace();`);
  // How many different left edges the lines have.
  const edges = () => run("return new Set([...$('notes-editor').querySelectorAll('p')].map(line => Math.round(line.getBoundingClientRect().left))).size;");
  result.columns = { before: await edges() };
  for (const [caption, name] of [
    ['Three columns', 'three'],
    ['Two columns', 'two']
  ]) {
    await tab('view');
    await pressButton('Columns');
    await pressButton(caption);
    await wait(300);
    result.columns[name] = await edges();
  }
  await picture('columns');
  await run('renderNotesWorkspace();');
  result.columns.kept = [await edges(), await run('return activeNotesPage().columns;')];
  // The paper is a copy of the page that is only there while it is drawn, so it is looked at when it appears.
  await run(`window.paperColumns = []; window.paperWatch = new MutationObserver(changes => {
    for (const part of changes.flatMap(change => [...change.addedNodes])) {
      if (!(part instanceof Element)) continue;
      for (const copy of [part, ...part.querySelectorAll('.notes-rich-editor')])
        if (copy.matches('.notes-rich-editor') && copy.id !== 'notes-editor') window.paperColumns.push([copy.querySelectorAll('p').length, getComputedStyle(copy).columnCount]);
    }
  }); window.paperWatch.observe(document.body, { childList: true, subtree: true });`);
  await run("document.querySelector('.bd-file').click();");
  await wait(300);
  await run("document.querySelector('.bd-file-area button[data-page=print]').click();");
  await wait(2500);
  await picture('columns-print');
  result.columns.printed = await run('window.paperWatch.disconnect(); return window.paperColumns.at(-1);');
  await press('Escape');
  await wait(400);
  await run("if (document.querySelector('.bd-file-area')?.getClientRects().length) document.querySelector('.bd-file-area button').click();");
  await wait(300);
  result.columns.clean = await run("saveActiveNotesPage(); return !/column/.test(activeNotesPage().content.replace(/Columns/g, ''));");
  await run(
    "getNotesWorkspace().activePageId = activeNotesSection().pages.find(page => page.title === 'Ribbon' || page.title === 'Bold shown').id; renderNotesWorkspace();"
  );
  result.columns.otherPage = await run("return $('notes-editor').style.columns;");

  // The colour of the window, in light and in dark
  await tab('view');
  const bannerColour = () => run("return getComputedStyle(document.querySelector('.bd-topbar')).backgroundColor;");
  const usual = await bannerColour();
  await pressButton('Green');
  await wait(300);
  result.colour = { usual, green: await bannerColour(), kept: await run("return localStorage.getItem('brightdesk-notes-colour');") };
  await picture('colour');
  await pressButton('Light or dark');
  await wait(500);
  await picture('colour-dark');
  // A click while the new look still sweeps across the window is not lost
  await pressButton('Light or dark');
  await wait(150);
  await pressButton('Teal');
  await wait(300);
  result.colour.back = (await bannerColour()) === usual;

  // A handwritten equation opens in the equation editor, and takes the place of the drawing
  await tab('draw');
  const { formulas } = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/notes-reading/equations.json'), 'utf8'));
  const written = formulas.find(item => item.answer.startsWith('\\frac{3}'));
  await run(`const page = activeNotesPage(); state.notesInkOpen = true; renderNotesInk(); const paper = $('notes-ink-canvas').getBoundingClientRect();
    page.inkStrokes = ${JSON.stringify(written.lines)}.map((line, at) => ({ id: 'ink-' + at, tool: 'pen', color: '#1f2937', width: 2, points: line.map(([x, y]) => [x / paper.width, y / paper.height]) }));
    state.notesInkSelectedStrokeIndices = []; persist(); renderNotesInk();`);
  await wait(600);
  await pressButton('Ink to equation');
  for (let turn = 0; turn < 60 && !(await run("return $('notes-equation-dialog').open;")); turn++) await wait(250);
  await picture('ink-to-equation');
  result.inkEquation = { read: await run("return $('notes-equation-source').value;"), before: await run('return activeNotesPage().inkStrokes.length;') };
  // The preview shows a fraction as the page does: one number above the other
  result.inkEquation.preview = await run(
    "const [over, under] = ['numerator', 'denominator'].map(part => document.querySelector(`#notes-equation-preview .notes-equation-${part}`).getBoundingClientRect()); return under.top >= over.bottom - 2;"
  );
  await pressButton('Insert equation');
  await wait(600);
  const equationOnPage = () => run('return [/notes-equation-fraction/.test(activeNotesPage().content), activeNotesPage().inkStrokes.length];');
  result.inkEquation.after = await equationOnPage();
  await run('document.activeElement?.blur(); document.querySelector(\'.bd-quick [aria-label="Undo"]\').click();');
  await wait(600);
  result.inkEquation.undone = await equationOnPage();
  await run('state.notesInkOpen = false; renderNotesInk(); renderToolbar();');

  // Everything is on the disk, and opens again
  await run('storeDocuments();');
  await run("window.BrightdeskNotesService.validateNotesDocument(JSON.parse(localStorage.getItem('brightdesk-docs-v3')).notes);");
  result.requests = requests;
  result.problemsInConsole = problems;
  contents.debugger.detach();
  fs.writeFileSync(resultFile, JSON.stringify(result));
}

let started = false;
app.on('browser-window-created', (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once('did-finish-load', () =>
    work(window)
      .catch(error =>
        fs.writeFileSync(
          resultFile,
          JSON.stringify({
            error: `${error?.stack || error}\n${problems.join('\n')}`
          })
        )
      )
      .finally(() => app.exit(0))
  );
});
require(path.join(root, 'src', 'main.js'));
