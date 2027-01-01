'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const detection = require('../src/language-detection');
const { readComputerLanguages, languageCatalogue } = require('../src/computer-language');
const catalogueFile = require('../src/language-catalogue.json');
const { BUILTIN_LANGUAGES } = require('../src/language-service');

const src = path.join(__dirname, '..', 'src');
const read = name => fs.readFileSync(path.join(src, name), 'utf8');
const catalogue = languageCatalogue();
const menus = BUILTIN_LANGUAGES.map(language => language.code);
// The dictionaries a computer might have, and the dictation languages Brightdesk Voice offers.
const dictionaries = ['de', 'en', 'en-AU', 'en-GB', 'en-ZA', 'cy', 'es', 'es-MX', 'fr', 'pt', 'pt-PT', 'sr', 'sr-Latn', 'nb', 'nn'];
const dictation = ['en', 'de', 'es', 'fr', 'ja', 'zh'];
const fonts = [
  { family: 'Inter', scripts: ['Latin', 'Latin Extended', 'Cyrillic'], status: 'ready' },
  { family: 'Noto Sans Thai', scripts: ['Thai', 'Latin'], status: 'download-required' },
  { family: 'Sarabun', scripts: ['Thai', 'Latin'], status: 'ready' },
  { family: 'Noto Sans Ethiopic', scripts: ['Ethiopic'], status: 'download-required' },
  { family: 'Abyssinica', scripts: ['Ethiopic'], status: 'download-required' }
];
const detect = (systemLanguages, region = '', extra = {}) => detection.detectLanguageChoices({
  systemLanguages, region, catalogue, menuLanguages: menus, spellingLanguages: dictionaries, dictationLanguages: dictation, fontFamilies: fonts, ...extra
});

function memoryStorage() {
  const kept = new Map();
  return { getItem: key => (kept.has(key) ? kept.get(key) : null), setItem: (key, value) => kept.set(key, String(value)), removeItem: key => kept.delete(key) };
}

test('language tags from any computer are read in one shape', () => {
  assert.equal(detection.normaliseTag('en_GB.UTF-8'), 'en-GB');
  assert.equal(detection.normaliseTag('zh-hant-tw'), 'zh-Hant-TW');
  assert.equal(detection.normaliseTag('es-419'), 'es-419');
  assert.equal(detection.normaliseTag('iw-IL'), 'he-IL');
  assert.equal(detection.normaliseTag('no'), 'nb');
  assert.equal(detection.normaliseTag('C'), null);
  assert.equal(detection.normaliseTag('POSIX'), null);
  assert.equal(detection.normaliseTag('<script>'), null);
  assert.equal(detection.normaliseRegion('gb'), 'GB');
  assert.equal(detection.normaliseRegion('Britain'), '');
});

test('a German computer gets German menus, spelling and dictation', () => {
  const found = detect(['de-DE', 'en-US'], 'DE');
  assert.deepEqual(found.menu, { code: 'de-DE', fallback: false });
  assert.deepEqual(found.spelling, { code: 'de', available: true });
  assert.deepEqual(found.dictation, { code: 'de', available: true });
  assert.equal(found.language, 'de-DE');
  assert.deepEqual(found.font, { writingSystems: ['Latin'], family: null, suggestion: null });
});

test('the region decides the kind of English, Portuguese and Spanish when the language does not', () => {
  assert.equal(detect(['en'], 'GB').spelling.code, 'en-GB');
  assert.equal(detect(['en'], 'AU').spelling.code, 'en-AU');
  assert.equal(detect(['en'], 'AU').menu.code, 'en-AU');
  assert.deepEqual(detect(['en-SG'], 'SG').menu, { code: 'en-SG', fallback: false }, 'a computer in Singapore opens in its own English');
  assert.equal(detect(['en-US'], 'GB').spelling.code, 'en', 'a language with its own place keeps it');
  assert.equal(detect(['pt'], 'PT').spelling.code, 'pt-PT');
  assert.equal(detect(['pt'], 'BR').spelling.code, 'pt');
  assert.equal(detect(['pt-PT']).language, 'pt-PT');
  assert.equal(detect(['pt'], 'BR').menu.code, 'pt-BR');
  assert.equal(detect(['es'], 'MX').spelling.code, 'es-MX');
  assert.equal(detect(['es'], 'AR').language, 'es-419');
  assert.equal(detect(['es'], 'ES').language, 'es-ES');
});

