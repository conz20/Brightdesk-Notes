'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { SPELLING_LANGUAGES, chooseSpellingLanguage, placeDictionaries, spellingLanguageFor,
  wakeMacSpelling,
} = require('../src/bundled-spelling');

const source = path.join(__dirname, '..', 'src', 'spelling');
const { files } = require('../src/spelling/files.json');
const sha256 = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

test('the English word lists are the ones that come with Electron, with their licence', () => {
  assert.deepEqual(Object.keys(files).map(name => name.slice(0, 5)).sort(), [...SPELLING_LANGUAGES].sort());
  for (const [name, hash] of Object.entries(files)) assert.equal(sha256(path.join(source, name)), hash, name);
  assert.match(fs.readFileSync(path.join(source, 'README-english-word-lists.txt'), 'utf8'), /SCOWL/);
  assert.match(fs.readFileSync(path.join(source, 'LICENSE-electron-dictionaries.txt'), 'utf8'), /MOZILLA PUBLIC LICENSE/i);
});

test('the word lists are put where the spelling checker looks, and a damaged one is put right', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-spelling-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  placeDictionaries(folder);
  const name = Object.keys(files)[0];
  const placed = path.join(folder, 'Dictionaries', name);
  assert.deepEqual(fs.readdirSync(path.dirname(placed)).sort(), Object.keys(files).sort());
  fs.writeFileSync(placed, 'damaged');
  fs.writeFileSync(path.join(folder, 'Dictionaries', 'Custom Dictionary.txt'), 'Brightdesk');
  placeDictionaries(folder);
  assert.equal(sha256(placed), files[name]);
  assert.equal(fs.readFileSync(path.join(folder, 'Dictionaries', 'Custom Dictionary.txt'), 'utf8'), 'Brightdesk', 'words of the person stay');
});

test('Notes still starts when the word lists cannot be written', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-spelling-')), 'a-file');
  fs.writeFileSync(file, '');
  assert.doesNotThrow(() => placeDictionaries(file, () => {}));
});

test('English follows the English of the computer, and other languages have no word list yet', () => {
  assert.equal(spellingLanguageFor('en-AU', ['en-AU']), 'en-AU');
  assert.equal(spellingLanguageFor('en-AU', ['en-US']), 'en-US');
  assert.equal(spellingLanguageFor('en-AU', ['fr-FR', 'en-CA']), 'en-CA');
  assert.equal(spellingLanguageFor('en-AU', ['en-NZ']), 'en-AU');
  assert.equal(spellingLanguageFor('en-AU', ['en-IE']), 'en-GB');
  assert.equal(spellingLanguageFor('en-AU', ['de-DE']), 'en-AU');
  assert.equal(spellingLanguageFor('en-AU', []), 'en-AU');
  assert.equal(spellingLanguageFor('fr', ['en-US']), null);
});

test('a language without a word list is not checked with the list of another one', () => {
  const choose = (platform, proofingCode) => {
    let set = null;
    const session = { availableSpellCheckerLanguages: ['en-AU', 'fr'], setSpellCheckerLanguages: languages => { set = languages; } };
    return [chooseSpellingLanguage({ session, proofingCode, computerLanguages: ['en-AU'], platform }), set];
  };
  assert.deepEqual(choose('linux', 'en-AU'), ['en-AU', ['en-AU']]);
  assert.deepEqual(choose('linux', 'fr'), [null, []]);
  assert.deepEqual(choose('win32', 'fr'), ['fr', ['fr']]);
  assert.deepEqual(choose('win32', 'am'), [null, []]);
});

test('the spelling checker of macOS is started once the window is there, and only there', () => {
  const look = platform => {
    const done = [];
    let loaded = null;
    const contents = { on: (name, act) => { loaded = [name, act]; }, isDestroyed: () => false, session: { setSpellCheckerEnabled: on => done.push(on) } };
    wakeMacSpelling(contents, { platform, later: act => act() });
    loaded?.[1]();
    return [loaded?.[0], done];
  };
  assert.deepEqual(look('darwin'), ['did-finish-load', [false, true]]);
  assert.deepEqual(look('win32'), [undefined, []]);
  assert.deepEqual(look('linux'), [undefined, []]);
});
