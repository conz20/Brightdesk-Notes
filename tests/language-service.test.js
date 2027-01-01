const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BUILTIN_LANGUAGES, BASE_TRANSLATION_KEYS, NOTES_TRANSLATION_KEYS, validateLanguagePack, getBuiltinLanguage } = require('../src/language-service');

test('language catalogue contains English plus additional installable languages', () => {
  assert.deepEqual(BUILTIN_LANGUAGES.map(language => language.code), ['en-AU', 'en-US', 'en-GB', 'en-CA', 'en-NZ', 'en-IE', 'en-ZA', 'en-IN', 'en-SG', 'fr-FR', 'de-DE', 'es-ES', 'ar-SA', 'zh-CN', 'zh-TW', 'hi-IN', 'id-ID', 'it-IT', 'ja-JP', 'ko-KR', 'pt-BR', 'ru-RU', 'tr-TR', 'vi-VN', 'nl-NL', 'pl-PL', 'uk-UA', 'sv-SE', 'el-GR', 'cs-CZ', 'th-TH', 'bn-BD', 'ms-MY', 'fil-PH', 'ur-PK', 'ta-IN', 'fa-IR', 'he-IL', 'sw-KE', 'am-ET', 'ha-NG', 'yo-NG', 'pa-IN', 'mr-IN', 'te-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'ro-RO', 'hu-HU', 'da-DK', 'fi-FI', 'nb-NO', 'sk-SK', 'my-MM', 'km-KH', 'ne-NP', 'si-LK', 'zu-ZA', 'ig-NG']);
  assert.equal(getBuiltinLanguage('en-AU').isDefault, true);
  assert.equal(getBuiltinLanguage('fr-FR').proofingCode, 'fr');
  assert.equal(getBuiltinLanguage('../fr-FR'), null);
});

test('bundled language packs validate and include the core display labels', () => {
  for (const language of BUILTIN_LANGUAGES) {
    const file = path.join(__dirname, '..', 'src', 'languages', language.file);
    const pack = validateLanguagePack(JSON.parse(fs.readFileSync(file, 'utf8')));
    assert.equal(pack.code, language.code);
    assert.ok(pack.translations['language.title']);
    assert.ok(pack.translations['sidebar.languages']);
    // The first four languages also have the words of screens that Notes never shows.
    const keys = (language.code.startsWith('en-') || ['fr-FR', 'de-DE', 'es-ES'].includes(language.code)) ? BASE_TRANSLATION_KEYS : NOTES_TRANSLATION_KEYS;
    assert.ok(keys.length >= 60);
    assert.deepEqual(keys.filter(key => typeof pack.translations[key] !== 'string'), []);
  }
});

test('invalid language packs are rejected safely', () => {
  assert.throws(() => validateLanguagePack({ code: '../bad', name: 'Bad', nativeName: 'Bad', translations: {} }), /code is invalid/);
  assert.throws(() => validateLanguagePack({ code: 'fr-FR', name: 'French', nativeName: 'Français', translations: {} }), /between 10 and 1,000/);
  const badTranslations = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [`key${index}`, 'valid']));
  badTranslations.key9 = 123;
  assert.throws(() => validateLanguagePack({ code: 'fr-FR', name: 'French', nativeName: 'Français', translations: badTranslations }), /invalid translation entry/);
});
