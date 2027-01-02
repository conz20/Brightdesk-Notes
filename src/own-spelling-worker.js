"use strict";

// The thread that runs Hunspell for src/own-spelling.js. One language is open at a time.
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { promisify } = require("node:util");
const { parentPort } = require("node:worker_threads");
const { gunzip } = require("node:zlib");
const { engine: engineFile, languages } = require("./own-spelling/lists.json");

const folder = path.join(__dirname, "own-spelling");
const POINTER_SIZE = 4;
// Khmer, Burmese and Thai are written without spaces, so a window can hand over several words as one. Khmer words often
// stay together even when the text is split, so there a part can be up to three right words in a row.
const WITHOUT_SPACES = { km: 3, my: 1, th: 1 };
let engine = null;
let calls = null;
let checker = 0;
let splitter = null;
let mostTogether = 1;

async function readChecked({ file, sha256 }) {
  const bytes = await fs.readFile(path.join(folder, file));
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== sha256)
    throw new Error(`${file} is damaged`);
  return file.endsWith(".gz") ? promisify(gunzip)(bytes) : bytes;
}

async function loadEngine() {
  await readChecked(engineFile);
  const { default: start } = await import(
    pathToFileURL(path.join(folder, engineFile.file)).href
  );
  engine = await start();
  const call = (name, gives, ...takes) => engine.cwrap(`Hunspell_${name}`, gives, takes);
  calls = {
    create: call('create', 'number', 'number', 'number'),
    destroy: call('destroy', null, 'number'),
    spell: call('spell', 'number', 'number', 'number'),
    suggest: call('suggest', 'number', 'number', 'number', 'number'),
    freeList: call('free_list', null, 'number', 'number', 'number')
  };
}

// Hands words to the engine and frees their memory afterwards.
function withWords(words, work) {
  const places = words.map((word) => engine.stringToNewUTF8(word.normalize()));
  try {
    return work(...places);
  } finally {
    places.forEach((place) => engine._free(place));
  }
}

async function open(language) {
  const { rules, words } = languages[language];
  const files = [
    ["/rules.aff", await readChecked(rules)],
    ["/words.dic", await readChecked(words)],
  ];
  if (!engine) await loadEngine();
  if (checker) calls.destroy(checker);
  checker = 0;
  for (const [name, bytes] of files) engine.FS.writeFile(name, bytes);
  checker = withWords(
    files.map(([name]) => name),
    (...places) => calls.create(...places),
  );
  // The engine has read them, so their copies are not needed any more.
  for (const [name] of files) engine.FS.unlink(name);
  mostTogether = WITHOUT_SPACES[language] || 1;
  splitter = WITHOUT_SPACES[language]
    ? new Intl.Segmenter(language, { granularity: "word" })
    : null;
  return language;
}

const isRight = (word) =>
  withWords([word], (place) => calls.spell(checker, place)) !== 0;

// A window takes the Thai letter am apart.
const tidy = (word) => word.replaceAll("\u0e4d\u0e32", "\u0e33");

// The parts of what a window handed over, with the signs around and between words kept apart from the words.
function partsOf(text) {
  const [before, word, after] = tidy(text)
    .match(/^([^\p{L}\p{M}\p{N}]*)(.*?)([^\p{L}\p{M}\p{N}]*)$/su)
    .slice(1);
  if (!splitter || !word || isRight(word)) return [before, word, after];
  const parts = Array.from(splitter.segment(word), ({ segment }) => segment);
  return [before, ...parts, after];
}

function isRightWords(part, most = mostTogether) {
  if (isRight(part)) return true;
  const letters = [...part];
  for (let i = 2; most > 1 && i <= letters.length - 2; i += 1)
    if (
      isRight(letters.slice(0, i).join("")) &&
      isRightWords(letters.slice(i).join(""), most - 1)
    )
      return true;
  return false;
}

// Signs, single letters and words with a number in them are never wrong.
const isWrong = (part) =>
  [...part].length > 1 &&
  /\p{L}/u.test(part) &&
  !/\p{N}/u.test(part) &&
  !isRightWords(part);

function suggestFromEngine(word) {
  const list = engine._malloc(POINTER_SIZE);
  try {
    const count = withWords([word], (place) =>
      calls.suggest(checker, list, place),
    );
    if (count <= 0) return [];
    const first = engine.getValue(list, "*");
    const found = Array.from({ length: count }, (_, i) =>
      engine.UTF8ToString(engine.getValue(first + i * POINTER_SIZE, "*")),
    );
    calls.freeList(checker, list, count);
    return found;
  } finally {
    engine._free(list);
  }
}

// The word with one letter less, and with two neighbouring letters changed round.
function nearWords(word) {
  const letters = [...word];
  const near = letters.map((_, i) => letters.toSpliced(i, 1).join(""));
  for (let i = 1; i < letters.length; i += 1)
    near.push(letters.with(i - 1, letters[i]).with(i, letters[i - 1]).join(""));
  return near;
}

// The engine stops looking after a moment, which is too soon for a list as long as the Finnish one.
function suggest(word) {
  const found = suggestFromEngine(word);
  const missed = nearWords(word).filter(
    (near) => near.length > 1 && !found.includes(near) && isRight(near),
  );
  const fixes = [...new Set([...missed, ...found])].filter((fix) => fits(fix, word));
  const whole = new Set(fixes.filter((fix) => fix !== bare(fix)).map(bare));
  return fixes.filter((fix) => !whole.has(fix));
}

// What a window makes of a word: it leaves out zero-width non-joiners and accents that stand alone.
const bare = (word) =>
  word.normalize().replace(/\u200c|(?<=\p{Script=Latin})\p{M}+/gu, "");

// A window splits words at a zero-width joiner, so a word that has one only replaces the same word typed without it.
const fits = (fix, word) =>
  !fix.includes("\u200d") || fix.replaceAll("\u200d", "") === word;

// Corrects the first wrong part and keeps the rest as it was.
function corrections(text) {
  const parts = partsOf(text);
  const at = parts.findIndex(isWrong);
  return at < 0
    ? []
    : suggest(parts[at]).map((fix) => parts.with(at, fix).join(""));
}

const jobs = {
  open,
  check: (words) => (checker ? words.filter((word) => partsOf(word).some(isWrong)) : []),
  suggest: (word) => (checker ? corrections(word) : []),
};

// One after another, so that a check never meets a language that is half open.
let last = Promise.resolve();
parentPort.on("message", ({ id, type, data }) => {
  last = last.then(async () => {
    try {
      parentPort.postMessage({ id, result: await jobs[type](data) });
    } catch (error) {
      parentPort.postMessage({ id, error: error.message });
    }
  });
});
