'use strict';

// Runs the offline acceptance cases of the Brightdesk offline-first test matrix against the INSTALLED Brightdesk
// Notes, the program a customer gets from the installer. The internet is replaced by a stand-in that refuses every
// request (or, once "connected", lets a secure connection begin and then hangs up) and keeps the first bytes of
// each one, so the check can prove which places were asked for and that no customer words went with them.
//
// Cases (see docs/architecture/OFFLINE_FIRST_TEST_EXECUTION_MATRIX.md in Brightdesk-suite):
//   OF-003 notebooks, sections, pages, editing, organising, a local attachment, local search, dictation
//   OF-004 importing a Markdown file through the real file field, local Markdown conversion, local search; the page
//          saved as a Markdown file through Export Markdown and the system's Save window, and read back from disk
//   OF-005 a backup interrupted at its write boundary is ignored and the last complete one still opens
//   OF-007 the update check and an optional font download fail cleanly while work carries on and saves
//   OF-008 after reconnecting, the optional action works again and nothing is repeated by itself
//   OF-010 unique marker words in notes, file names and folders never appear in any request
//   OF-011 bundled fonts, dictionaries, language packs and the speech model work offline; a missing resource
//          only affects itself and a failed font download leaves nothing half installed
//   OF-012 notes kept in the earlier storage format are moved to the current one offline and nothing is lost
//
// usage: node scripts/verify-installed-acceptance.js <path to the installed program> [--report=<file>] [--label=<text>]

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { UPDATE_HOSTS, FONT_HOST, Page, until, pause, standInInternet, freePort, start, cutPower, leaveHome } = require('./verify-offline-work.js');

// Looks for any of the words in what the stand-in internet received, in the spellings a request could carry them.
// The test plays one second of made-up sound, not speech, so it can show only that the speech model ran without the
// internet. It must not claim that words were recognised when the model gave none, or that real speech was understood.
function dictationReport(words) {
  const said = typeof words === 'string' ? words.trim() : '';
  const result = said ? `it produced the words ${JSON.stringify(said)} from synthetic sound` : 'it produced no words from synthetic sound (expected)';
  return `the bundled speech model started, processed one second of generated sound and stopped without any network request; ${result} - speech recognition itself was not verified. A real microphone was not used: the test computers have none.`;
}

function findWords(carried, words) {
  const found = [];
  for (const { target, bytes } of carried) {
    const texts = [bytes.toString('latin1'), bytes.toString('utf8'), bytes.toString('utf16le')];
    for (const word of words) {
      const spellings = [word, encodeURIComponent(word), word.replace(/ /g, '+')];
      if (texts.some(text => spellings.some(spelling => text.includes(spelling)))) found.push({ target, word });
    }
  }
  return found;
}

class Cases {
  constructor() {
    this.results = [];
  }

  record(id, result, observed) {
    this.results.push({ id, result, observed });
    console.log(`${id}: ${result} - ${observed}`);
  }

  async check(id, what, steps) {
    try {
      const observed = await steps();
      // A known product gap is recorded as one, without stopping the rest; it is never counted as a pass.
      if (observed?.gap) this.record(id, 'Gap', observed.gap);
      else if (observed?.notRun) this.record(id, 'Not run', observed.notRun);
      else this.record(id, 'Pass', observed || what);
    } catch (error) {
      this.record(id, 'Fail', `${what}: ${error.message}`);
    }
  }

  failed() {
    return this.results.filter(item => item.result === 'Fail');
  }
}

// Answers the system's Save window inside the program's main process with the files this check chose, in order;
// any other Save window is cancelled. Every window asked for is noted, so the check sees which ones Notes opened.
function answerSaveWindows(electron, chosen) {
  const { dialog } = electron;
  const store = (globalThis.brightdeskTestSave ||= { own: dialog.showSaveDialog });
  store.asked = [];
  const queue = [...(chosen?.save || [])];
  dialog.showSaveDialog = async (...given) => {
    const options = given.length > 1 ? given[given.length - 1] || {} : given[0] || {};
    const file = queue.shift() || null;
    store.asked.push({ suggested: String(options.defaultPath || ''), extensions: (options.filters || []).flatMap(filter => filter.extensions || []), answered: file });
    return file ? { canceled: false, filePath: file } : { canceled: true, filePath: undefined };
  };
  return true;
}

