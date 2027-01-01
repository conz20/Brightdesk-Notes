"use strict";

// Makes src/thesaurus/english.txt from the WordNet 3.1 database files:
//   node scripts/build-thesaurus.js <folder with data.noun, data.verb, data.adj, data.adv and index.sense>
// Each line is one meaning: kind, explanation, words that mean the same, words close to it, opposites.
// A number after a word says how usual this meaning is for that word, with 1 for the most usual.
// Slurs, vulgar words, and the names of people, places and species are left out.

const fs = require("node:fs");
const path = require("node:path");

const KINDS = { noun: "noun", verb: "verb", adj: "adjective", adv: "adverb" };
const LETTER = { n: "noun", v: "verb", a: "adj", s: "adj", r: "adv" };
// The word groups WordNet uses to mark how a word is used.
const UNWANTED_USE = new Set([
  "ethnic_slur",
  "disparagement",
  "derogation",
  "obscenity",
  "vulgarism",
  "dirty_word",
]);
// Crude and abusive words that WordNet does not mark.
const CRUDE =
  /\b(?:arse(?:hole)?|ass|asshole|assed|ballock|bitch(?:y|iness)?|bollocks?|boobs?|bugger(?:y)?|bunghole|cock sucking|cunt|dog turd|fart(?:ing)?|fuck\w*|gook|jerk off|knocker|negro|pissed|pisser|retard|retarded|shits?|slut|squaw|jap|tit|titty|turd|twat|wank(?:er)?|whore)\b/i;
const IS_ANIMAL = /\b(?:domestic|wild|jenny) ass\b/i;
const CRUDE_MEANING = /\b(?:obscene|offensive|disparaging|pejorative) (?:slang )?terms?\b|\bterms of abuse\b|\bvulgar slang\b/;
const LIVING_THINGS = new Set(["05", "20"]);
const MOST_CLOSE_WORDS = 14;

function readMeanings(folder) {
  const meanings = new Map();
  for (const file of Object.keys(KINDS)) {
    for (const line of fs
      .readFileSync(path.join(folder, `data.${file}`), "latin1")
      .split("\n")) {
      if (!/^\d{8} /.test(line)) continue;
      const [facts, explanation = ""] = line.split(" | ");
      const parts = facts.trim().split(" ");
      const count = parseInt(parts[3], 16);
      const words = Array.from({ length: count }, (_, index) =>
        parts[4 + index * 2].replace(/\((?:a|p|ip)\)$/, ""),
      );
      const links = [];
      const first = 4 + count * 2;
      for (let index = 0; index < Number(parts[first]); index += 1) {
        const [kind, place, letter, ends] = parts.slice(
          first + 1 + index * 4,
          first + 5 + index * 4,
        );
        links.push({
          kind,
          to: `${LETTER[letter]}:${place}`,
          from: parseInt(ends.slice(0, 2), 16),
          at: parseInt(ends.slice(2), 16),
        });
      }
      meanings.set(`${file}:${parts[0]}`, {
        file,
        group: parts[1],
        words,
        links,
        explanation,
      });
    }
  }
  return meanings;
}

function readRanks(folder) {
  const uses = new Map();
  const files = [, "noun", "verb", "adj", "adv", "adj"];
  for (const line of fs
    .readFileSync(path.join(folder, "index.sense"), "latin1")
    .split("\n")) {
    const [key, place, number, count] = line.trim().split(" ");
    if (!count) continue;
    const word = key.slice(0, key.indexOf("%"));
    const file = files[Number(key[key.indexOf("%") + 1])];
    if (!uses.has(word)) uses.set(word, []);
    uses
      .get(word)
      .push({
        at: `${file}:${place}`,
        number: Number(number),
        count: Number(count),
      });
  }
  const ranks = new Map();
  for (const [word, list] of uses) {
    list.sort((a, b) => b.count - a.count || a.number - b.number);
    list.forEach((use, index) => ranks.set(`${word} ${use.at}`, index + 1));
  }
  return ranks;
}

const isCrude = word => CRUDE.test(word.replaceAll('_', ' ')) && !IS_ANIMAL.test(word.replaceAll('_', ' '));

function build(folder) {
  const meanings = readMeanings(folder);
  const ranks = readRanks(folder);

  const unwanted = new Set();
  for (const meaning of meanings.values())
    for (const link of meaning.links) {
      if (
        link.kind !== ";u" ||
        !meanings
          .get(link.to)
          ?.words.some((word) => UNWANTED_USE.has(word.toLowerCase()))
      )
        continue;
      for (const word of link.from
        ? [meaning.words[link.from - 1]]
        : meaning.words)
        unwanted.add(word.toLowerCase());
    }

  const wanted = (meaning) =>
    meaning.words.filter(
      (word) =>
        !unwanted.has(word.toLowerCase()) && !isCrude(word) && !/[|,;:\d]/.test(word) &&
        !(LIVING_THINGS.has(meaning.group) && /[A-Z]/.test(word)),
    );
  const shown = (word) => word.replaceAll("_", " ");

  const lines = [];
  for (const [place, meaning] of meanings) {
    const words = wanted(meaning);
    if (CRUDE_MEANING.test(meaning.explanation)) continue;
    if (!words.length || (meaning.file === "noun" && words.every((word) => /^[A-Z]/.test(word)))
    )
      continue;
    const own = new Set(words);
    const close = new Set();
    const opposite = new Set();
    for (const link of meaning.links) {
      const other = meanings.get(link.to);
      if (!other) continue;
      if (link.kind === "!") {
        if (link.from && !own.has(meaning.words[link.from - 1])) continue;
        const word = other.words[link.at - 1];
        if (wanted(other).includes(word)) opposite.add(word);
      } else if (link.kind === "&")
        for (const word of wanted(other))
          if (!own.has(word) && close.size < MOST_CLOSE_WORDS) close.add(word);
    }
    if (words.length < 2 && !close.size && !opposite.size) continue;
    const explanation = meaning.explanation
      .split(/;? "/)[0]
      .replace(/[`']([^']*)'/g, "“$1”")
      .replaceAll("|", "/")
      .trim();
    const ranked = words.map((word) => {
      const rank = ranks.get(`${word.toLowerCase()} ${place}`) || 99;
      return shown(word) + (rank > 1 ? `:${rank}` : "");
    });
    lines.push(
      [
        KINDS[meaning.file],
        explanation,
        ranked.join(","),
        [...close].map(shown).join(","),
        [...opposite].map(shown).join(","),
      ].join("|"),
    );
  }
  return `${lines.join("\n")}\n`;
}

if (require.main === module) {
  const folder = process.argv[2];
  if (!folder) throw new Error("Name the folder with the WordNet files.");
  const target = path.join(__dirname, "../src/thesaurus");
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, "english.txt"), build(folder), "utf8");
  // The licence asks for its text to stay with the words. Each data file starts with it.
  const notice = fs
    .readFileSync(path.join(folder, "data.noun"), "latin1")
    .split("\n")
    .filter((line) => /^ {2}\d+ /.test(line))
    .map((line) => line.replace(/^ {2}\d+ /, "").trimEnd())
    .join("\n");
  const changes =
    "Changed by Brightdesk: put in another format, without slurs, vulgar words and names. See scripts/build-thesaurus.js.";
  fs.writeFileSync(
    path.join(target, "LICENSE-wordnet.txt"),
    `WordNet 3.1\n\n${notice.trim()}\n\n${changes}\n`,
    "utf8",
  );
}

module.exports = { build };
