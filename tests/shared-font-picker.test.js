'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const blobSha = content => crypto.createHash('sha1')
  .update(Buffer.from('blob ' + Buffer.byteLength(content, 'utf8') + '\0'))
  .update(Buffer.from(content, 'utf8'))
  .digest('hex');

const PINS = {
  designSystem: {
    repository: 'conz20/Brightdesk-Design-System',
    commit: 'a1c323b8d6f91d40ab7ae75975809dc95726f452',
    picker: { path: 'components/font-picker.js', blob: '8ceb7e2c0d20d1a7af10a9d5d75d69488588c90d' },
    css: { path: 'css/font-picker.css', blob: '11b7bb25d4041e5bc30fd083fd225d1a40d7337e' }
  },
  typePreview: {
    repository: 'conz20/Brightdesk-Type-Preview',
    commit: 'b7cdf9f457ce67cf0cc9c234399f7a3ed1fbc5f8',
    catalogue: { blob: 'f0c6d7ac42e07df7ae20bc291cd1d82ddb1dcf88' },
    systemFonts: { blob: 'a6f8e7decbfa473fd4ec87f29a9061822a9efcf8' }
  },
  fonts: {
    repository: 'conz20/Brightdesk-Fonts',
    commit: 'b5c7e6af04005bfac64013d7bb2c4db968dd886b',
    catalogue: { blob: 'b1a445e356bd4e390a4a990b65c8acfbfc95106d' },
    details: { blob: '2d1b42ee7fc2cbbf065361b257bef92d31939335' },
    publisherRegistry: { blob: 'bb6fc6863284e77b8d22f693a81bd085392c0157' }
  }
};

const FONT_IDS = ['inter', 'roboto', 'opensans', 'ibmplexsans', 'playfairdisplay', 'archivo', 'geist-mono', 'carter-one'];
const FONT_FAMILIES = ['Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Archivo', 'Geist Mono', 'Carter One'];

function loadBrowserPicker() {
  const context = {};
  context.window = context;
  context.globalThis = context;
  vm.runInNewContext(read('src/vendor/brightdesk-fonts/catalogue-data.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-type-preview/type-preview.browser.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-design-system/font-picker.browser.js'), context);
  vm.runInNewContext(read('src/notes-font-picker.js'), context);
  return context;
}

test('Notes vendors exact shared picker, Type Preview and Brightdesk Fonts source revisions', () => {
  const files = [
    ['src/vendor/brightdesk-design-system/font-picker.js', PINS.designSystem.picker.blob],
    ['src/vendor/brightdesk-design-system/font-picker.css', PINS.designSystem.css.blob],
    ['src/vendor/brightdesk-fonts/fonts.json', PINS.fonts.catalogue.blob],
    ['src/vendor/brightdesk-fonts/font-details.json', PINS.fonts.details.blob],
    ['src/vendor/brightdesk-fonts/publisher-source-registry.json', PINS.fonts.publisherRegistry.blob]
  ];
  for (const [file, expected] of files) {
    assert.equal(blobSha(read(file)), expected, file + ' must match its pinned upstream blob');
  }

  const provenance = JSON.parse(read('src/vendor/brightdesk-font-picker/UPSTREAM.json'));
  assert.equal(provenance.designSystem.repository, PINS.designSystem.repository);
  assert.equal(provenance.designSystem.commit, PINS.designSystem.commit);
  assert.equal(provenance.designSystem.files[0].gitBlobSha, PINS.designSystem.picker.blob);
  assert.equal(provenance.designSystem.files[1].gitBlobSha, PINS.designSystem.css.blob);
  assert.equal(provenance.typePreview.repository, PINS.typePreview.repository);
  assert.equal(provenance.typePreview.commit, PINS.typePreview.commit);
  assert.equal(provenance.fonts.repository, PINS.fonts.repository);
  assert.equal(provenance.fonts.commit, PINS.fonts.commit);
  assert.equal(provenance.fonts.publisherSourceRegistry.gitBlobSha, PINS.fonts.publisherRegistry.blob);
  assert.equal(provenance.designSystem.browserGenerator, 'scripts/build-font-picker-browser.js');
  assert.equal(typeof provenance.designSystem.browserBuildGitBlobSha, 'string');
  assert.equal(provenance.typePreview.browserBuildGitBlobSha, 'b888aaa113cebf2f559c85fb860ab3802dd75942');
  assert.equal(provenance.fonts.catalogueDataGitBlobSha, 'd928e99c8b1765231cd06d64851a4df627427ebe');
});

