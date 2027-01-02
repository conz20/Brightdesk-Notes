'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const languages = require('../scripts/mac-installer-languages.js');

const root = path.join(__dirname, '..');
const tables = languages.readTables();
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

test('every display language has a Mac installer welcome and end screen', () => {
  for (const [element, table] of Object.entries(tables)) {
    const missing = displayLanguages.filter((locale) => !table[languages.lprojFor(locale)]);
    assert.deepEqual(missing, [], `${element} screen is missing languages`);
  }
  assert.deepEqual(Object.keys(tables.welcome).sort(), Object.keys(tables.conclusion).sort());
});

test('the English screens match installer/mac-welcome.txt and installer/mac-conclusion.txt', () => {
  const { productName } = builderConfig();
  for (const [element, name] of [['welcome', 'mac-welcome.txt'], ['conclusion', 'mac-conclusion.txt']]) {
    const english = fs.readFileSync(path.join(root, 'installer', name), 'utf8');
    assert.equal(languages.endScreenFor(tables[element].en, productName).trim(), english.trim(), element);
  }
});

test('every end screen translation is two lines with no security-warning steps', () => {
  for (const [lproj, text] of Object.entries(tables.conclusion)) {
    assert.equal(text.trim().split('\n\n').length, 2, `${lproj} should have two lines`);
    assert.ok(text.includes('Brightdesk'), `${lproj} does not name Brightdesk`);
    assert.ok(text.includes('Applications'), `${lproj} does not name the Applications folder`);
  }
});

test('every welcome translation is three lines and names Brightdesk', () => {
  for (const [lproj, text] of Object.entries(tables.welcome)) {
    assert.equal(text.trim().split('\n\n').length, 3, `${lproj} should have three lines`);
    assert.ok(text.includes('Brightdesk'), `${lproj} does not name Brightdesk`);
  }
});

test('no screen in any language gives security-warning steps or an unknown placeholder', () => {
  for (const [element, table] of Object.entries(tables)) {
    for (const [lproj, text] of Object.entries(table)) {
      assert.doesNotMatch(text, /open anyway|run anyway|privacy (?:&|and) security/i, `${element} ${lproj}`);
      assert.doesNotMatch(text, /\{(?!product\})[^}]*\}/, `${element} ${lproj} has an unknown {placeholder}`);
    }
  }
});

test('each screen points at its translated file by name', () => {
  const xml =
    '<installer-gui-script>\n    <welcome file="/b/installer/mac-welcome.txt"/>\n' +
    '    <conclusion file="/b/installer/mac-conclusion.txt"/>\n</installer-gui-script>';
  const welcome = languages.rewriteDistribution(xml, 'welcome', 'welcome.txt');
  assert.equal(welcome.previous, '/b/installer/mac-welcome.txt');
  assert.match(welcome.xml, /<welcome file="welcome\.txt"\/>/);
  assert.match(welcome.xml, /<conclusion file="\/b\/installer\/mac-conclusion\.txt"\/>/);
  const both = languages.rewriteDistribution(welcome.xml, 'conclusion', 'conclusion.txt');
  assert.match(both.xml, /<conclusion file="conclusion\.txt"\/>/);
  assert.doesNotMatch(both.xml, /mac-(welcome|conclusion)/);
  assert.throws(() => languages.rewriteDistribution('<installer-gui-script/>', 'welcome', 'welcome.txt'), /no welcome screen/);
});

test('an unpacked installer gets both screens per language and no single English copies', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-pkg-test-'));
  try {
    fs.writeFileSync(
      path.join(dir, 'Distribution'),
      '<installer-gui-script>\n    <welcome file="mac-welcome.txt"/>\n' +
        '    <license file="terms.rtf"/>\n    <conclusion file="mac-conclusion.txt"/>\n</installer-gui-script>'
    );
    fs.mkdirSync(path.join(dir, 'Resources'));
    fs.writeFileSync(path.join(dir, 'Resources', 'mac-welcome.txt'), 'English only');
    fs.writeFileSync(path.join(dir, 'Resources', 'mac-conclusion.txt'), 'English only');
    fs.writeFileSync(path.join(dir, 'Resources', 'terms.rtf'), 'Terms');
    const written = languages.localiseExpandedPkg(dir, 'Brightdesk Test', tables);
    assert.deepEqual(written.welcome, Object.keys(tables.welcome).sort());
    assert.deepEqual(written.conclusion, Object.keys(tables.conclusion).sort());
    const res = path.join(dir, 'Resources');
    assert.equal(fs.existsSync(path.join(res, 'mac-welcome.txt')), false);
    assert.equal(fs.existsSync(path.join(res, 'mac-conclusion.txt')), false);
    assert.equal(fs.readFileSync(path.join(res, 'terms.rtf'), 'utf8'), 'Terms');
    const frWelcome = fs.readFileSync(path.join(res, 'fr.lproj', 'welcome.txt'), 'utf8');
    assert.equal(frWelcome, languages.endScreenFor(tables.welcome.fr, 'Brightdesk Test'));
    const frEnd = fs.readFileSync(path.join(res, 'fr.lproj', 'conclusion.txt'), 'utf8');
    assert.equal(frEnd, languages.endScreenFor(tables.conclusion.fr, 'Brightdesk Test'));
    assert.equal(languages.endScreenFor('Open {product} now', 'Brightdesk Test'), 'Open Brightdesk Test now');
    const xml = fs.readFileSync(path.join(dir, 'Distribution'), 'utf8');
    assert.match(xml, /<welcome file="welcome\.txt"/);
    assert.match(xml, /<conclusion file="conclusion\.txt"/);
    assert.match(xml, /<license file="terms\.rtf"/);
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
