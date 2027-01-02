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
  assert.deepEqual([...OWN_SPELLING_LANGUAGES].sort(), ["am", "ar", "bn", "fi", "fil", "gu", "ha", "hi", "hu", "ig", "km", "kn", "ml", "mr", "ms", "my", "ne", "pa", "si", "sw", "ta", "te", "th", "ur", "yo", "zu"]);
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
    /GNU GENERAL PUBLIC LICENSE\s+Version 3/i,
    /Creative Commons Attribution-ShareAlike 4\.0/i,
    /Apache License\s+Version 2\.0/i,
    /UNICODE LICENSE V3/i,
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
    am: [["መተግበሪያ", "ይምረጡ።"], "መተግበሪያያ", "መተግበሪያ"],
    bn: [["ভাষা", "বাংলা"], "ভাষাা", "ভাষা"],
    gu: [["ભાષા", "ગુજરાતી"], "ભાષાા", "ભાષા"],
    ha: [["takarda", "harshe"], "takardaa", "takarda"],
    hi: [["भाषा", "हिन्दी"], "भाषाा", "भाषा"],
    ig: [["akwụkwọ", "asụsụ"], "akwụkwọọ", "akwụkwọ"],
    km: [["ឯកសារ", "លាក់ពី"], "ឯកសាារ", "ឯកសារ"],
    kn: [["ಭಾಷೆ", "ಕಂಪ್ಯೂಟರ್ಗೆ"], "ಭಾಷಷೆ", "ಭಾಷೆ"],
    ml: [["ഭാഷ", "അപ്ഡേറ്റുകൾ"], "ഭാഷഷ", "ഭാഷ"],
    mr: [["पुस्तक", "मराठी"], "पुस्तकक", "पुस्तक"],
    my: [["စာရွက်", "ထုတ်ကုန်ပြောင်းရန်"], "စာရွက််", "စာရွက်"],
    ne: [["भाषा", "नेपाली"], "भाषाा", "भाषा"],
    pa: [["ਭਾਸ਼ਾ", "ਪੰਜਾਬੀ"], "ਭਾਸ਼ਾਾ", "ਭਾਸ਼ਾ"],
    si: [["භාෂාව", "රාදේශීය"], "භාෂාවව", "භාෂාව"],
    sw: [["kitabu", "lugha"], "kitabuu", "kitabu"],
    ta: [["மொழி", "தமிழ்"], "மொழழி", "மொழி"],
    te: [["భాష", "ఫీల్డ్లను"], "భాషష", "భాష"],
    th: [["สาร", "กําหนด"], "สาาร", "สาร"],
    yo: [["ìwé", "àkọsílẹ"], "ìwéé", "ìwé"],
    zu: [["incwadi", "ulimi"], "incwadii", "incwadi"],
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

test("signs around a word, single letters and words with a number in them are never wrong", async () => {
  await useOwnSpelling(newWindow(), "am");
  assert.deepEqual(await findWrongWords(["ይምረጡ።", "።", "ከ", "ከ0", "1ክክክ"]), []);
  assert.ok((await suggestOwnWords("ይምረጡጡ።")).includes("ይምረጡ።"), "the full stop stays");
});

test("a word is offered as people write it, also when the window left out its joining signs", async () => {
  const window = newWindow();
  await useOwnSpelling(window, "si");
  const fixes = await suggestOwnWords("රාදේශීයය");
  assert.ok(fixes.includes("රාදේශීය"), `the part after a joiner: ${fixes}`);
  assert.ok(!fixes.some((fix) => fix.includes("\u200d")), "the part before it would be there twice");
  await useOwnSpelling(window, "yo");
  const accents = await suggestOwnWords("àkọsílẹẹ");
  assert.ok(accents.includes("àkọsílẹ\u0300") && !accents.includes("àkọsílẹ"), `${accents}`);
});

test("in a Chinese or Japanese text the window looks for English words", async () => {
  for (const code of ["ja", "zh-CN", "zh-TW"]) {
    const window = newWindow();
    assert.equal(await useOwnSpelling(window, code), null);
    assert.deepEqual(window.said, [["spelling:own", null, "en-US"]]);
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
