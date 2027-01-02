'use strict';

// The English word lists for the spelling checker on Windows and Linux. They come with Notes, so nothing is
// downloaded. macOS uses its own checker. The files are the ones Electron publishes for its checker.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { MORE_SPELLING_LANGUAGES, placeSpellingList } = require('./more-spelling');
const { correctionsFor } = require('./own-spelling');
const { files } = require('./spelling/files.json');

const ENGLISH_LANGUAGES = Object.freeze(['en-AU', 'en-CA', 'en-GB', 'en-US']);
const SPELLING_LANGUAGES = Object.freeze([...ENGLISH_LANGUAGES, ...MORE_SPELLING_LANGUAGES]);
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function isInPlace(file, hash) {
  try {
    return sha256(fs.readFileSync(file)) === hash;
  } catch {
    return false;
  }
}

// The checker reads word lists from this folder. It has to be done before the first window opens.
function placeDictionaries(userData, warn = console.warn) {
  const folder = path.join(userData, 'Dictionaries');
  for (const [name, hash] of Object.entries(files)) {
    const target = path.join(folder, name);
    if (isInPlace(target, hash)) continue;
    const half = `${target}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(half, fs.readFileSync(path.join(__dirname, 'spelling', name)));
      fs.renameSync(half, target);
    } catch (error) {
      try {
        fs.rmSync(half, { force: true });
      } catch {
        // The folder itself cannot be used.
      }
      warn(`The spelling list ${name} could not be put in place: ${error.message}`);
    }
  }
}

// Notes has one English to choose, so its spelling follows the English of the computer: "color" is right in
// the United States and "colour" in Australia. Chinese and Japanese have no words a list can check, so English words
// in such a text are checked instead.
function spellingLanguageFor(proofingCode, computerLanguages = []) {
  if (!/^(en|ja|zh)\b/i.test(proofingCode)) return SPELLING_LANGUAGES.includes(proofingCode) ? proofingCode : null;
  const english = computerLanguages.find(code => /^en-/i.test(code));
  if (!english) return SPELLING_LANGUAGES.includes(proofingCode) ? proofingCode : 'en-AU';
  const known = ENGLISH_LANGUAGES.find(code => english.toLowerCase().startsWith(code.toLowerCase()));
  return known || (/^en-NZ/i.test(english) ? 'en-AU' : 'en-GB');
}
// A right click in a text box opens the menu of src/spelling-menu.js.
function connectSpellingMenu({ ipcMain, contents, senderIsMain }) {
  contents.on('context-menu', async (_event, params) => {
    if (!params.isEditable) return;
    const corrections = await correctionsFor(params);
    if (!contents.isDestroyed()) contents.send('spelling:menu', { x: params.x, y: params.y, ...corrections });
  });
  ipcMain.removeHandler("spelling:use");
  ipcMain.handle("spelling:use", (event, choice) => {
    if (!senderIsMain(event)) throw new Error("Invalid sender.");
    if (typeof choice?.word === "string" && choice.word.length <= 200)
      event.sender.replaceMisspelling(choice.word);
    else if (["cut", "copy", "paste"].includes(choice?.action))
      event.sender[choice.action]();
  });
}

// Tells the checker which language to use, and gives that language, or null when it has no word list.
function chooseSpellingLanguage({
  session,
  proofingCode,
  computerLanguages,
  userData,
  platform = process.platform,
}) {
  const listed = spellingLanguageFor(proofingCode, computerLanguages);
  // The English lists are in place since the start. Another one is put there now.
  const own = ENGLISH_LANGUAGES.includes(listed) || (listed && placeSpellingList(userData, listed)) ? listed : null;
  // Windows also has word lists of its own. Linux has none, and downloading them is blocked.
  const language =
    own ||
    (platform === "win32" &&
    (session.availableSpellCheckerLanguages || []).includes(proofingCode)
      ? proofingCode
      : null);
  session.setSpellCheckerLanguages(language ? [language] : []);
  return language;
}

module.exports = {
  ENGLISH_LANGUAGES,
  SPELLING_LANGUAGES,
  chooseSpellingLanguage,
  connectSpellingMenu,
  placeDictionaries,
  spellingLanguageFor,
};
