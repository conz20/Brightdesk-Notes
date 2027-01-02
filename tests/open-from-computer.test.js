'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { FILE_TYPES, findFile, createWaitingFile, connectWaitingFile } = require('../src/open-from-computer');
const { openOnlyOnce } = require('../src/recent-work');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const here = path.resolve('some folder');

test('the file is found between the other start words, in any way it can be written', () => {
  const file = path.join(here, 'My file ä.txt');
  assert.equal(findFile(['.', '--disable-gpu', file]), file);
  assert.equal(findFile(['My file ä.txt'], here), file);
  assert.equal(findFile([pathToFileURL(file).href]), file);
  assert.equal(findFile([path.join(here, 'BIG.TXT')]), path.join(here, 'BIG.TXT'));
  assert.equal(findFile([path.join(here, 'a.txt'), path.join(here, 'b.bdesk')]), path.join(here, 'b.bdesk'));
});

test('anything that is not a file for Notes is left alone', () => {
  for (const value of ['--file=a.txt', '-a.txt', 'https://example.com/a.txt', 'brightdesk://open/a.txt', 'file://%zz/a.txt', 'a.txt\0.bdesk', 'a.docx', 'a.exe', 'txt', '', 'a'.repeat(40_000) + '.txt', null, 7, {}])
    assert.equal(findFile([value], here), null, String(value).slice(0, 40));
  assert.equal(findFile(undefined), null);
});

test('a waiting file is given once, and the newest one counts', () => {
  const waiting = createWaitingFile();
  assert.equal(waiting.isWaiting(), false);
  waiting.ask(['a.txt'], here);
  waiting.ask([undefined], here);
  assert.equal(waiting.isWaiting(), true, 'starting Notes again without a file does not forget it');
  waiting.ask(['b.txt'], here);
  assert.equal(waiting.take(), path.join(here, 'b.txt'));
  assert.equal(waiting.take(), null);
});

function openProgram({ windows = [], hasLock = true } = {}) {
  const app = new EventEmitter();
  const told = [];
  const activated = [];
  app.requestSingleInstanceLock = sent => { app.sent = sent; return hasLock; };
  app.exit = code => { app.left = code; };
  app.isReady = () => true;
  app.on('activate', () => activated.push(true));
  const shown = windows.map(url => ({
    webContents: { getURL: () => url, send: message => told.push(message) },
    isMinimized: () => false, restore() {}, show() {}, focus() {}
  }));
  const waitingFile = createWaitingFile();
  openOnlyOnce(app, { getAllWindows: () => shown }, waitingFile);
  return { app, told, activated, waitingFile };
}

test('a second start hands its file to the program that is already open', () => {
  const { app, told, waitingFile } = openProgram({ windows: ['file:///src/index.html'] });
  const file = path.join(here, 'a.txt');
  app.emit('second-instance', {}, [], here, { file });
  assert.deepEqual(told, ['file:waiting']);
  assert.equal(waitingFile.take(), file);
  app.emit('second-instance', {}, [], here, { file: null });
  assert.deepEqual(told, ['file:waiting'], 'a start without a file only shows the window');
});

test('macOS gives the file to the program, which opens a window when it has none', () => {
  const { app, activated, waitingFile } = openProgram();
  let handled = false;
  const file = path.join(here, 'a.txt');
  app.emit('open-file', { preventDefault: () => { handled = true; } }, file);
  assert.equal(handled, true);
  assert.equal(activated.length, 1);
  assert.equal(waitingFile.take(), file);
});

test('the second copy leaves at once and keeps no file', () => {
  const { app, waitingFile } = openProgram({ hasLock: false });
  assert.equal(app.left, 0);
  assert.equal(waitingFile.isWaiting(), false);
  assert.equal(app.listenerCount('second-instance'), 0);
});

test('the window is told that a file waits, never which one, and nobody else may ask', async () => {
  const handlers = new Map();
  const waitingFile = createWaitingFile();
  const opened = [];
  connectWaitingFile({
    ipcMain: { handle: (name, action) => handlers.set(name, action) },
    isMain: event => event.ok === true,
    waitingFile,
    open: file => { opened.push(file); return 'content'; }
  });
  const ask = name => handlers.get(name)({ ok: true }, path.join(here, 'private.txt'));
  waitingFile.ask(['a.txt'], here);
  assert.throws(() => handlers.get('file:open-waiting')({ ok: false }), /Invalid sender/);
  assert.equal(ask('file:is-waiting'), true);
  assert.equal(ask('file:open-waiting'), 'content');
  assert.deepEqual(opened, [path.join(here, 'a.txt')], 'a name given by the window is not used');
  assert.equal(ask('file:open-waiting'), null);
  waitingFile.ask(['a.txt'], here);
  ask('file:forget-waiting');
  assert.equal(ask('file:is-waiting'), false);
});

test('the installers offer Notes for the same files on all three systems and take over none', () => {
  process.env.BRIGHTDESK_APP_ID = 'notes';
  const { nsis, mac, linux, win, fileAssociations } = require('../electron-builder.app.config.js');
  const types = FILE_TYPES.map(({ ext }) => ext);
  // These would make Notes the program for these files in Windows without asking.
  assert.equal(fileAssociations ?? win.fileAssociations ?? nsis.fileAssociations, undefined);
  assert.deepEqual(linux.fileAssociations.map(({ ext }) => ext), types);
  assert.ok(linux.fileAssociations.every(({ mimeType }) => mimeType));
  assert.deepEqual(mac.fileAssociations.map(({ ext }) => ext), types);
  assert.ok(mac.fileAssociations.every(({ rank }) => rank === 'Alternate'));

  const script = read(nsis.include);
  const named = macro => [...script.matchAll(new RegExp(`insertmacro ${macro} "(\\w+)" "(\\w+)"`, 'g'))].map(match => match.slice(1, 3).join(' '));
  assert.deepEqual(named('offerFor').map(pair => pair.split(' ')[0]), types);
  assert.deepEqual(named('forgetFor'), named('offerFor'), 'uninstalling removes everything that was added');
  assert.doesNotMatch(script, /UserChoice/);
  assert.doesNotMatch(script, /WriteRegStr SHCTX "Software\\Classes\\\.[^"\\]*" /, 'the program for a file type is never changed');
});
