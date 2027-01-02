"use strict";

// The English variants are the original English with each country's spelling, not translations.
// Every other language is checked for being translated; these are checked for being exactly English.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { BUILTIN_LANGUAGES } = require("../src/language-service");

const src = path.join(__dirname, "..", "src");
const readJson = (...parts) =>
  JSON.parse(fs.readFileSync(path.join(src, ...parts), "utf8"));

// Australian spelling and the United States spelling, for every word in the wording that differs.
const US = {
  cancelled: "canceled",
  cancelling: "canceling",
  capitalise: "capitalize",
  catalogue: "catalog",
  centimetres: "centimeters",
  centre: "center",
  colour: "color",
  coloured: "colored",
  colours: "colors",
  customise: "customize",
  customisations: "customizations",
  favour: "favor",
  favourite: "favorite",
  favourites: "favorites",
  grey: "gray",
  licence: "license",
  maths: "math",
  organisation: "organization",
  organise: "organize",
  organised: "organized",
  practise: "practice",
  recognised: "recognized",
  traveller: "traveler",
};
// Canada keeps colour, centre, catalogue, licence and grey, but writes -ize and says math.
const CA = Object.fromEntries(
  [
    "capitalise",
    "customise", "customisations",
    "organisation",
    "organise",
    "organised",
    "recognised",
    "maths",
  ].map((word) => [word, US[word]]),
);

const VARIANTS = [
  ["en-US", "English (United States)", "en", US],
  ["en-GB", "English (United Kingdom)", "en-GB", {}],
  ["en-CA", "English (Canada)", "en-CA", CA],
  ["en-NZ", "English (New Zealand)", "en-AU", {}],
  ["en-IE", "English (Ireland)", "en-GB", {}],
  ["en-ZA", "English (South Africa)", "en-ZA", {}],
  ["en-IN", "English (India)", "en-GB", {}],
  ["en-SG", "English (Singapore)", "en-GB", {}],
];

function respell(text, table) {
  // {blanks} are names the code fills in, so they are never respelled.
  return text
    .split(/(\{[^{}]*\})/)
    .map((part) =>
      /^\{[^{}]*\}$/.test(part)
        ? part
        : part.replace(/[A-Za-z]+/g, (word) => {
            const spelled = table[word.toLowerCase()];
            if (!spelled) return word;
            if (word.length > 1 && word === word.toUpperCase())
              return spelled.toUpperCase();
            return word[0] === word[0].toUpperCase()
              ? spelled[0].toUpperCase() + spelled.slice(1)
              : spelled;
          }),
    )
    .join("");
}

const respellAll = (value, table) =>
  typeof value === "string"
    ? respell(value, table)
    : Array.isArray(value)
      ? value.map((item) => respellAll(item, table))
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value).map(([key, item]) => [
              key,
              respellAll(item, table),
            ]),
          )
        : value;

test("respelling changes whole words only, keeps capitals and leaves {blanks} alone", () => {
  assert.equal(respell("Text colour", US), "Text color");
  assert.equal(
    respell("BRIGHTDESK PRODUCT CENTRE", US),
    "BRIGHTDESK PRODUCT CENTER",
  );
  assert.equal(respell("Colours of {colour}", US), "Colors of {colour}");
  assert.equal(respell("Organise the centre", CA), "Organize the centre");
  assert.equal(respell("Discoloured", US), "Discoloured");
});

test("every English variant is offered, with the right spelling dictionary", () => {
  for (const [code, name, proofing] of VARIANTS) {
    const language = BUILTIN_LANGUAGES.find((item) => item.code === code);
    assert.ok(language, `${code} is offered`);
    assert.deepEqual(
      [
        language.name,
        language.nativeName,
        language.file,
        language.proofingCode,
        language.isDefault,
      ],
      [name, name, `${code}.json`, proofing, false],
      code,
    );
  }
  assert.equal(
    BUILTIN_LANGUAGES.filter((language) => language.isDefault)
      .map((language) => language.code)
      .join(),
    "en-AU",
  );
});

test("every English variant has the original English words, respelled only where that country spells differently", () => {
  const english = readJson("languages", "en-AU.json");
  const wordsFolder = path.join(src, "window-words");
  const other = fs.existsSync(wordsFolder)
    ? fs
        .readdirSync(wordsFolder)
        .find((file) => file.endsWith(".json") && !file.startsWith("en-"))
    : undefined;
  const windowKeys = other ? Object.keys(readJson("window-words", other)) : [];
  for (const [code, name, proofing, table] of VARIANTS) {
    const pack = readJson("languages", `${code}.json`);
    assert.deepEqual(
      { ...pack, translations: undefined },
      {
        ...english,
        code,
        name,
        nativeName: name,
        proofingCode: proofing,
        translations: undefined,
      },
      code,
    );
    assert.deepEqual(
      pack.translations,
      respellAll(english.translations, table),
      code,
    );
    if (other) {
      const words = readJson("window-words", `${code}.json`);
      assert.deepEqual(
        Object.keys(words),
        windowKeys,
        `${code} has every word of the window`,
      );
      for (const key of windowKeys)
        assert.equal(words[key], respell(key, table), `${code}: ${key}`);
    }
  }
  // United States English really is respelled.
  assert.equal(respell("Colour", US), "Color");
  assert.notDeepEqual(
    readJson("languages", "en-US.json").translations,
    english.translations,
  );
});
