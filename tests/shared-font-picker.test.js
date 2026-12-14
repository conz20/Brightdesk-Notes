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
    commit: '30f18f9c5b080a94f956203cc8a5f5f39227cd66',
    picker: { path: 'components/font-picker.js', blob: 'cde7a66e32bc7822d33797440a42bc168a6b36b7' },
    css: { path: 'css/font-picker.css', blob: '5d71f51341729feca77629199f2356c3281f89f0' }
  },
  typePreview: {
    repository: 'conz20/Brightdesk-Type-Preview',
    commit: 'b7cdf9f457ce67cf0cc9c234399f7a3ed1fbc5f8',
    catalogue: { path: 'src/font-catalogue.mjs', blob: 'f0c6d7ac42e07df7ae20bc291cd1d82ddb1dcf88' },
    systemFonts: { path: 'src/system-fonts.mjs', blob: 'a6f8e7decbfa473fd4ec87f29a9061822a9efcf8' }
  },
  fonts: {
    repository: 'conz20/Brightdesk-Fonts',
    commit: 'b5c7e6af04005bfac64013d7bb2c4db968dd886b',
    catalogue: { path: 'catalogue/fonts.json', blob: 'b1a445e356bd4e390a4a990b65c8acfbfc95106d' },
    details: { path: 'catalogue/font-details.json', blob: '2d1b42ee7fc2cbbf065361b257bef92d31939335' }
  }
};

const FONT_IDS = ['inter', 'roboto', 'opensans', 'ibmplexsans', 'playfairdisplay', 'archivo', 'geist-mono', 'carter-one'];
const FONT_FAMILIES = ['Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Archivo', 'Geist Mono', 'Carter One'];

test('Notes vendors shared typography sources at the pinned upstream commits', () => {
  const files = [
    ['src/vendor/brightdesk-design-system/font-picker.js', PINS.designSystem.picker.blob],
    ['src/vendor/brightdesk-design-system/font-picker.css', PINS.designSystem.css.blob],
    ['src/vendor/brightdesk-type-preview/font-catalogue.mjs', PINS.typePreview.catalogue.blob],
    ['src/vendor/brightdesk-type-preview/system-fonts.mjs', PINS.typePreview.systemFonts.blob],
    ['src/vendor/brightdesk-fonts/fonts.json', PINS.fonts.catalogue.blob],
    ['src/vendor/brightdesk-fonts/font-details.json', PINS.fonts.details.blob]
  ];
  for (const [file, expected] of files) {
    assert.equal(blobSha(read(file)), expected, file + ' must match its pinned upstream blob');
  }
  const provenance = JSON.parse(read('src/vendor/brightdesk-font-picker/UPSTREAM.json'));
  assert.deepEqual(provenance.designSystem, { repository: PINS.designSystem.repository, commit: PINS.designSystem.commit });
  assert.deepEqual(provenance.typePreview, { repository: PINS.typePreview.repository, commit: PINS.typePreview.commit });
  assert.deepEqual(provenance.fonts, { repository: PINS.fonts.repository, commit: PINS.fonts.commit });
});

test('Notes uses local classic scripts with no remote font download path', () => {
  for (const file of [
    'src/vendor/brightdesk-design-system/font-picker.browser.js',
    'src/vendor/brightdesk-type-preview/type-preview.browser.js',
    'src/vendor/brightdesk-fonts/catalogue-data.js'
  ]) {
    const source = read(file);
    assert.doesNotMatch(source, /^\s*import\s/m);
    assert.doesNotMatch(source, /^\s*export\s/m);
    assert.doesNotMatch(source, /https?:\/\//i);
  }
  const bridge = read('src/notes-font-picker.js');
  assert.match(bridge, /createFontPicker/);
  assert.doesNotMatch(bridge, /onDownload/);
});

test('Notes shared picker contains eight bundled fonts and excludes Aptos binaries', () => {
  const context = {};
  context.window = context;
  context.globalThis = context;
  vm.runInNewContext(read('src/vendor/brightdesk-fonts/catalogue-data.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-type-preview/type-preview.browser.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-design-system/font-picker.browser.js'), context);
  vm.runInNewContext(read('src/notes-font-picker.js'), context);
  const collection = context.BrightdeskNotesFontPicker.collection;
  assert.equal(collection.source, 'combined');
  assert.deepEqual(
    Array.from(collection.families, family => family.familyName),
    [...FONT_FAMILIES].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
  );
  assert.equal(collection.families.length, FONT_IDS.length);
  assert.ok(collection.families.every(family => family.faces.length > 0 && family.availability === undefined));
  assert.equal(collection.families.some(family => /^Aptos(?: |$)/.test(family.familyName)), false);
});

test('Notes loads typography, catalogue, picker and storage before the app', () => {
  const html = read('src/index.html');
  const typography = html.indexOf('note-typography.js');
  const catalogue = html.indexOf('vendor/brightdesk-fonts/catalogue-data.js');
  const preview = html.indexOf('vendor/brightdesk-type-preview/type-preview.browser.js');
  const picker = html.indexOf('vendor/brightdesk-design-system/font-picker.browser.js');
  const bridge = html.indexOf('notes-font-picker.js');
  const storage = html.indexOf('vendor/brightdesk-common-libs/json-storage.js');
  const app = html.lastIndexOf('app.js');
  assert.ok(typography >= 0 && catalogue > typography);
  assert.ok(preview > catalogue && picker > preview && bridge > picker && storage > bridge && app > storage);
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(html.includes('vendor/brightdesk-design-system/font-picker.css'));
  assert.ok(html.includes('notes-font-picker.css'));
});

test('Notes keeps the text plain and applies saved typography as presentation-only metadata', () => {
  const app = read('src/app.js');
  const helper = read('src/note-typography.js');
  assert.match(app, /noteTypography\.applyNoteTypography\(\$\('notes-editor'\)/);
  assert.match(app, /activeDoc\(\)\.text = \$\('notes-editor'\)\.value/);
  assert.match(app, /setNoteTypography\(activeDoc\(\)/);
  assert.match(app, /Aptos — local system only/);
  assert.match(app, /Apply to this note/);
  assert.match(helper, /element\.style\.fontFamily/);
  assert.match(helper, /element\.style\.fontVariationSettings/);
  assert.doesNotMatch(app, /contenteditable=.*notes-editor/);
});

test('Notes installer already includes locally vendored typography assets', () => {
  const packageJson = JSON.parse(read('package.json'));
  assert.ok(packageJson.build.files.includes('src/**/*'));
});
