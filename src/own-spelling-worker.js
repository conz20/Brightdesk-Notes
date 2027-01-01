"use strict";

// The thread that runs Hunspell for src/own-spelling.js. One language is open at a time.
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { parentPort } = require("node:worker_threads");
const { engine: engineFile, languages } = require("./own-spelling/lists.json");

const folder = path.join(__dirname, "own-spelling");
const POINTER_SIZE = 4;
let engine = null;
let calls = null;
let checker = 0;

async function readChecked({ file, sha256 }) {
  const bytes = await fs.readFile(path.join(folder, file));
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== sha256)
    throw new Error(`${file} is damaged`);
  return bytes;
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
  return language;
}

const isRight = (word) =>
  withWords([word], (place) => calls.spell(checker, place)) !== 0;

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
  return [...new Set([...missed, ...found])];
}

const jobs = {
  open,
  check: (words) => (checker ? words.filter((word) => !isRight(word)) : []),
  suggest: (word) => (checker ? suggest(word) : []),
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
