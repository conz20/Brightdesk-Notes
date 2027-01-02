"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { BUILTIN_LANGUAGES } = require("../src/language-service");
const {
  OWN_SPELLING_LANGUAGES,
  connectOwnSpelling,
  correctionsFor,
  findWrongWords,
  stopOwnSpelling,
  suggestOwnWords,
  useOwnSpelling,
} = require("../src/own-spelling");
const { engine, languages } = require("../src/own-spelling/lists.json");

const folder = path.join(__dirname, "..", "src", "own-spelling");
const newWindow = () => {
  const said = [];
  const builtIn = [];
  return {
    said,
    builtIn,
    session: { setSpellCheckerLanguages: (codes) => builtIn.push(codes) },
    send: (...args) => said.push(args),
  };
};
test.after(() => stopOwnSpelling());

test("the engine and every list are the recorded files, with their licences, and can be chosen in the menus", () => {
  assert.deepEqual([...OWN_SPELLING_LANGUAGES].sort(), ["ar", "fi", "fil", "hu", "ms", "ur"]);
  const notes = fs.readFileSync(path.join(folder, "README.txt"), "utf8");
  for (const { file, sha256 } of [
    engine,
    ...Object.values(languages).flatMap(({ rules, words }) => [rules, words]),
  ]) {
    assert.equal(
      crypto
        .createHash("sha256")
        .update(fs.readFileSync(path.join(folder, file)))
        .digest("hex"),
      sha256,
      file,
    );
    assert.ok(notes.includes(file), `${file} has a note`);
  }
  for (const code of OWN_SPELLING_LANGUAGES)
    assert.ok(
      BUILTIN_LANGUAGES.some(({ proofingCode }) => proofingCode === code),
      code,
    );
  const licences = fs.readFileSync(path.join(folder, "LICENSES.txt"), "utf8");
  for (const name of [
    /MOZILLA PUBLIC LICENSE\s+Version 1\.1/i,
    /Mozilla Public License Version 2\.0/i,
    /GNU GENERAL PUBLIC LICENSE\s+Version 2/i,
    /GNU LESSER GENERAL PUBLIC LICENSE\s+Version 2\.1/i,
    /GNU Free Documentation License\s+Version 1\.2/i,
    /MIT License/,
  ])
    assert.match(licences, name);
});

test("wrong words are found and put right, and right words are left alone", async () => {
  const cases = {
    ar: [["مدرسة", "كتاب", "والكتاب", "اللغة"], "مدرسسة", "مدرسة"],
    fil: [["bahay", "paaralan", "maganda"], "paaralann", "paaralan"],
    fi: [["kirja", "asiakirja", "tietokoneella", "ystävä"], "asiakirrja", "asiakirja"],
    ms: [["sekolah", "dokumen", "bahasa"], "sekolahh", "sekolah"],
    ur: [["کتاب", "زبان", "پاکستان"], "کتابب", "کتاب"],
    hu: [
      ["könyv", "dokumentum", "iskolában", "számítógép"],
      "dokummentum",
      "dokumentum",
    ],
  };
  for (const [language, [right, wrong, want]] of Object.entries(cases)) {
    const window = newWindow();
    assert.equal(await useOwnSpelling(window, language), language);
    assert.deepEqual(window.said, [["spelling:own", language, language]]);
    assert.deepEqual(window.builtIn, [[]], "the built-in checker rests");
    assert.deepEqual(
      await findWrongWords([...right, wrong]),
      [wrong],
      language,
    );
    assert.ok((await suggestOwnWords(wrong)).includes(want), language);
    const { word, fixes } = await correctionsFor({
      misspelledWord: wrong,
      dictionarySuggestions: [],
    });
    assert.equal(word, wrong);
    assert.ok(
      fixes.includes(want) && fixes.length <= 5,
      `${language}: ${fixes}`,
    );
  }
});

test("another language goes back to the built-in checker", async () => {
  const window = newWindow();
  await useOwnSpelling(window, "hu");
  assert.equal(await useOwnSpelling(window, "fr"), null);
  assert.deepEqual(window.said.at(-1), ["spelling:own", null, "fr"]);
  assert.equal(window.builtIn.length, 1, "its language is set by who chose it");
  assert.deepEqual(await findWrongWords(["dokummentum"]), []);
  assert.deepEqual(
    await correctionsFor({
      misspelledWord: "maisson",
      dictionarySuggestions: ["maison"],
    }),
    { word: "maisson", fixes: ["maison"] },
  );
  assert.deepEqual(
    await correctionsFor({ misspelledWord: "", dictionarySuggestions: [] }),
    { word: "", fixes: [] },
  );
});

test("only the window of the product can ask, and only for words", async () => {
  let handler;
  connectOwnSpelling({
    ipcMain: { removeHandler() {}, handle: (_name, work) => (handler = work) },
    senderIsMain: (event) => event.main,
  });
  assert.throws(() => handler({ main: false }, ["könyv"]), /Invalid sender/);
  await useOwnSpelling(newWindow(), "hu");
  for (const odd of [null, "könyvv", {}, [1, null, "", "x".repeat(101)]])
    assert.deepEqual(await handler({ main: true }, odd), []);
  assert.deepEqual(await handler({ main: true }, ["könyvv", 5]), ["könyvv"]);
});

test('a damaged list is not used, and the checker works again afterwards', async t => {
  // In a copy, because other tests read the files meanwhile.
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-own-spelling-'));
  for (const name of ['own-spelling.js', 'own-spelling-worker.js', 'own-spelling']) fs.cpSync(path.join(folder, '..', name), path.join(copy, name), { recursive: true });
  const own = require(path.join(copy, 'own-spelling.js'));
  t.after(async () => {
    await own.stopOwnSpelling();
    fs.rmSync(copy, { recursive: true, force: true });
  });
  const file = path.join(copy, 'own-spelling', languages.fil.words.file);
  const whole = fs.readFileSync(file);
  fs.writeFileSync(file, 'damaged');
  const said = [];
  const window = newWindow();
  assert.equal(await own.useOwnSpelling(window, 'fil', message => said.push(message)), null);
  assert.match(said[0], /is damaged/);
  assert.deepEqual(window.said, [['spelling:own', null, 'fil']]);
  fs.writeFileSync(file, whole);
  assert.equal(await own.useOwnSpelling(window, 'fil'), 'fil');
});
