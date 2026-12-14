'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  FONT_FAMILIES,
  SYSTEM_ONLY_FAMILIES,
  setInstalledSystemFontFamilies,
  getAvailableFontFamilies,
  normalizeFontFamily,
  fontFamilyLabel,
  fontFamilyStack,
  setNoteFontFamily,
  getNoteFontFamily
} = require('../src/note-typography');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('allows the eight bundled families and the five local-system Aptos names', () => {
  for (const family of [
    'Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display',
    'Archivo', 'Geist Mono', 'Carter One', 'Aptos', 'Aptos Display',
    'Aptos Mono', 'Aptos Narrow', 'Aptos Serif'
  ]) {
    assert.equal(normalizeFontFamily(family), family);
    assert.ok(FONT_FAMILIES.includes(family));
  }
});

test('lists Aptos only when the operating system reports an exact installed family name', () => {
  const bundled = FONT_FAMILIES.filter(family => !SYSTEM_ONLY_FAMILIES.includes(family));
  assert.deepEqual(getAvailableFontFamilies([]), bundled);
  assert.deepEqual(getAvailableFontFamilies(['Aptos Display']), [...bundled, 'Aptos Display']);
  assert.deepEqual(getAvailableFontFamilies(['aptos display', 'Unknown Font', '/System/Library/Fonts']), bundled);
  assert.equal(getAvailableFontFamilies(['Aptos', 'Aptos Serif']).includes('Aptos'), true);
  assert.equal(getAvailableFontFamilies(['Aptos', 'Aptos Serif']).includes('Aptos Mono'), false);
});

test('accepts additional font families only after local OS discovery', () => {
  assert.deepEqual(setInstalledSystemFontFamilies(['Segoe UI', 'Noto Sans']), ['Segoe UI', 'Noto Sans']);
  assert.equal(normalizeFontFamily('Segoe UI'), 'Segoe UI');
  assert.equal(normalizeFontFamily('Noto Sans'), 'Noto Sans');
  assert.equal(fontFamilyLabel('Segoe UI'), 'Segoe UI (system font)');
  assert.equal(fontFamilyStack('Segoe UI'), '"Segoe UI", "Inter", system-ui, sans-serif');
  assert.equal(normalizeFontFamily('Uninstalled System Font'), null);
  assert.throws(() => setInstalledSystemFontFamilies(['Broken; color:red']), /invalid/i);
  assert.deepEqual(setInstalledSystemFontFamilies([]), []);
  assert.equal(normalizeFontFamily('Segoe UI'), null);
});

test('safely quotes discovered font family names for CSS', () => {
  setInstalledSystemFontFamilies(['Demo "Local" Font']);
  assert.equal(
    fontFamilyStack('Demo "Local" Font'),
    String.raw`"Demo \"Local\" Font", "Inter", system-ui, sans-serif`
  );
  assert.throws(() => setInstalledSystemFontFamilies(['bad\nfont']), /invalid/i);
  setInstalledSystemFontFamilies([]);
});

test('rejects arbitrary or unsafe CSS font-family input', () => {
  for (const value of [
    'Unknown Font',
    'url(javascript:alert(1))',
    'Inter; background:url(https://example.invalid/x)',
    '',
    null,
    42
  ]) {
    assert.equal(normalizeFontFamily(value), null);
  }
});

test('labels all Aptos families as local-system-only choices', () => {
  for (const family of ['Aptos', 'Aptos Display', 'Aptos Mono', 'Aptos Narrow', 'Aptos Serif']) {
    assert.equal(fontFamilyLabel(family), family + ' (local system only)');
  }
  assert.equal(fontFamilyLabel('Inter'), 'Inter');
  assert.equal(fontFamilyLabel('Unknown Font'), '');
});

test('returns a local font stack with Inter fallback', () => {
  assert.equal(fontFamilyStack('Roboto'), '"Roboto", "Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack('Aptos Display'), '"Aptos Display", "Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack('not-approved'), '"Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack(null), '"Inter", system-ui, sans-serif');
});

test('saves a note font family without changing the note title or text', () => {
  const source = { title: 'Meeting notes', text: 'Actions and decisions.', pinned: true };
  const updated = setNoteFontFamily(source, 'Open Sans');
  assert.deepEqual(updated, {
    title: 'Meeting notes',
    text: 'Actions and decisions.',
    pinned: true,
    fontFamily: 'Open Sans'
  });
  assert.equal(source.fontFamily, undefined);
  assert.equal(getNoteFontFamily(updated), 'Open Sans');
});

test('restores the theme default when the note font is cleared', () => {
  const updated = setNoteFontFamily({ title: 'Draft', text: 'Text', fontFamily: 'Carter One' }, '');
  assert.equal(updated.fontFamily, null);
  assert.equal(getNoteFontFamily(updated), null);
});

test('saves a locally installed system family without changing note content', () => {
  setInstalledSystemFontFamilies(['Noto Sans']);
  const source = { title: 'Meeting notes', text: 'Actions and decisions.', pinned: true };
  const updated = setNoteFontFamily(source, 'Noto Sans');
  assert.equal(updated.fontFamily, 'Noto Sans');
  assert.equal(updated.title, source.title);
  assert.equal(updated.text, source.text);
  assert.equal(updated.pinned, true);
  assert.equal(source.fontFamily, undefined);
  setInstalledSystemFontFamilies([]);
  assert.equal(getNoteFontFamily(updated), null);
  assert.equal(updated.fontFamily, 'Noto Sans');
});

test('normalizes untrusted imported note font settings before displaying them', () => {
  assert.equal(getNoteFontFamily({ fontFamily: 'Playfair Display' }), 'Playfair Display');
  assert.equal(getNoteFontFamily({ fontFamily: 'url(javascript:alert(1))' }), null);
});

test('Notes loads the typography helper and applies the saved family to the note editor', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.ok(html.indexOf('note-typography.js') >= 0);
  assert.ok(html.indexOf('note-typography.js') < html.indexOf('app.js'));
  assert.ok(app.includes('function addNoteFontFamilySelect('));
  assert.ok(app.includes('noteTypography.setNoteFontFamily('));
  assert.ok(app.includes('noteTypography.fontFamilyStack('));
  assert.ok(app.includes('window.brightdesk.discoverSystemFonts()'));
  assert.ok(app.includes('noteTypography.getAvailableFontFamilies('));
  assert.ok(app.includes('noteTypography.SYSTEM_ONLY_FAMILIES'));
  assert.ok(app.includes('not detected; fallback active'));
  assert.ok(app.includes('void refreshSystemFontAvailability()'));
  assert.match(read('src/styles.css'), /\\.note-font-status/);
  assert.ok(app.includes("notesEditor.style.fontFamily"));
  assert.match(read('src/styles.css'), /\.note-font-setting/);
  assert.match(read('src/styles.css'), /\.note-font-family-select/);
});

test('the Notes README describes font selection and plaintext export boundaries', () => {
  const readme = read('README.md');
  assert.match(readme, /font family for each note/i);
  assert.match(readme, /Markdown and plain-text exports remain unformatted/i);
});