// Puts the program's own Save window back.
function restoreSaveWindows(electron) {
  const store = globalThis.brightdeskTestSave;
  if (!store) return false;
  electron.dialog.showSaveDialog = store.own;
  return true;
}

// Runs one of the helpers above in the program's main process, with Electron as the main process sees it.
const inMain = action => `value => (${action})(process.mainModule.require('electron'), value)`;

// Accepts the Terms when the program asks for them (Linux packages do on first launch) and opens the work window.
// The main process is opened for inspection too, so the check can answer the system's Save window there.
async function openProduct(program, profile, internet) {
  const port = await freePort();
  const mainPort = await freePort();
  const child = start(program, profile, port, internet.port, [`--inspect=127.0.0.1:${mainPort}`]);
  const first = await Page.open(port, /(terms|index)\.html/i);
  if (/terms\.html/i.test(first.url)) {
    await until('the Terms', () =>
      first.run(`() => {
      const agree = document.querySelector('#agree');
      if (!agree) return false;
      agree.checked = true;
      agree.dispatchEvent(new Event('change', { bubbles: true }));
      const accept = document.querySelector('#accept');
      if (accept.disabled) return false;
      setTimeout(() => accept.click(), 50);
      return true;
    }`)
    );
  }
  first.close();
  const page = await Page.open(port, /index\.html/i);
  await until('Brightdesk Notes to finish opening', () => page.run("() => document.readyState === 'complete' && !!document.getElementById('notes-editor') && typeof getNotesWorkspace === 'function'"), 60);
  await pause(1500);
  await leaveHome(page);
  page.mainPort = mainPort;
  return { child, page };
}

// Presses one of the product's own buttons by its id, as the ribbon and side panel do.
const pressButton = (page, id) =>
  until(`the ${id} button`, () =>
    page.run(`id => {
      const button = document.getElementById(id);
      if (!button || button.disabled) return false;
      button.click();
      return true;
    }`, id)
  );

// Answers the product's own question box (a name for a notebook, say).
async function answer(page, question, words) {
  await page.type(`input[aria-label="${question}"]`, words);
  await page.click('OK');
}

const workspace = page => page.run('() => JSON.parse(JSON.stringify(getNotesWorkspace()))');
const kept = page => page.run("() => localStorage.getItem('brightdesk-docs-v3') || ''");

async function search(page, words) {
  await page.run(`words => {
    const box = document.getElementById('notes-search');
    box.value = words;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }`, words);
  return until(`search results for "${words}"`, () => page.run("() => document.querySelectorAll('.notes-search-result').length"), 20);
}

async function clearSearch(page) {
  await page.run(`() => {
    const box = document.getElementById('notes-search');
    box.value = '';
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }`);
}

// One second of a quiet tone, made here, so dictation has real sound to work on without a microphone.
const DICTATE = `async () => {
  const sound = new Float32Array(16000);
  for (let i = 0; i < sound.length; i += 1) sound[i] = 0.05 * Math.sin((2 * Math.PI * 220 * i) / 16000);
  await window.brightdesk.startSpeech();
  try {
    const words = await window.brightdesk.recogniseSpeech(sound);
    return { started: true, answered: typeof words === 'string', words };
  } finally {
    await window.brightdesk.stopSpeech();
  }
}`;

