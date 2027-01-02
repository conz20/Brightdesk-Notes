"use strict";

// Spelling for the languages in own-spelling/lists.json, which the built-in checker has no good list for, on Windows
// and Linux.
// The engine is Hunspell, which LibreOffice and Firefox use too. It runs in a thread of its own on this computer, so
// the window never waits for it and nothing is sent anywhere. macOS uses its own checker.
// The window asks through src/preload.js, which marks the words this module calls wrong.
const path = require("node:path");
const { Worker } = require("node:worker_threads");
const { languages } = require("./own-spelling/lists.json");

const OWN_SPELLING_LANGUAGES = Object.freeze(Object.keys(languages));
const MOST_WORDS = 5000;
const LONGEST_WORD = 100;
const isWord = (word) =>
  typeof word === "string" && word.length > 0 && word.length <= LONGEST_WORD;

let worker = null;
let current = null;
let lastId = 0;
const waiting = new Map();

function stopOwnSpelling() {
  const old = worker;
  worker = null;
  current = null;
  for (const { reject } of waiting.values())
    reject(new Error("The spelling checker stopped."));
  waiting.clear();
  return old ? old.terminate() : Promise.resolve();
}

function ask(type, data) {
  if (!worker) {
    const started = new Worker(path.join(__dirname, "own-spelling-worker.js"));
    worker = started;
    // The checker must not keep the program open.
    started.unref();
    started.on("message", ({ id, result, error }) => {
      const asked = waiting.get(id);
      waiting.delete(id);
      if (error) asked?.reject(new Error(error));
      else asked?.resolve(result);
    });
    const failed = () => {
      if (worker === started) void stopOwnSpelling();
    };
    started.on("error", failed);
    started.on("exit", failed);
  }
  return new Promise((resolve, reject) => {
    const id = (lastId += 1);
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, type, data });
  });
}

// The language whose letters the window looks for. In Chinese and Japanese only English words are checked.
const splitsLike = (language) => (/^(ja|zh)\b/i.test(language) ? "en-US" : language);

// Checks with the list of this language from now on. Gives the language, or null when there is no list here for it.
// Then the built-in checker does the work again.
async function useOwnSpelling(contents, language, warn = console.warn) {
  let used = null;
  if (OWN_SPELLING_LANGUAGES.includes(language)) {
    try {
      if (current !== language) await ask("open", language);
      used = language;
    } catch (error) {
      warn(
        `The spelling list for ${language} could not be opened: ${error.message}`,
      );
    }
  }
  current = used;
  if (used) contents.session.setSpellCheckerLanguages([]);
  contents.send("spelling:own", used, splitsLike(language));
  return used;
}

// Gives the words that are wrong. Words that cannot be checked are not called wrong.
async function findWrongWords(words) {
  if (!current || !Array.isArray(words)) return [];
  const asked = words.filter(isWord).slice(0, MOST_WORDS);
  return asked.length ? ask("check", asked) : [];
}

async function suggestOwnWords(word) {
  return current && isWord(word) ? ask("suggest", word) : [];
}

// What a right click shows for a wrong word. "word" is for the window, which can ask the built-in checker itself.
async function correctionsFor({ misspelledWord, dictionarySuggestions }) {
  if (!misspelledWord) return { word: "", fixes: [] };
  const fixes = current
    ? await suggestOwnWords(misspelledWord).catch(() => [])
    : dictionarySuggestions || [];
  return { word: misspelledWord, fixes: fixes.slice(0, 5) };
}

function connectOwnSpelling({ ipcMain, senderIsMain }) {
  ipcMain.removeHandler("spelling:own-check");
  ipcMain.handle("spelling:own-check", (event, words) => {
    if (!senderIsMain(event)) throw new Error("Invalid sender.");
    return findWrongWords(words);
  });
}

module.exports = {
  OWN_SPELLING_LANGUAGES,
  connectOwnSpelling,
  correctionsFor,
  findWrongWords,
  stopOwnSpelling,
  suggestOwnWords,
  useOwnSpelling,
};