test('Chinese and Serbian follow the way they are written', () => {
  assert.equal(detect(['zh-Hant-HK']).menu.code, 'zh-TW');
  assert.equal(detect(['zh'], 'TW').menu.code, 'zh-TW');
  assert.equal(detect(['zh-CN']).menu.code, 'zh-CN');
  assert.equal(detect(['zh'], 'SG').menu.code, 'zh-CN');
  assert.equal(detect(['zh-HK']).dictation.code, 'zh');
  assert.equal(detect(['sr-Latn-RS']).spelling.code, 'sr-Latn');
  assert.equal(detect(['sr-RS']).spelling.code, 'sr');
  assert.equal(detect(['sr-Latn']).language, 'sr-Latn-RS');
});

test('a language without menus falls back to English but still gets spelling', () => {
  const found = detect(['cy-GB'], 'GB');
  assert.equal(found.language, 'cy-GB');
  assert.deepEqual(found.menu, { code: 'en-AU', fallback: true });
  assert.deepEqual(found.spelling, { code: 'cy', available: true });
  assert.deepEqual(found.dictation, { code: 'en', available: false });
});

test('only the computer\'s first language counts, even where Brightdesk knows a later one better', () => {
  const found = detect(['nn-NO', 'en-GB']);
  assert.equal(found.spelling.code, 'nn');
  assert.deepEqual(found.menu, { code: 'en-AU', fallback: true }, 'no Norwegian menus yet, so English');
  assert.equal(detect(['ja-JP', 'de-DE']).menu.code, 'ja-JP');
  // A second language does not stand in for the first: German dictation is offered, Welsh is not.
  assert.deepEqual(detect(['cy-GB', 'de-DE']).dictation, { code: 'en', available: false });
  assert.deepEqual(detect(['C', 'de-DE']).menu, { code: 'de-DE', fallback: false }, 'something that is not a language is skipped');
});

test('a font is chosen only from fonts already on the computer; one that needs a download is only suggested', () => {
  const thai = detect(['th-TH'], 'TH');
  assert.deepEqual(thai.font, { writingSystems: ['Thai'], family: 'Sarabun', suggestion: null });
  const amharic = detect(['am-ET']);
  assert.equal(amharic.font.family, null);
  assert.equal(amharic.font.suggestion, 'Noto Sans Ethiopic', 'Noto families are suggested first');
  assert.equal(detection.applyDetected(amharic, {}).font, undefined, 'nothing is downloaded or set');
  assert.deepEqual(detect(['fr-FR']).font, { writingSystems: ['Latin'], family: null, suggestion: null }, 'Latin keeps the usual font');
});

test('an unknown or missing computer language changes nothing but the English menus', () => {
  const found = detect([], '');
  assert.equal(found.language, null);
  assert.deepEqual(found.menu, { code: 'en-AU', fallback: true });
  assert.equal(found.spelling.available, false);
  assert.deepEqual(detection.applyDetected(found, {}), { menu: 'en-AU' });
  assert.equal(detect(['xx-YY']).language, null);
});

test('settings the person chose are never changed by detection', () => {
  const found = detect(['de-DE'], 'DE', { fontFamilies: [{ family: 'Inter', scripts: ['Latin'], status: 'ready' }] });
  assert.deepEqual(detection.applyDetected(found, {}), { menu: 'de-DE', spelling: 'de', dictation: 'de' });
  assert.deepEqual(detection.applyDetected(found, { menu: true, dictation: true }), { spelling: 'de' });
  assert.deepEqual(detection.applyDetected(found, { menu: true, spelling: true, dictation: true, font: true }), {});
});

test('the person\'s choices are remembered, and detection runs once until they ask again', () => {
  const storage = memoryStorage();
  assert.deepEqual(detection.readChosen(storage), { menu: false, spelling: false, dictation: false, font: false });
  assert.equal(detection.needsDetection(storage), true);
  detection.markDetected(storage, { language: 'de-DE' });
  assert.equal(detection.needsDetection(storage), false);
  detection.markChosen(storage, 'spelling');
  detection.markChosen(storage, 'font');
  assert.deepEqual(detection.readChosen(storage), { menu: false, spelling: true, dictation: false, font: true });
  assert.throws(() => detection.markChosen(storage, 'colour'));
  detection.followComputerAgain(storage);
  assert.equal(detection.needsDetection(storage), true);
  assert.deepEqual(detection.readChosen(storage), { menu: false, spelling: false, dictation: false, font: false });
  storage.setItem(detection.CHOSEN_KEY, '{broken');
  assert.deepEqual(detection.readChosen(storage), { menu: false, spelling: false, dictation: false, font: false });
});

