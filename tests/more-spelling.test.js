"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  MORE_SPELLING_LANGUAGES,
  placeSpellingList,
} = require("../src/more-spelling");
const { languages } = require("../src/spelling/more-languages.json");
const { BUILTIN_LANGUAGES } = require("../src/language-service");

const source = path.join(__dirname, "..", "src", "spelling");
const sha256 = (file) =>
  crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const newFolder = (t) => {
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-more-spelling-"),
  );
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
};

test("every list is the recorded file, has its licence beside it and belongs to a language of the menus", () => {
  assert.deepEqual([...MORE_SPELLING_LANGUAGES].sort(), [
    "cs",
    "da",
    "de",
    "el",
    "es",
    "fa",
    "fr",
    "he",
    "id",
    "it",
    "ko",
    "nb",
    "nl",
    "pl",
    "pt-BR",
    "ro",
    "ru",
    "sk",
    "sv",
    "tr",
    "uk",
    "vi",
  ]);
  const notes = fs.readFileSync(
    path.join(source, "README-more-languages.txt"),
    "utf8",
  );
  for (const [code, { file, sha256: hash, licence }] of Object.entries(
    languages,
  )) {
    assert.equal(sha256(path.join(source, file)), hash, file);
    assert.ok(notes.includes(`(${file}) - ${licence}`), `${file} has a note`);
    assert.ok(
      BUILTIN_LANGUAGES.some((language) => language.proofingCode === code),
      `${code} can be chosen`,
    );
  }
  const licences = fs.readFileSync(
    path.join(source, "LICENSES-more-languages.txt"),
    "utf8",
  );
  assert.match(licences, /Mozilla Public License Version 2\.0/);
  assert.match(licences, /OpenTaal/);
  assert.match(licences, /GNU AFFERO GENERAL PUBLIC LICENSE/i);
});

test("a list is put in place when its language is chosen, and a damaged one is put right", (t) => {
  const folder = newFolder(t);
  assert.equal(placeSpellingList(folder, "fr"), true);
  const { file, sha256: hash } = languages.fr;
  const placed = path.join(folder, "Dictionaries", file);
  assert.deepEqual(
    fs.readdirSync(path.dirname(placed)),
    [file],
    "only the chosen language",
  );
  fs.writeFileSync(placed, "damaged");
  assert.equal(placeSpellingList(folder, "fr"), true);
  assert.equal(sha256(placed), hash);
});

test("a language without a list, or a folder that cannot be used, is not said to be in place", (t) => {
  const folder = newFolder(t);
  assert.equal(placeSpellingList(folder, "fi"), false);
  const file = path.join(folder, "a-file");
  fs.writeFileSync(file, "");
  const said = [];
  assert.equal(
    placeSpellingList(file, "fr", (message) => said.push(message)),
    false,
  );
  assert.equal(said.length, 1);
});
