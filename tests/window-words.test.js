'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { BUILTIN_LANGUAGES, NOTES_TRANSLATION_KEYS, validateWindowWords } = require('../src/language-service');

const src = path.join(__dirname, '..', 'src');
const read = (...parts) => fs.readFileSync(path.join(src, ...parts), 'utf8');
const wordsOf = code => validateWindowWords(JSON.parse(read('window-words', `${code}.json`)));
const translated = BUILTIN_LANGUAGES.filter(language => !language.code.startsWith('en-'));
const blanks = text => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();

function translatorFor(code) {
  const window = {};
  vm.runInNewContext(read('window-words.js'), { window, document: {}, WeakMap, Set });
  return window.BrightdeskWindowWords.makeTranslator(wordsOf(code));
}

test('every language has every word of the window, with the same blanks', () => {
  const expected = Object.keys(wordsOf('fr-FR')).sort();
  assert.ok(expected.length > 300);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(Object.keys(words).sort(), expected, code);
    for (const [english, shown] of Object.entries(words)) assert.deepEqual(blanks(shown), blanks(english), `${code}: ${english}`);
  }
  assert.deepEqual(fs.readdirSync(path.join(src, 'window-words')).filter(file => !file.startsWith('en-')).sort(), translated.map(language => language.file).sort());
});

test('the newer languages have every word of the language page', () => {
  for (const { code, file } of translated) {
    const { translations, direction } = JSON.parse(read('languages', file));
    // Sheets shows the English word, translated by the window, for the two the first languages lack.
    if (!['fr-FR', 'de-DE', 'es-ES'].includes(code)) assert.deepEqual(NOTES_TRANSLATION_KEYS.filter(key => !translations[key]?.trim()), [], code);
    assert.equal(direction, ['ar-SA', 'ur-PK', 'fa-IR', 'he-IL'].includes(code) ? 'rtl' : 'ltr');
  }
});

test('slide numbers and shortcuts are kept when a word is translated', () => {
  const say = translatorFor('de-DE');
  assert.equal(say('3 pages'), '3 Seiten');
  assert.equal(say('Bold (Ctrl+B)'), 'Fett (Ctrl+B)');
});

test('messages are translated, and names in them stay as they were written', () => {
  const say = translatorFor('de-DE');
  assert.equal(say('Password changed'), 'Kennwort geändert');
  assert.equal(say('3 pages are now in Recipes'), '3 Seiten sind jetzt in Recipes');
  assert.equal(say('Moved “Ideas” to “Work”.'), '„Ideas“ nach „Work“ verschoben.');
  assert.equal(say('Writing it out, 40%'), 'Wird ausgeschrieben, 40 %');
  assert.equal(say('Nothing to undo'), 'Nichts rückgängig zu machen');
  assert.equal(say('Downloading update: 42%'), 'Update wird heruntergeladen: 42 %');
});

test('the computer’s own small windows ask in the chosen language', () => {
  const asked = [];
  const window = { confirm: message => { asked.push(message); return true; } };
  const document = { querySelectorAll: () => [], body: {} };
  class MutationObserver { observe() {} disconnect() {} }
  vm.runInNewContext(read('window-words.js'), { window, document, WeakMap, Set, MutationObserver });
  const question = 'Delete the notebook “Home”? You can restore it from the recycle bin.';
  assert.equal(window.confirm(question), true);
  window.BrightdeskWindowWords.setWords(wordsOf('ja-JP'));
  window.confirm(question);
  window.BrightdeskWindowWords.setWords({});
  window.confirm(question);
  assert.deepEqual(asked, [question, 'ノートブック「Home」を削除しますか? ごみ箱から復元できます。', question]);
});

test('words that are not from the window stay as they are', () => {
  const say = translatorFor('de-DE');
  for (const own of ['Holiday plans', 'Page of the week', 'constructor', 'toString']) assert.equal(say(own), own);
});