test('Notes browser scripts and catalogue metadata make no runtime network requests', () => {
  const runtimeBundles = [
    'src/vendor/brightdesk-design-system/font-picker.browser.js',
    'src/vendor/brightdesk-type-preview/type-preview.browser.js'
  ];
  for (const file of runtimeBundles) {
    const source = read(file);
    assert.ok(!source.split('\n').some(line => line.startsWith('import ')));
    assert.ok(!source.split('\n').some(line => line.startsWith('export ')));
    assert.ok(!source.includes('http://') && !source.includes('https://'));
    for (const forbidden of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'importScripts(']) {
      assert.ok(!source.includes(forbidden), file + ' must stay local');
    }
  }
  const catalogue = read('src/vendor/brightdesk-fonts/catalogue-data.js');
  assert.ok(!catalogue.includes('fetch(') && !catalogue.includes('XMLHttpRequest'));
  const wrapper = read('src/notes-font-picker.js');
  assert.ok(!wrapper.includes('https://') && !wrapper.includes('onDownload') && !wrapper.includes('onRefresh'));
  const app = read('src/app.js');
  assert.ok(app.includes('notesFontPicker.setSystemFonts(null)'));
  assert.ok(app.includes('noteTypography.setInstalledSystemFontFamilies([])'));
});

test('Notes browser picker bundle is reproducible from the pinned Design System source', () => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, ['scripts/build-font-picker-browser.js', '--check'], {
    cwd: root,
    stdio: 'pipe'
  });
});

test('Notes shared browser combines eight offline families with five publisher-only Aptos entries', () => {
  const context = loadBrowserPicker();
  const collection = context.BrightdeskNotesFontPicker.collection;

  assert.equal(collection.source, 'combined');
  const bundled = collection.families.filter(family => FONT_FAMILIES.includes(family.familyName));
  assert.deepEqual(
    Array.from(bundled, family => family.familyName),
    [...FONT_FAMILIES].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
  );
  assert.equal(bundled.length, FONT_IDS.length);
  for (const family of bundled) {
    assert.ok(family.faces.length > 0, family.familyName + ' must have an inspected local face');
    assert.equal(family.availability, undefined);
  }

  const aptos = collection.families.filter(family => /^Aptos(?: |$)/.test(family.familyName));
  assert.deepEqual(Array.from(aptos, family => family.familyName), [
    'Aptos', 'Aptos Display', 'Aptos Mono', 'Aptos Narrow', 'Aptos Serif'
  ]);
  for (const family of aptos) {
    assert.equal(family.availability, 'publisher-source-required');
    assert.equal(family.publisherName, 'Microsoft');
    assert.equal(family.publisherSourceId, 'microsoft-aptos');
    assert.deepEqual(Array.from(family.faces), []);
  }
});

test('Notes makes Aptos and other system fonts selectable only after matching local OS discovery', () => {
  const context = loadBrowserPicker();
  const discovery = {
    available: true,
    status: 'available',
    source: 'system',
    platform: 'windows',
    provider: 'windows-directwrite',
    families: [
      {
        familyName: 'Aptos',
        faces: [{
          faceName: 'Aptos',
          postScriptName: 'Aptos',
          style: 'normal',
          weight: 400,
          italic: false,
          oblique: false,
          axes: []
        }]
      },
      {
        familyName: 'Segoe UI',
        faces: [{
          faceName: 'Segoe UI',
          postScriptName: 'SegoeUI',
          style: 'normal',
          weight: 400,
          italic: false,
          oblique: false,
          axes: []
        }]
      }
    ]
  };

  const collection = context.BrightdeskNotesFontPicker.setSystemFonts(discovery);
  const aptos = collection.families.find(family => family.familyName === 'Aptos');
  const system = collection.families.find(family => family.familyName === 'Segoe UI');
  assert.ok(aptos);
  assert.equal(aptos.availability, undefined);
  assert.equal(aptos.faces.length, 1);
  assert.ok(aptos.collections.includes('Microsoft Compatibility'));
  assert.ok(aptos.collections.includes('System Fonts'));
  assert.equal(system.availability, undefined);
  assert.equal(system.category, 'System Fonts');
});

