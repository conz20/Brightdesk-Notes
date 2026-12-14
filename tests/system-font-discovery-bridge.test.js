'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'src', file), 'utf8');
const main = read('main.js');
const preload = read('preload.js');
const registry = JSON.parse(read('vendor/brightdesk-fonts/publisher-source-registry.json'));
const { resolveOfficialFontPublisherUrl } = require('../src/font-publisher-source');

const MICROSOFT_APTOS_PAGE = 'https://www.microsoft.com/en-us/download/details.aspx?id=106087';

test('system-font discovery IPC is restricted to the registered window main frame', () => {
  assert.ok(main.includes('function senderIsMainFrame(event)'));
  assert.ok(main.includes('event.senderFrame === mainWindow.webContents.mainFrame'));

  const start = main.indexOf("ipcMain.handle('system-fonts:discover'");
  assert.ok(start >= 0);
  const end = main.indexOf('\n});', start);
  assert.ok(end > start);
  const handler = main.slice(start, end + 4);
  assert.ok(handler.includes('senderIsMainFrame(event)'));
  assert.ok(handler.includes('systemFontDiscovery.discover()'));
  assert.ok(preload.includes("discoverSystemFonts: () => ipcRenderer.invoke('system-fonts:discover')"));
});

test('renderer can request the Microsoft publisher handoff only with an opaque source ID', () => {
  const start = main.indexOf("ipcMain.handle('fonts:open-official-source'");
  assert.ok(start >= 0);
  const end = main.indexOf('\n});', start);
  assert.ok(end > start);
  const handler = main.slice(start, end + 4);

  assert.ok(handler.includes('senderIsMainFrame(event)'));
  assert.ok(handler.includes('resolveOfficialFontPublisherUrl(sourceId)'));
  assert.ok(handler.includes('shell.openExternal(url)'));
  assert.equal(main.split('shell.openExternal(').length - 1, 1);
  assert.ok(preload.includes("openOfficialFontSource: (sourceId) => ipcRenderer.invoke('fonts:open-official-source', sourceId)"));
  assert.ok(!preload.includes('openExternal'));
  assert.ok(!preload.includes('https://'));
});

test('only the curated Microsoft Aptos source resolves to its exact official HTTPS page', () => {
  assert.equal(resolveOfficialFontPublisherUrl('microsoft-aptos'), MICROSOFT_APTOS_PAGE);

  for (const value of [
    'aptos',
    'microsoft',
    'google-fonts',
    MICROSOFT_APTOS_PAGE,
    'https://example.invalid/font.ttf',
    '',
    null,
    undefined,
    1,
    { id: 'microsoft-aptos' }
  ]) {
    assert.equal(resolveOfficialFontPublisherUrl(value), null);
  }

  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.sources.length, 1);
  const record = registry.sources[0];
  assert.equal(record.id, 'microsoft-aptos');
  assert.equal(record.redistributionAllowed, false);
  assert.equal(record.brightdeskFetchAllowed, false);
  assert.equal(record.brightdeskCacheAllowed, false);
  assert.equal(record.brightdeskPackageAllowed, false);
  assert.equal(record.automaticDownloadAllowed, false);
  assert.equal(record.userInitiatedExternalOpenOnly, true);
  assert.equal(record.installationOwner, 'user-outside-brightdesk');
});