test('names of notebooks, sections and pages are never translated, except in the ribbon', () => {
  assert.match(read('window-words.js'), /if \(ownWords\.has\(node\.data\.trim\(\)\) && !parent\.closest\('#ribbon-tabs, #toolbar'\)\) return;/);
  assert.match(read('app.js'), /english\[key\]\]\)\), wordsInNotebooks\);/);
  assert.match(read('app.js'), /walk\(getNotesWorkspace\(\)\.notebooks\);/);
});

test('shortcuts do not depend on the language that is shown', () => {
  assert.match(read('frame', 'shortcuts.js'), /const captionOf = button => englishOf\(/);
});

test('the hint in an empty note is shown in the chosen language', () => {
  assert.match(read('window-words.js'), /editor\.dataset\.placeholder = translate\(editor\.dataset\.englishPlaceholder\);/);
  const hint = read('index.html').match(/data-placeholder="([^"]+)"/)[1];
  for (const { code } of translated) assert.ok(wordsOf(code)[hint], `${code}: ${hint}`);
});

test('every tip written in the Notes window has a word in every language', () => {
  assert.equal(translatorFor('de-DE')('Stop reading'), 'Vorlesen beenden');
  // Ready-made content and stored names are not window words.
  const otherFiles = new Set(['notes-page-templates.js']);
  const notWords = new Set([]);
  const tips = new Set();
  for (const file of fs.readdirSync(src).filter(name => /^notes-/.test(name) && name.endsWith('.js') && !otherFiles.has(name))) {
    for (const match of read(file).matchAll(/\b(?:hint|title|tip):\s*'((?:[^'\\]|\\.)+)'/g)) {
      const text = match[1].replace(/\\'/g, "'").replace(/ \((?:Ctrl|Alt|Shift|F\d)[^)]*\)$/, '');
      if (/[a-z]/.test(text) && !notWords.has(text)) tips.add(text);
    }
  }
  assert.ok(tips.size > 10, `only ${tips.size} tips found`);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual([...tips].filter(tip => !Object.hasOwn(words, tip)), [], code);
  }
});

test('the start page and every template are shown in every language', () => {
  const { items } = require('../src/notes-ready-pages.js');
  const shown = ['Start new', 'Start from nothing', 'Templates', 'More templates', 'Search for templates', 'What is inside', 'Create'];
  for (const item of items) shown.push(item.name, item.group, item.about, ...(item.inside || []));
  assert.ok(items.length > 5, `only ${items.length} templates`);
  for (const language of translated) {
    const words = wordsOf(language.code);
    for (const english of shown) if (english) assert.ok(words[english], `${language.code}: no word for ${english}`);
  }
  assert.equal(translatorFor('de-DE')('Cornell notes'), 'Cornell-Notizen');
});

