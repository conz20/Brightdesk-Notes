'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const languages = require('../scripts/mac-installer-languages.js');

const root = path.join(__dirname, '..');
const table = languages.readTable();
const displayLanguages = fs
  .readdirSync(path.join(root, 'src', 'window-words'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace(/\.json$/, ''));

// The installer build settings need to know which product they are for.
function builderConfig() {
  const pkg = require(path.join(root, 'package.json'));
  const macScripts = ['dist:product:mac', 'dist:mac', 'dist:desktop:mac'].map((name) => pkg.scripts[name] || '');
  const productId = macScripts.map((s) => s.match(/build-app\.js (\w+) mac/)).find(Boolean)[1];
  const previous = process.env.BRIGHTDESK_APP_ID;
  process.env.BRIGHTDESK_APP_ID = productId;
  const file = require.resolve(path.join(root, 'electron-builder.app.config.js'));
  delete require.cache[file];
  try {
    return require(file);
  } finally {
    if (previous === undefined) delete process.env.BRIGHTDESK_APP_ID;
    else process.env.BRIGHTDESK_APP_ID = previous;
  }
}

test('every display language has a Mac installer end screen', () => {
  const missing = displayLanguages.filter((locale) => !table[languages.lprojFor(locale)]);
  assert.deepEqual(missing, []);
});

test('the English end screen matches installer/mac-conclusion.txt', () => {
  const english = fs.readFileSync(path.join(root, 'installer', 'mac-conclusion.txt'), 'utf8');
  const { productName } = builderConfig();
  assert.equal(languages.endScreenFor(table.en, productName).trim(), english.trim());
});

test('every translation is the two-line end screen with no security-warning steps', () => {
  for (const [lproj, text] of Object.entries(table)) {
    assert.equal(text.trim().split('\n\n').length, 2, `${lproj} should have two lines`);
    assert.ok(text.includes('Brightdesk'), `${lproj} does not name Brightdesk`);
    assert.ok(text.includes('Applications'), `${lproj} does not name the Applications folder`);
    assert.doesNotMatch(text, /open anyway|run anyway|privacy (?:&|and) security/i, lproj);
    assert.doesNotMatch(text, /\{(?!product\})[^}]*\}/, `${lproj} has an unknown {placeholder}`);
  }
});

test('the end screen points at the translated file by name', () => {
  const xml = '<installer-gui-script>\n    <conclusion file="/build/installer/mac-conclusion.txt"/>\n</installer-gui-script>';
  const result = languages.rewriteDistribution(xml);
  assert.equal(result.previous, '/build/installer/mac-conclusion.txt');
  assert.match(result.xml, /<conclusion file="conclusion\.txt"\/>/);
  assert.doesNotMatch(result.xml, /mac-conclusion/);
  assert.throws(() => languages.rewriteDistribution('<installer-gui-script/>'), /no end screen/);
});

test('an unpacked installer gets one end screen per language and no single English copy', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-pkg-test-'));
  try {
    fs.writeFileSync(
      path.join(dir, 'Distribution'),
      '<installer-gui-script>\n    <conclusion file="/x/installer/mac-conclusion.txt"/>\n</installer-gui-script>'
    );
    fs.mkdirSync(path.join(dir, 'Resources'));
    fs.writeFileSync(path.join(dir, 'Resources', 'mac-conclusion.txt'), 'English only');
    const written = languages.localiseExpandedPkg(dir, 'Brightdesk Test', table);
    assert.deepEqual(written, Object.keys(table).sort());
    assert.equal(fs.existsSync(path.join(dir, 'Resources', 'mac-conclusion.txt')), false);
    const french = fs.readFileSync(path.join(dir, 'Resources', 'fr.lproj', 'conclusion.txt'), 'utf8');
    assert.equal(french, languages.endScreenFor(table.fr, 'Brightdesk Test'));
    assert.equal(languages.endScreenFor('Open {product} now', 'Brightdesk Test'), 'Open Brightdesk Test now');
    assert.doesNotMatch(french, /\{product\}/);
    assert.match(fs.readFileSync(path.join(dir, 'Distribution'), 'utf8'), /file="conclusion\.txt"/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the installer build runs the language step after making the .pkg', () => {
  assert.equal(builderConfig().artifactBuildCompleted, languages.artifactBuildCompleted);
});

test('language folders follow macOS naming', () => {
  assert.equal(languages.lprojFor('zh-CN'), 'zh-Hans');
  assert.equal(languages.lprojFor('zh-TW'), 'zh-Hant');
  assert.equal(languages.lprojFor('pt-BR'), 'pt-BR');
  assert.equal(languages.lprojFor('en-SG'), 'en');
  assert.equal(languages.lprojFor('fil-PH'), 'fil');
  assert.equal(languages.lprojFor('nb-NO'), 'nb');
});