test('the computer\'s languages and region are read only from the computer', () => {
  const asked = [];
  const app = {
    getPreferredSystemLanguages: () => { asked.push('languages'); return ['en-GB', 'fr_FR', 'bad tag!']; },
    getSystemLocale: () => { asked.push('system'); return 'en-GB'; },
    getLocale: () => { asked.push('locale'); return 'en-US'; },
    getLocaleCountryCode: () => { asked.push('region'); return 'gb'; }
  };
  assert.deepEqual(readComputerLanguages(app), { languages: ['en-GB', 'fr-FR', 'en-US'], region: 'GB' });
  assert.deepEqual(asked.sort(), ['languages', 'locale', 'region', 'system']);
  // A computer that will not say still opens.
  const broken = { getPreferredSystemLanguages: () => { throw new Error('no'); } };
  assert.deepEqual(readComputerLanguages(broken), { languages: [], region: '' });
});

test('detection never uses the network', () => {
  for (const name of ['language-detection.js', 'computer-language.js']) {
    const code = read(name);
    assert.doesNotMatch(code, /\bfetch\s*\(|XMLHttpRequest|WebSocket|require\(['"](?:node:)?(?:https?|net|dns|tls|dgram)['"]\)|\bnet\.request\b|https?:\/\//, name);
  }
});

test('the catalogue has every Microsoft 365 language and every Google display language', () => {
  const tags = new Set(catalogueFile.languages.map(language => language.tag));
  const microsoft = ['af-ZA', 'sq-AL', 'ar-SA', 'hy-AM', 'as-IN', 'az-Latn-AZ', 'bn-BD', 'bn-IN', 'eu-ES', 'bs-Latn-BA', 'bg-BG', 'ca-ES', 'ca-ES-valencia', 'zh-CN', 'zh-TW', 'hr-HR', 'cs-CZ', 'da-DK', 'nl-NL', 'en-US', 'en-GB', 'et-EE', 'fi-FI', 'fr-FR', 'fr-CA', 'gl-ES', 'ka-GE', 'de-DE', 'el-GR', 'gu-IN', 'ha-Latn-NG', 'he-IL', 'hi-IN', 'hu-HU', 'is-IS', 'ig-NG', 'id-ID', 'ga-IE', 'xh-ZA', 'zu-ZA', 'it-IT', 'ja-JP', 'kn-IN', 'kk-KZ', 'rw-RW', 'sw-KE', 'kok-IN', 'ko-KR', 'ky-KG', 'lv-LV', 'lt-LT', 'lb-LU', 'mk-MK', 'ms-MY', 'ml-IN', 'mt-MT', 'mi-NZ', 'mr-IN', 'ne-NP', 'nb-NO', 'nn-NO', 'or-IN', 'ps-AF', 'fa-IR', 'pl-PL', 'pt-PT', 'pt-BR', 'pa-IN', 'ro-RO', 'rm-CH', 'ru-RU', 'gd-GB', 'sr-Cyrl-RS', 'sr-Latn-RS', 'sr-Cyrl-BA', 'nso-ZA', 'tn-ZA', 'si-LK', 'sk-SK', 'sl-SI', 'es-ES', 'es-MX', 'sv-SE', 'ta-IN', 'tt-RU', 'te-IN', 'th-TH', 'tr-TR', 'uk-UA', 'ur-PK', 'uz-Latn-UZ', 'vi-VN', 'cy-GB', 'wo-SN', 'yo-NG'];
  assert.equal(microsoft.length, 95);
  assert.deepEqual(microsoft.filter(tag => !tags.has(tag)), []);
  // Google's own language list, by the language each name means.
  const google = ['ca', 'da', 'de', 'et', 'es', 'es-419', 'fil', 'fr', 'ga', 'hr', 'id', 'it', 'lv', 'lt', 'hu', 'mt', 'ms', 'nl', 'nb', 'pl', 'pt-PT', 'pt-BR', 'ro', 'sk', 'sl', 'fi', 'sv', 'vi', 'tr', 'is', 'cs', 'el', 'bg', 'ru', 'sr', 'uk', 'he', 'ur', 'ar', 'fa', 'ne', 'mr', 'hi', 'bn', 'ta', 'te', 'si', 'th', 'lo', 'ka', 'zh-CN', 'zh-TW', 'ja', 'ko', 'en', 'en-GB'];
  assert.deepEqual(google.filter(tag => !detection.matchTag([tag], [...tags])), []);
  // Every language Brightdesk already had stays in the list.
  assert.deepEqual(menus.filter(code => !detection.matchTag([code], [...tags])), []);
  assert.equal(tags.size, catalogueFile.languages.length);
});

test('every catalogue language names writing systems the font library knows', async () => {
  const { writingSystemNames } = await import('../src/vendor/brightdesk-fonts/src/writing-systems.mjs');
  const known = new Set(writingSystemNames());
  for (const language of catalogueFile.languages) {
    assert.ok(language.writingSystems.length, language.tag);
    for (const system of language.writingSystems) assert.ok(known.has(system), `${language.tag}: ${system}`);
    assert.equal(language.direction, ['ar', 'he', 'fa', 'ur', 'ps'].includes(language.tag.split('-')[0]) ? 'rtl' : 'ltr', language.tag);
  }
});

test('Notes follows the computer the first time it opens, and the language page keeps the person\'s choices', () => {
  const app = read('app.js');
  const html = read('index.html');
  const main = read('main.js');
  assert.match(html, /<script src="language-detection\.js"><\/script>/);
  assert.match(html, /id="typing-font"/);
  assert.match(html, /id="follow-computer-language"/);
  assert.match(main, /computer: readComputerLanguages\(app\)/);
  assert.match(app, /detection\.needsDetection\(localStorage\)/);
  assert.match(app, /markChosen\(localStorage, 'menu'\)/);
  assert.match(app, /markChosen\(localStorage, 'spelling'\)/);
  assert.match(app, /markChosen\(localStorage, 'font'\)/);
  // Detection waits for the dictionaries and fonts on this computer before it chooses.
  const start = app.indexOf('try { await refreshDictionaries(); }');
  assert.ok(start > 0 && start < app.indexOf('await followComputerLanguage();'));
  assert.doesNotMatch(app.slice(app.indexOf('async function readFontFamilies'), app.indexOf('function languageName')), /download|refresh: true/);
});

test('Chinese, Japanese and Korean get the font made for them, and other scripts a Noto font made for that script', () => {
  const cjk = ['JP', 'KR', 'SC', 'TC'].map(code => ({ family: `Noto Sans ${code}`, scripts: ['Han', 'Hiragana', 'Katakana', 'Traditional Han', ...(code === 'SC' ? ['Simplified Han'] : []), ...(code === 'KR' ? ['Hangul'] : [])], status: 'ready' }));
  const more = [...cjk, { family: 'Noto Sans', scripts: ['Latin', 'Devanagari'], status: 'ready' }, { family: 'Noto Sans Devanagari', scripts: ['Devanagari'], status: 'ready' }, { family: 'Baloo 2', scripts: ['Devanagari'], status: 'ready' }];
  const fontOf = tags => detect(tags, '', { fontFamilies: more }).font.family;
  assert.equal(fontOf(['zh-TW']), 'Noto Sans TC');
  assert.equal(fontOf(['zh-CN']), 'Noto Sans SC');
  assert.equal(fontOf(['ja-JP']), 'Noto Sans JP');
  assert.equal(fontOf(['ko-KR']), 'Noto Sans KR');
  assert.equal(fontOf(['hi-IN']), 'Noto Sans Devanagari');
});

test('the catalogue says honestly which menus exist and that the translations are not yet checked', () => {
  const packs = new Set(BUILTIN_LANGUAGES.map(language => language.code));
  for (const language of catalogueFile.languages) {
    if (language.menus === 'machine-made, not yet checked by a native speaker') assert.ok(packs.has(language.menuPack), language.tag);
    else if (language.menus === 'none yet') assert.equal(detection.matchTag([language.tag], [...packs].filter(code => !code.startsWith('en'))), null, `${language.tag} has menus`);
    else assert.match(language.menus, /English/, language.tag);
  }
  const marked = new Set(catalogueFile.languages.filter(language => language.menuPack).map(language => language.menuPack));
  assert.deepEqual([...packs].filter(code => code !== 'en-AU' && !marked.has(code)), []);
  assert.match(catalogueFile.menuTranslations, /not yet been checked by a native speaker/);
});