test('Notes rejects mismatched OS discovery and keeps Aptos publisher-only', () => {
  const context = loadBrowserPicker();
  const collection = context.BrightdeskNotesFontPicker.setSystemFonts({
    available: true,
    status: 'available',
    source: 'system',
    platform: 'windows',
    provider: 'macos-coretext',
    families: [{
      familyName: 'Aptos',
      faces: [{
        faceName: 'Aptos',
        style: 'normal',
        weight: 400,
        italic: false,
        oblique: false,
        axes: []
      }]
    }]
  });
  const aptos = collection.families.find(family => family.familyName === 'Aptos');
  assert.equal(aptos.availability, 'publisher-source-required');
  assert.deepEqual(Array.from(aptos.faces), []);
});

test('Notes loads the shared browser locally before app.js and has no renderer URL handoff', () => {
  const html = read('src/index.html');
  const css = read('src/notes-font-picker.css');
  const bridge = read('src/preload.js');
  const wrapper = read('src/notes-font-picker.js');

  const catalogue = html.indexOf('vendor/brightdesk-fonts/catalogue-data.js');
  const typePreview = html.indexOf('vendor/brightdesk-type-preview/type-preview.browser.js');
  const picker = html.indexOf('vendor/brightdesk-design-system/font-picker.browser.js');
  const notesBridge = html.indexOf('notes-font-picker.js');
  const app = html.lastIndexOf('app.js');
  assert.ok(catalogue >= 0 && typePreview > catalogue && picker > typePreview && notesBridge > picker && app > notesBridge);
  assert.ok(html.includes('vendor/brightdesk-design-system/font-picker.css'));
  assert.ok(html.includes('notes-font-picker.css'));
  assert.ok(css.includes('.notes-shared-font-browser'));
  assert.ok(css.includes('nth-child(n+4)'));
  assert.ok(bridge.includes("openOfficialFontSource: (sourceId) => ipcRenderer.invoke('fonts:open-official-source', sourceId)"));
  assert.ok(!bridge.includes('openExternal') && !bridge.includes('https://'));
  assert.ok(wrapper.includes("publisherSourceId: 'microsoft-aptos'"));
  assert.ok(!wrapper.includes('https://'));
  assert.ok(!wrapper.includes('onDownload') && !wrapper.includes('onRefresh'));
});

test('Notes uses trusted main-frame IPC for the fixed Microsoft publisher page', () => {
  const main = read('src/main.js');
  assert.ok(main.includes("ipcMain.handle('fonts:open-official-source'"));
  assert.ok(main.includes('senderIsMainFrame(event)'));
  assert.ok(main.includes('resolveOfficialFontPublisherUrl(sourceId)'));
  assert.ok(main.includes('shell.openExternal(url)'));
  assert.equal(main.split('shell.openExternal(').length - 1, 1);
});

test('Notes applies only the selected family and keeps note text unchanged', () => {
  const app = read('src/app.js');
  assert.ok(app.includes('function addNotesFontBrowser('));
  assert.ok(app.includes('notesFontPicker.setSystemFonts(result)'));
  assert.ok(app.includes('noteTypography.setInstalledSystemFontFamilies([...reportedNames])'));
  assert.ok(app.includes('onOpenSource: request =>'));
  assert.ok(app.includes('noteTypography.setNoteFontFamily(currentNote, family.familyName)'));
  assert.ok(app.includes("currentNote.fontFamily = noteTypography.setNoteFontFamily(currentNote, family.familyName).fontFamily"));
  assert.ok(app.includes("requested && requested.availability === 'publisher-source-required'"));
  assert.ok(app.includes('savedFamilyIsUnavailable'));
  assert.ok(app.includes("familySelect?.addEventListener('change'"));
  assert.ok(app.includes('apply.disabled = true'));
  assert.ok(app.includes('Apply font to this note'));
  assert.ok(app.includes("notesEditor.style.fontFamily = state.app === 'notes' ? noteTypography.fontFamilyStack(doc.fontFamily) : ''"));
});