async function main() {
  const program = process.argv[2] && path.resolve(process.argv[2]);
  if (!program || !fs.existsSync(program)) throw new Error('Give the path of the installed program.');
  const reportFile = process.argv.find(item => item.startsWith('--report='))?.slice('--report='.length);
  const label = process.argv.find(item => item.startsWith('--label='))?.slice('--label='.length) || 'installed program';

  const M = `BDN${crypto.randomBytes(5).toString('hex')}`;
  // Every place customer words appear: notes, names, a file, and the folders on this computer.
  const words = { notebook: `Notebook ${M}`, section: `Section ${M}`, page: `Page ${M}`, second: `Second ${M}`, body: `Body ${M} alpha`, typedWhileFailing: `Typed while offline ${M}`, attachment: `Attachment words ${M}-file`, imported: `Imported words ${M}-md`, legacy: `Legacy words ${M}-legacy` };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `brightdesk-accept-${M}-`));
  const profile = path.join(work, 'customer');
  const legacyProfile = path.join(work, 'earlier-customer');
  const importFile = path.join(work, `import ${M}.md`);
  fs.writeFileSync(importFile, `# Imported ${M}\n\n${words.imported}\n`);
  const attachmentName = `attachment ${M}.txt`;

  const cases = new Cases();
  const internet = await standInInternet();
  let child;
  let page;
  let fontAskedAt = Infinity;
  const report = { product: 'Brightdesk Notes', label, program, platform: `${os.type()} ${os.release()} ${os.version?.() || ''} (${process.platform} ${process.arch})`, commit: process.env.GITHUB_SHA || null, startedAt: new Date().toISOString() };
  try {
    // ---------- First launch: offline from the start ----------
    ({ child, page } = await openProduct(program, profile, internet));

    await cases.check('OF-003', 'Create a notebook, a section and pages, edit and organise them, attach a local file, search', async () => {
      const before = (await workspace(page)).notebooks.length;
      await pressButton(page, 'notes-add-notebook');
      await answer(page, 'Notebook name', words.notebook);
      await until('the new notebook', async () => (await workspace(page)).notebooks.length === before + 1);
      await pressButton(page, 'notes-add-section');
      await answer(page, 'Section name', words.section);
      await until('the new section', async () => {
        const all = await workspace(page);
        return all.notebooks.find(item => item.id === all.activeNotebookId)?.sections.some(item => item.title === words.section);
      });
      await pressButton(page, 'notes-add-page');
      await page.type('#notes-page-title', words.page);
      await page.press('Tab');
      await page.type('#notes-editor', words.body);
      await pause(1500);
      await pressButton(page, 'notes-add-page');
      await page.type('#notes-page-title', words.second);
      await page.press('Tab');
      await pause(800);
      // Organise: the second page moves above the first.
      await pressButton(page, 'notes-move-page-up');
      const order = await until('the page order to change', async () => {
        const all = await workspace(page);
        const section = all.notebooks.find(item => item.id === all.activeNotebookId).sections.find(item => item.id === all.activeSectionId);
        const titles = [...section.pages].sort((a, b) => a.order - b.order).map(item => item.title);
        return titles.indexOf(words.second) < titles.indexOf(words.page) && titles.indexOf(words.page) >= 0 ? titles : false;
      });
      // A local file, stored the way the product's notebook imports store theirs (the Attach button opens the system's file window).
      const attached = await page.run(`async (name, words) => {
        const metadata = await window.brightdesk.importNoteAttachment(name, new TextEncoder().encode(words));
        const page = activeNotesPage();
        page.attachments = [...(page.attachments || []), metadata];
        persist();
        renderNotesAttachments();
        const opened = await window.brightdesk.previewNoteAttachmentText(metadata);
        return { listed: document.getElementById('notes-attachment-list').innerText.includes(name), opened: opened.text.includes(words) };
      }`, attachmentName, words.attachment);
      if (!attached.listed || !attached.opened) throw new Error(`The attachment did not show or open: ${JSON.stringify(attached)}`);
      await until('everything to be kept on this computer', async () => {
        const text = await kept(page);
        return [words.notebook, words.section, words.page, words.second, words.body, attachmentName].every(word => text.includes(word));
      }, 15);
      const foundBody = await search(page, words.body);
      const foundFile = await search(page, `${M}-file`);
      await clearSearch(page);
      return `notebook, section and two pages made; pages reordered to ${JSON.stringify(order)}; attachment listed and opened; search found the page (${foundBody}) and the attachment text (${foundFile})`;
    });

    await cases.check('OF-003/OF-011 dictation', 'Dictation with the bundled speech model and no internet', async () => {
      const asked = internet.asked.length;
      const heard = await page.run(DICTATE);
      if (!heard.started || !heard.answered) throw new Error(JSON.stringify(heard));
      if (internet.asked.length !== asked) throw new Error(`Dictation asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
      return dictationReport(heard.words);
    });

    await cases.check('OF-004', 'Import a Markdown file through the real file field, convert locally and search', async () => {
      // The customer approves the import preview; the product asks with the browser's own question.
      await page.run('() => { window.confirm = () => true; }');
      const { root } = (await page.send('DOM.getDocument')).result;
      const { nodeId } = (await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#notes-markdown-file' })).result;
      if (!nodeId) throw new Error('The Markdown file field is missing.');
      await page.send('DOM.setFileInputFiles', { nodeId, files: [importFile] });
      await until('the imported page', async () => (await kept(page)).includes(words.imported), 20);
      const markdown = await page.run('() => window.BrightdeskNotesMarkdown.htmlToMarkdown(activeNotesPage().content || "")');
      if (!markdown.includes(words.imported)) throw new Error(`The local Markdown conversion lost the words: ${markdown.slice(0, 200)}`);
      const found = await search(page, `${M}-md`);
      await clearSearch(page);
      return `the file became a page, converted back to Markdown locally and was found by search (${found}). Writing the exported file is checked next, in "OF-004 export file".`;
    });

    await cases.check('OF-004 export file', 'Save the imported page as a Markdown file through Export Markdown and the system\u2019s Save window, and read the file back from disk', async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save window could not be answered.` };
      }
      const file = path.join(work, `Exported ${M}`, `Page ${M}.md`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const asked = internet.asked.length;
      try {
        await main.run(inMain(answerSaveWindows), { save: [file] });
        // The page from the import is the open one; Export Markdown is the button the File page's "Markdown page" uses.
        await page.run("() => document.getElementById('notes-export-markdown').click()");
        const windows = await until("the system's Save window", async () => {
          const list = await main.run('() => globalThis.brightdeskTestSave.asked');
          return list.length && list;
        }, 20);
        const text = await until('the Markdown file on disk', () => fs.existsSync(file) && fs.readFileSync(file, 'utf8'), 20);
        if (windows.length !== 1 || !windows[0].extensions.includes('md')) throw new Error(`Notes asked for these Save windows: ${JSON.stringify(windows)}`);
        if (!text.includes(words.imported)) throw new Error(`The Markdown file lost the words: ${text.slice(0, 200)}`);
        if (internet.asked.length !== asked) throw new Error(`Exporting asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
        return `in the installed program, Export Markdown opened the system's Save window (suggested "${windows[0].suggested}", file types: ${windows[0].extensions.join(', ')}); the test answered it with "${path.basename(file)}", and the file Notes wrote holds the imported words (${text.length} characters, read back from disk), with nothing asked of the internet. The window was answered inside the program's main process, reached with --inspect, because an unattended test cannot click it.`;
      } finally {
        await main.run(inMain(restoreSaveWindows)).catch(() => {});
        main.close();
      }
    });

    // A complete backup now, for the interrupted-backup case after the restart.
    const firstBackup = await page.run(`async () => (await window.brightdesk.backUpNotes({ docs: { notes: window.BrightdeskNotesLock.saved(state.docs).notes } }, false)).id`);
    await pause(8000);
    page.close();
    await cutPower(child);

    // ---------- Interruption at the backup's write boundary, made on purpose while Notes is closed ----------
    const backups = path.join(profile, 'notes-backups');
    const complete = path.join(backups, firstBackup, 'notebooks.json');
    if (!fs.existsSync(complete)) throw new Error(`The backup was not where Notes keeps it: ${complete}`);
    // This is exactly what the writer leaves when it is stopped before its final rename: a ".part" folder, half written.
    const halfId = '2001-01-01 00.00.00';
    fs.mkdirSync(path.join(backups, `${halfId}.part`, 'files'), { recursive: true });
    const whole = fs.readFileSync(complete);
    fs.writeFileSync(path.join(backups, `${halfId}.part`, 'notebooks.json'), whole.subarray(0, Math.floor(whole.length / 2)));

    // ---------- Second launch: offline, same customer ----------
    ({ child, page } = await openProduct(program, profile, internet));

    await cases.check('OF-002/OF-003 reopen', 'Everything is there after a sudden stop and a restart', async () => {
      const text = await until('the earlier work', async () => {
        const value = await kept(page);
        return [words.notebook, words.section, words.page, words.second, words.body, words.imported, attachmentName].every(word => value.includes(word)) && value;
      }, 20);
      const shown = await search(page, words.body);
      const file = await search(page, `${M}-file`);
      await clearSearch(page);
      return `all notebooks, sections, pages, the attachment and the imported page were kept (${text.length} characters stored); search found the page (${shown}) and the attachment (${file})`;
    });

    await cases.check('OF-005', 'A backup stopped half way is ignored; the last complete backup opens and a new one can be made', async () => {
      const listed = (await page.run('() => window.brightdesk.listNoteBackups()')).map(item => item.id);
      if (listed.includes(halfId)) throw new Error('The half-written backup was offered.');
      if (!listed.includes(firstBackup)) throw new Error(`The complete backup was not offered: ${JSON.stringify(listed)}`);
      const opened = await page.run(`async id => JSON.stringify(await window.brightdesk.openNoteBackup(id, { docs: { notes: window.BrightdeskNotesLock.saved(state.docs).notes } }))`, firstBackup);
      if (!opened.includes(words.body) || !opened.includes(words.notebook)) throw new Error('The complete backup opened without the notes in it.');
      await pause(1100);
      const next = await page.run(`async () => (await window.brightdesk.backUpNotes({ docs: { notes: window.BrightdeskNotesLock.saved(state.docs).notes } }, false)).id`);
      const after = (await page.run('() => window.brightdesk.listNoteBackups()')).map(item => item.id);
      if (!after.includes(next) || !after.includes(firstBackup)) throw new Error(`Backups after the new one: ${JSON.stringify(after)}`);
      if (!(await kept(page)).includes(words.body)) throw new Error('The notes changed.');
      return `the half-written backup was not offered, the last complete one (${firstBackup}) opened with every note, and a new backup (${next}) was made beside it. Notes keeps its notebooks in Chromium's local storage, whose own journal cannot be stopped at a chosen byte from outside; the sudden stop after saving is covered by the reopen case.`;
    });

    await cases.check('OF-011', 'Bundled fonts and language packs work offline; a language that is not provided only affects itself', async () => {
      const fonts = await page.run(`async () => {
        const library = await window.brightdeskFonts.call('getLibrary');
        const families = library.value?.families || [];
        const bundled = families.filter(item => item.distribution === 'bundled' && item.status === 'ready');
        const first = bundled.find(item => item.files?.length);
        const face = first && (await window.brightdeskFonts.call('loadFace', first.id, first.files[0].face.id));
        const bytes = face?.value?.byteLength ?? face?.value?.length ?? 0;
        return { bundled: bundled.length, family: first?.family, bytes, error: library.error?.message || face?.error?.message };
      }`);
      if (!fonts.bundled || !fonts.bytes) throw new Error(`Bundled fonts: ${JSON.stringify(fonts)}`);
      const languages = await page.run(`async () => {
        const packs = await window.brightdesk.listLanguagePacks();
        const code = (packs.available || []).map(pack => pack.code).find(item => !/^en/i.test(item));
        const installed = code ? await window.brightdesk.installLanguagePack(code) : null;
        const proofing = code ? await window.brightdesk.setProofingLanguage(code) : null;
        let missing;
        try { await window.brightdesk.installLanguagePack('zz-ZZ'); missing = 'accepted'; } catch (error) { missing = error.message; }
        return { offered: (packs.available || []).length, code, installed, proofing, missing };
      }`);
      if (!languages.installed?.ok) throw new Error(`Language pack: ${JSON.stringify(languages)}`);
      if (languages.missing === 'accepted') throw new Error('A language that is not provided was accepted.');
      if (!(await kept(page)).includes(words.body)) throw new Error('The notes changed.');
      return `${fonts.bundled} bundled font families, ${fonts.family} read (${fonts.bytes} bytes); language pack ${languages.code} of ${languages.offered} installed and chosen for proofing (${JSON.stringify(languages.proofing)}); a language that is not provided gave only its own message ("${languages.missing.slice(0, 120)}")`;
    });

    await cases.check('OF-011 spelling', 'A wrong word in a text box gets corrections offline', async () => {
      const set = await page.run("() => window.brightdesk.setProofingLanguage('en-AU')");
      // A test machine with no screen gives no window the focus, so typed keys and spelling marks would not reach the box.
      await page.send('Page.bringToFront');
      await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
      await page.run(`() => {
        const box = document.createElement('textarea');
        box.id = 'spelling-box';
        box.style.cssText = 'position:fixed;left:200px;top:300px;width:600px;height:60px;z-index:2147483647;font:30px sans-serif;padding:0;border:0';
        (document.querySelector('dialog[open]') || document.body).append(box);
      }`);
      let choices = [];
      let typed = '';
      // The checker of Windows starts with the first word, so type again until it answers.
      // A slow checker, such as macOS on an Intel Mac, marks the word a while after typing, and typing again starts it over.
      // So type now and then, and otherwise only open the menu again, for up to about 40 seconds.
      for (let i = 0; i < 24 && choices.length < 4; i += 1) {
        await page.run("() => document.querySelector('.bd-spelling-menu')?.hidePopover()");
        if (i % 6 === 0) {
          await page.run("() => { const box = document.getElementById('spelling-box'); box.value = ''; box.focus(); }");
          for (const key of 'recieved here ') {
            await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key });
            await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key });
          }
        }
        await new Promise(done => setTimeout(done, 1200));
        for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: 240, y: 318, button: 'right', clickCount: 1 });
        await new Promise(done => setTimeout(done, 500));
        choices = await page.run("() => [...document.querySelectorAll('.bd-spelling-menu button')].map(button => button.textContent)");
        typed = await page.run("() => document.getElementById('spelling-box').value");
      }
      await page.run("() => { document.querySelector('.bd-spelling-menu')?.hidePopover(); document.getElementById('spelling-box').remove(); }");
      if (!choices.includes('received')) throw new Error(`Spelling: ${JSON.stringify({ set, choices, typed })}`);
      return `"recieved" was found wrong and "received" was offered (${set.code || 'the checker of macOS'})`;
    });

    await cases.check('OF-007', 'The update check and a font download fail cleanly offline while work goes on and saves', async () => {
      fontAskedAt = Math.min(fontAskedAt, internet.asked.length);
      const outcome = await page.run(`async words => {
        const settle = promise => Promise.race([Promise.resolve(promise).then(value => ({ settled: true, value }), error => ({ settled: true, error: String(error?.message || error) })), new Promise(done => setTimeout(() => done({ settled: false }), 30000))]);
        const library = (await window.brightdeskFonts.call('getLibrary')).value;
        const wanted = library.families.find(item => item.status === 'download-required');
        const download = wanted ? settle(window.brightdeskFonts.call('download', wanted.id)) : Promise.resolve({ settled: true, value: 'none to download' });
        const update = settle(window.brightdesk.checkForUpdates());
        const editor = document.getElementById('notes-editor');
        editor.focus();
        editor.insertAdjacentHTML('beforeend', '<p>' + words + '</p>');
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        const [fontResult, updateResult] = await Promise.all([download, update]);
        const after = wanted && (await window.brightdeskFonts.call('getLibrary')).value.families.find(item => item.id === wanted.id);
        return { font: wanted?.family, fontId: wanted?.id, fontResult, statusAfter: after?.status, updateResult };
      }`, words.typedWhileFailing);
      if (!outcome.fontResult.settled || !outcome.updateResult.settled) throw new Error(`An optional action did not finish: ${JSON.stringify(outcome)}`);
      if (outcome.fontId && (!outcome.fontResult.value?.error || outcome.statusAfter !== 'download-required')) throw new Error(`The font download claimed to work offline or left something behind: ${JSON.stringify(outcome)}`);
      await until('the words typed meanwhile to be kept', async () => (await kept(page)).includes(words.typedWhileFailing), 15);
      report.fontTried = outcome.fontId;
      return `font "${outcome.font}" download ended with "${String(outcome.fontResult.value?.error?.message || '').slice(0, 120)}" and stayed not downloaded; update check answered ${JSON.stringify(outcome.updateResult.value || outcome.updateResult.error).slice(0, 160)}; typing meanwhile was saved`;
    });

    await cases.check('OF-008', 'After reconnecting, without a restart, the optional action works again and nothing is repeated by itself', async () => {
      internet.connected = true;
      const before = internet.asked.length;
      await pause(10000);
      const unasked = internet.asked.slice(before).filter(target => !UPDATE_HOSTS.test(target));
      if (unasked.length) throw new Error(`Requests nobody asked for after reconnecting: ${JSON.stringify(unasked)}`);
      await page.run("() => window.brightdeskFonts.call('refreshCatalogue')");
      if (!internet.reached.includes(FONT_HOST)) throw new Error('Asking for new fonts did not reach the catalogue after reconnecting.');
      const text = await kept(page);
      if (![words.body, words.typedWhileFailing, words.imported].every(word => text.includes(word))) throw new Error('The work changed after reconnecting.');
      return 'nothing was asked for in the 10 seconds after reconnecting (the failed font download was not repeated); asking for new fonts reached the catalogue again; the work was unchanged';
    });
    internet.connected = false;
    page.close();
    await cutPower(child);

    // ---------- Earlier storage format: a fresh customer whose notes are in the format before notebooks ----------
    await cases.check('OF-012', 'Notes kept in the earlier format are moved to notebooks offline', async () => {
      ({ child, page } = await openProduct(program, legacyProfile, internet));
      await page.run(`words => {
        localStorage.removeItem('brightdesk-docs-v3');
        localStorage.setItem('brightdesk-docs-v2', JSON.stringify({ notes: { title: 'Legacy page', text: words } }));
      }`, words.legacy);
      await pause(4000);
      page.close();
      await cutPower(child);
      ({ child, page } = await openProduct(program, legacyProfile, internet));
      const moved = await until('the earlier notes in a notebook', () => page.run(`words => {
        const notes = state.docs.notes;
        const pages = (notes.notebooks || []).flatMap(book => book.sections.flatMap(section => section.pages));
        const found = pages.find(item => String(item.content || '').includes(words));
        return found ? { migrated: notes.legacyTextMigrated === true, title: found.title, notebooks: notes.notebooks.length } : false;
      }`, words.legacy), 20);
      if (!moved.migrated) throw new Error(JSON.stringify(moved));
      await page.type('#notes-page-title', 'Legacy page kept');
      await page.press('Tab');
      await until('the moved notes to be saved in the current format', async () => (await kept(page)).includes(words.legacy), 15);
      page.close();
      await cutPower(child);
      return `the earlier page "${moved.title}" became a page in ${moved.notebooks} notebook(s) with its words, and was saved in the current format after an edit. A migration stopped half way was not tested: the move happens in memory and is written only by the next save.`;
    });
    page = null;
    child = null;

    // ---------- What went out ----------
    await cases.check('OF-010', 'No customer words, file names or folders were sent; only allowed places were asked for', async () => {
      const leaks = findWords(internet.carried, [M, profile, work]);
      if (leaks.length) throw new Error(`Customer words in requests: ${JSON.stringify(leaks)}`);
      const places = [...new Set(internet.asked)];
      const outside = places.filter(target => target !== FONT_HOST && !UPDATE_HOSTS.test(target));
      if (outside.length) throw new Error(`Places outside the allowlist: ${JSON.stringify(outside)}`);
      const earlyFont = internet.asked.slice(0, fontAskedAt).filter(target => target === FONT_HOST);
      if (earlyFont.length) throw new Error('The font catalogue was asked before the customer asked for a font.');
      return `${internet.carried.length} requests were inspected (start lines, headers and the start of each secure connection; the stand-in hangs up there, so nothing more could be sent); none carried the marker ${M}, the attachment or import file names, or the customer folders. Places asked for: ${places.join(', ') || 'none'}`;
    });

    report.notRun = [
      { id: 'OF-007 language-resource download', reason: 'Brightdesk Notes offers no online language-resource download; its language packs and dictionaries are bundled.' },
      { id: 'OF-012 interrupted migration', reason: 'The move to notebooks is done in memory and written by the next save; there is no separate migration write to interrupt.' }
    ];
  } catch (error) {
    const view = page ? await page.describe().catch(() => 'window gone') : 'no window';
    cases.record('run', 'Fail', `${error.message}\nWindow: ${view}\nProgram said: ${child?.said.slice(-1500)}`);
  } finally {
    page?.close();
    if (child) await cutPower(child);
    internet.close();
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }

  report.finishedAt = new Date().toISOString();
  report.cases = cases.results;
  report.addresses = [...new Set(internet.asked)];
  if (reportFile) {
    fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  }
  const failed = cases.failed();
  if (failed.length) throw new Error(`${failed.length} offline acceptance case(s) failed on ${label}: ${failed.map(item => item.id).join(', ')}`);
  const open = cases.results.filter(item => item.result !== 'Pass').map(item => `${item.id} (${item.result})`);
  console.log(`No offline acceptance case failed on ${label} (${report.platform}).${open.length ? ` Not passed and recorded as such: ${open.join(', ')}.` : ''}`);
}

module.exports = { findWords, openProduct, dictationReport, answerSaveWindows, restoreSaveWindows };

if (require.main === module)
  main().then(
    () => process.exit(0),
    error => {
      console.error(error.message);
      process.exit(1);
    }
  );
