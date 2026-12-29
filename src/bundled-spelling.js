'use strict';

// The English word lists for the spelling checker on Windows and Linux. They come with Notes, so nothing is
// downloaded. macOS uses its own checker. The files are the ones Electron publishes for its checker.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { files } = require('./spelling/files.json');

const SPELLING_LANGUAGES = Object.freeze(['en-AU', 'en-CA', 'en-GB', 'en-US']);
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
// the United States and "colour" in Australia.
function spellingLanguageFor(proofingCode, computerLanguages = []) {
  if (!/^en\b/i.test(proofingCode)) return SPELLING_LANGUAGES.includes(proofingCode) ? proofingCode : null;
  const english = computerLanguages.find(code => /^en-/i.test(code));
  if (!english) return SPELLING_LANGUAGES.includes(proofingCode) ? proofingCode : 'en-AU';
  const known = SPELLING_LANGUAGES.find(code => english.toLowerCase().startsWith(code.toLowerCase()));
  return known || (/^en-NZ/i.test(english) ? 'en-AU' : 'en-GB');
}
// A right click in a text box opens the menu of src/spelling-menu.js.
function connectSpellingMenu({ ipcMain, contents, senderIsMain }) {
  contents.on(
    "context-menu",
    (_event, { isEditable, x, y, misspelledWord, dictionarySuggestions }) => {
      if (isEditable)
        contents.send("spelling:menu", {
          x,
          y,
          fixes: misspelledWord
            ? (dictionarySuggestions || []).slice(0, 5)
            : [],
        });
    },
  );
  ipcMain.removeHandler("spelling:use");
  ipcMain.handle("spelling:use", (event, choice) => {
    if (!senderIsMain(event)) throw new Error("Invalid sender.");
    if (typeof choice?.word === "string" && choice.word.length <= 200)
      event.sender.replaceMisspelling(choice.word);
    else if (["cut", "copy", "paste"].includes(choice?.action))
      event.sender[choice.action]();
  });
}

// On macOS, Electron does not start the checker by itself: no word is ever marked. Turning it off and on again
// once the window is there starts it (seen with Electron 35 to 45 on macOS 15).
function wakeMacSpelling(contents, { platform = process.platform, later = setTimeout } = {}) {
  if (platform !== 'darwin') return;
  contents.on('did-finish-load', () => {
    contents.session.setSpellCheckerEnabled(false);
    later(() => { if (!contents.isDestroyed()) contents.session.setSpellCheckerEnabled(true); }, 1000);
  });
}

// Tells the checker which language to use, and gives that language, or null when it has no word list.
function chooseSpellingLanguage({
  session,
  proofingCode,
  computerLanguages,
  platform = process.platform,
}) {
  const own = spellingLanguageFor(proofingCode, computerLanguages);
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
  SPELLING_LANGUAGES,
  chooseSpellingLanguage,
  connectSpellingMenu,
  placeDictionaries,
  spellingLanguageFor,
  wakeMacSpelling,
};