test('the Print page and the File pages are shown in every language', () => {
  const shown = new Set([
    // Wording that is put together while the program runs.
    'Print all pages',
    'Print the page in the preview',
    'Type the page numbers',
    'Only print odd pages',
    'Only print even pages',
    '{count} page per sheet',
    '{count} pages per sheet',
    'of {count}',
    'Top and bottom {number} cm, sides {number2} cm',
    'Show the Home page when {name} starts'
  ]);
  const settings = /frame\.start\(\{[\s\S]*?facts:/.exec(read('notes-window.js'))[0];
  const sources = [
    settings,
    ...[
      ['vendor', 'brightdesk-printing', 'desktop', 'print-page.js'],
      ['vendor', 'brightdesk-printing', 'desktop', 'print-settings.js'],
      ['frame', 'file-area.js']
    ].map(file => read(...file))
  ];
  for (const source of sources) {
    for (const [, literal] of source.matchAll(/(?:\b(?:caption|about|action|note|title|placeholder|label):|\w+: \[|\b(?:say|box|setAttribute\('aria-label',|setAttribute\('title',)\(?)\s*'((?:[^'\\]|\\.)+)'/g)) {
      const words = literal.replace(/\\'/g, "'");
      if (/^[A-Z].*[a-z]{2}/.test(words)) shown.add(words);
    }
  }
  for (const [, caption, note] of settings.matchAll(/\['([^']+)', '([^']+)', 'notes-/g)) shown.add(caption).add(note);
  assert.ok(shown.has('Copy for OneNote'));
  // These papers have the same name everywhere.
  for (const paper of ['Letter', 'Legal', 'Tabloid']) shown.delete(paper);
  assert.ok(shown.size > 60, `only ${shown.size} phrases found`);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(
      [...shown].filter(english => !Object.hasOwn(words, english)),
      [],
      code
    );
  }
  const say = translatorFor('de-DE');
  assert.equal(say('1 page per sheet'), '1 Seite pro Blatt');
  assert.equal(say('21 cm x 29.7 cm'), '21 × 29.7 cm');
  assert.equal(say('Pages per sheet: 4 pages per sheet'), 'Seiten pro Blatt: 4 Seiten pro Blatt');
  assert.equal(say('Show the Home page when Brightdesk Notes starts'), 'Startseite anzeigen, wenn Brightdesk Notes gestartet wird');
});

test('the Fonts window is shown in every language, and names of fonts stay as they are', () => {
  const ui = ['font-menu.mjs', 'font-preview.mjs', 'font-picker.mjs', 'shared.mjs'].map(file => read('vendor', 'brightdesk-type-preview', 'ui', file)).join('\n');
  const shown = new Set(['All fonts', 'Online fonts', 'Installed', 'In all programs on this computer', 'All categories', 'Any language', 'Sans Serif', 'Serif', 'Display', 'Handwriting', 'Monospace', 'Other', 'System Fonts', 'No fonts match these choices.']);
  for (const [, words] of ui.matchAll(/(?:\btext:|placeholder:|'aria-label':|\bbutton\(|\brow\(|title: onDownload \?|label:) '([A-Z][^']+)'/g)) shown.add(words);
  for (const [, words] of ui.matchAll(/(?:\w{4}|MONO|SOFT|WONK): '([A-Z][a-z]+(?: size)?)'/g)) shown.add(words);
  assert.ok(shown.size > 40, `only ${shown.size} phrases found`);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(
      [...shown].filter(english => !Object.hasOwn(words, english)),
      [],
      code
    );
  }
  const source = read('window-words.js');
  for (const own of ['.bd-list-name', '.bd-title', '.bd-specimen', '.bd-controls option', '.bd-style-row h3', '.bd-compare-row h3']) assert.ok(source.includes(own), own);
  const say = translatorFor('de-DE');
  assert.equal(say('Sans Serif · 18 styles'), 'Serifenlos · 18 Schnitte');
  assert.equal(say('Online · Handwriting'), 'Online · Handschrift');
  assert.equal(say('2,153 fonts'), '2,153 Schriftarten');
  assert.equal(say('Sunrise, Online'), 'Sunrise, online');
  assert.equal(say('Downloading Inter Tight… 40%'), 'Inter Tight wird heruntergeladen … 40 %');
});

test('the font list and the size list are found in every language', () => {
  const [, fonts, sizes] = /data-font-menus="([^"]+)" data-size-menus="([^"]+)"/.exec(read('index.html'));
  // A label is translated, so a menu that is looked for by its label is only found in English.
  assert.doesNotMatch(fonts + sizes, /aria-label|title/);
  assert.match(fonts, /select\[data-font-menu='font'\]/);
  assert.match(sizes, /select\[data-font-menu='size'\]/);
  const ribbon = read('notes-window.js');
  assert.match(ribbon, /font\.dataset\.fontMenu = 'font';/);
  assert.match(ribbon, /size\.dataset\.fontMenu = 'size';/);
  // The two boxes also follow the cursor, in every language.
  assert.doesNotMatch(ribbon, /select\[aria-label/);
});

test('Immersive Reader is shown in every language', () => {
  const shown = ['Wide spacing', 'Syllables', 'Colours', 'Like the window', 'Pale blue', 'Pale green', 'Line focus', 'One line', '{count} lines', 'Previous sentence', 'Next sentence', 'Play', 'Pause', 'Speed'];
  const reader = read('notes-reader-window.js');
  for (const english of shown.filter(words => !words.includes('{'))) assert.ok(reader.includes(`'${english}'`), english);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(shown.filter(english => !Object.hasOwn(words, english)), [], code);
  }
});

test('in Arabic, words start next to their icon', () => {
  assert.match(read('notes-window.css'), /\[dir="rtl"\] :is\(\.bd-file-row, \.bd-print-box[^}]*text-align: right/);
});

test('the words of a page stay as they are in Immersive Reader, file previews and search results', () => {
  const words = read('window-words.js');
  // The page in the reader is the person's own, even when it says only "Done".
  for (const [place, file] of [['notes-reader-stage', 'notes-reader-window.js'], ['notes-attachment-preview-text', 'app.js'], ['notes-search-summary', 'app.js']]) {
    assert.ok(words.includes(`.${place}`), place);
    assert.ok(read(file).includes(`'${place}'`), place);
  }
});

test('menus, panels and short template lines found by the deeper German check are shown in every language', () => {
  const shown = ["Save this page as a file…"];
  for (const language of translated) {
    const words = wordsOf(language.code);
    for (const english of shown) assert.ok(words[english], `${language.code}: no word for ${english}`);
  }
});

test('the page tools, Table tools and Find on page are shown in every language', () => {
  const shown = new Set(['Table tools', 'Rows and columns', 'Cells', 'Find on page', 'No matches', '{count} of {count2}', 'Whole year', 'Lock page', 'Unlock page', 'Ruler', 'Draw along the edge of the ruler for a straight line', 'Rotate', 'Select page', 'Move page to section', '{count} pages', '{count} pages are now in {name}', 'Linked notes', 'Link each paragraph you write to what you are reading', 'Source', 'Start', 'Stop', 'Enter a web address or a link to a page', 'Link notes to sound', 'What you write while recording gets a time you can click to hear that moment', 'The recording is no longer on this page', 'Close', 'Ribbon commands', 'Choose which commands the ribbon shows', 'Show all commands', 'Columns', 'One column', 'Two columns', 'Three columns', 'Thesaurus', 'Find English words with a similar meaning', 'Opposites', 'Live captions', 'Shows what is said near this computer as text, without the internet', 'Put on page', 'Getting ready…', 'Live captions could not start', 'Listening…', 'Stays on this computer', 'Text size', 'Page in new window', 'Opens this page in a small window of its own. Changes show in both windows', 'Keep on top', 'Close another page window first', 'Light or dark', 'Match my computer', 'Ink to equation', 'Turn handwriting into an equation']);
  for (const file of ['notes-page-tools-window.js', 'notes-table-tools.js', 'notes-find-window.js', 'notes-ruler-window.js', 'notes-pick-window.js', 'notes-linked-window.js', 'notes-moments-window.js', 'notes-ribbon-window.js', 'notes-thesaurus-window.js', 'notes-page-window.js']) {
    // Captions, titles, messages, and the names in the lists of tools.
    for (const [, words] of read(file).matchAll(/(?:\b(?:caption|title|text|placeholder|action): |\b(?:say|add|ask|menu|tool|large)\((?:\w+, )?(?:'\w+', )?|\['(?:[a-zA-Z]+|.)', )'([A-Z][^'\\n]*[a-z][^'\\n]*)'/g)) shown.add(words);
  }
  for (const [, words] of read('notes-section-tabs.js').matchAll(/caption: '([^']+)', pick: commands\.(?:duplicate|copyPage|makeSubpage|raisePage|sectionTemplate)/g)) shown.add(words);
  assert.ok(shown.size > 45, `only ${shown.size} phrases found`);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual([...shown].filter(english => !Object.hasOwn(words, english)), [], code);
  }
  const say = translatorFor('de-DE');
  assert.equal(say('3 of 12'), '3 von 12');
  assert.equal(say('Row below'), 'Zeile darunter');
});
