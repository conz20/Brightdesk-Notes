'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('GridCraft connection stays in Electron main and the preload exposes only narrow Notes operations', () => {
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const bridge = read('src/notes-gridcraft-bridge.js');

  assert.match(main, /require\('\.\/notes-gridcraft-bridge'\)/);
  assert.match(main, /ipcMain\.handle\('notes:gridcraft:connect'/);
  assert.match(main, /ipcMain\.handle\('notes:gridcraft:get-cell'/);
  assert.match(main, /ipcMain\.handle\('notes:gridcraft:create-note'/);
  assert.match(main, /ipcMain\.handle\('notes:gridcraft:create-comment'/);
  assert.match(main, /senderIsMain\(event\)/);
  assert.match(main, /standaloneAppId !== 'notes'/);
  assert.match(main, /async function confirmGridCraftWrite\(/);\n  assert.match(main, /const existing = current\?\.comment/);\n  assert.match(main, /Replace existing/);\n  assert.match(main, /dialog\.showMessageBox/);
  assert.match(preload, /connectGridCraft: \(\) => ipcRenderer\.invoke\('notes:gridcraft:connect'\)/);
  assert.match(preload, /getGridCraftCell: \(payload\) => ipcRenderer\.invoke\('notes:gridcraft:get-cell', payload\)/);
  assert.match(preload, /createGridCraftCellNote: \(payload\) => ipcRenderer\.invoke\('notes:gridcraft:create-note', payload\)/);
  assert.match(preload, /createGridCraftCellComment: \(payload\) => ipcRenderer\.invoke\('notes:gridcraft:create-comment', payload\)/);
  assert.doesNotMatch(preload, /agent-control\.token|gridcraftToken|controlToken/);
  assert.match(bridge, /host: '127\.0\.0\.1'/);
  assert.match(bridge, /auth\.challenge/);
  assert.match(bridge, /timingSafeEqual/);
  assert.match(bridge, /review\.newNote/);
  assert.match(bridge, /review\.newComment/);
});

test('Notes shows a GridCraft workbook panel with read and confirmed note/comment actions', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');

  for (const id of [
    'notes-connect-gridcraft',
    'notes-gridcraft-workbook',
    'notes-gridcraft-sheet',
    'notes-gridcraft-cell',
    'notes-gridcraft-read-cell',
    'notes-gridcraft-create-note',
    'notes-gridcraft-create-comment',
    'notes-gridcraft-cell-result'
  ]) assert.ok(html.includes('id="' + id + '"'), 'missing GridCraft control: ' + id);

  assert.match(app, /async function connectNotesGridCraft\(/);
  assert.match(app, /async function readNotesGridCraftCell\(/);
  assert.match(app, /createGridCraftCellNote\(payload\)/);
  assert.match(app, /createGridCraftCellComment\(payload\)/);
  assert.match(app, /notes-gridcraft-workbook'\)\.addEventListener\('change'/);
});

test('GridCraft labels are registered and present in all supported Notes language packs', () => {
  const languageService = read('src/language-service.js');
  const labels = [
    'notes.gridcraftHeading',
    'notes.gridcraftConnect',
    'notes.gridcraftWorkbook',
    'notes.gridcraftCell',
    'notes.gridcraftReadCell',
    'notes.gridcraftAddNote',
    'notes.gridcraftAddComment',
    'notes.gridcraftConnectionFailed',
    'notes.gridcraftResultNote'
  ];
  for (const label of labels) assert.ok(languageService.includes("'" + label + "'"), 'unregistered label: ' + label);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const label of labels) assert.equal(typeof pack.translations[label], 'string', locale + ' missing ' + label);
  }
});
