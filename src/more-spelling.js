"use strict";

// Spelling word lists for more languages than English, on Windows and Linux. They come with the product, so nothing
// is downloaded. macOS uses its own checker. Each list is put where the checker looks when its language is chosen,
// so a start is not slower for the languages somebody does not use.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { languages } = require("./spelling/more-languages.json");

const MORE_SPELLING_LANGUAGES = Object.freeze(Object.keys(languages));
const sha256 = (bytes) =>
  crypto.createHash("sha256").update(bytes).digest("hex");

function isInPlace(file, hash) {
  try {
    return sha256(fs.readFileSync(file)) === hash;
  } catch {
    return false;
  }
}

// Gives true when the list of this language is whole and in place. A damaged one is put right.
function placeSpellingList(userData, language, warn = console.warn) {
  if (!MORE_SPELLING_LANGUAGES.includes(language)) return false;
  const { file, sha256: hash } = languages[language];
  const target = path.join(userData, "Dictionaries", file);
  if (isInPlace(target, hash)) return true;
  const half = `${target}.${process.pid}.tmp`;
  try {
    const bytes = fs.readFileSync(path.join(__dirname, "spelling", file));
    if (sha256(bytes) !== hash)
      throw new Error("the copy in this installation is damaged");
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(half, bytes);
    fs.renameSync(half, target);
    return true;
  } catch (error) {
    try {
      fs.rmSync(half, { force: true });
    } catch {
      // The folder itself cannot be used.
    }
    warn(
      `The spelling list ${file} could not be put in place: ${error.message}`,
    );
    return false;
  }
}

module.exports = { MORE_SPELLING_LANGUAGES, placeSpellingList };
