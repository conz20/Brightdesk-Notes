"use strict";

// Looks up English words in src/thesaurus/english.txt. The list comes with the program, so this never needs the internet.
// The list is read the first time somebody looks up a word, not when the program opens.

const fs = require("node:fs/promises");
const path = require("node:path");

const LIST = path.join(__dirname, "thesaurus", "english.txt");
const MOST_MEANINGS = 12;
const MOST_LETTERS = 60;

const IRREGULAR = Object.fromEntries(
  (
    "began:begin begun:begin better:good best:good bought:buy broke:break broken:break brought:bring built:build came:come caught:catch children:child " +
    "chose:choose chosen:choose did:do done:do drew:draw drawn:draw drove:drive driven:drive ate:eat eaten:eat fell:fall fallen:fall feet:foot felt:feel " +
    "fought:fight found:find flew:fly flown:fly forgot:forget forgotten:forget gave:give given:give went:go gone:go grew:grow grown:grow had:have has:have " +
    "heard:hear held:hold hid:hide hidden:hide kept:keep knew:know known:know laid:lay led:lead left:leave lent:lend lost:lose made:make men:man " +
    "meant:mean met:meet mice:mouse paid:pay people:person ran:run rose:rise risen:rise said:say sang:sing sung:sing sat:sit saw:see seen:see sent:send " +
    "shook:shake shaken:shake shone:shine shot:shoot shown:show slept:sleep sold:sell sought:seek spent:spend spoke:speak spoken:speak stood:stand " +
    "stole:steal stolen:steal struck:strike swam:swim taught:teach teeth:tooth threw:throw thrown:throw thought:think told:tell took:take taken:take " +
    "understood:understand was:be were:be been:be is:be are:be am:be women:woman won:win wore:wear worn:wear worse:bad worst:bad wrote:write written:write"
  )
    .split(" ")
    .map((pair) => pair.split(":")),
);

const ENDINGS = [
  ["ies", "y"],
  ["ied", "y"],
  ["ier", "y"],
  ["iest", "y"],
  ["ves", "f"],
  ["ves", "fe"],
  ["es", "e"],
  ["es", ""],
  ["s", ""],
  ["ed", "e"],
  ["ed", ""],
  ["ing", "e"],
  ["ing", ""],
  ["er", "e"],
  ["er", ""],
  ["est", "e"],
  ["est", ""],
];

// The plain forms a word can come from: "running" from "run", "happiest" from "happy".
function plainForms(word) {
  const forms = Object.hasOwn(IRREGULAR, word) ? [IRREGULAR[word]] : [];
  for (const [ending, instead] of ENDINGS) {
    if (!word.endsWith(ending) || word.length - ending.length < 2) continue;
    const stem = word.slice(0, -ending.length);
    if (!instead && /([b-df-hj-np-tv-z])\1$/.test(stem))
      forms.push(stem.slice(0, -1));
    forms.push(stem + instead);
  }
  return [...new Set(forms)];
}

const clean = (typed) =>
  String(typed ?? "")
    .normalize("NFC")
    .replaceAll("’", "'")
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "")
    .replace(/\s+/g, " ")
    .toLowerCase();

function readList(text) {
  const meanings = new Map();
  for (const line of text.split("\n")) {
    const words = line.split("|", 3)[2];
    if (!words) continue;
    for (const entry of words.split(",")) {
      const [word, rank = "1"] = entry.split(":");
      const key = word.toLowerCase();
      if (!meanings.has(key)) meanings.set(key, []);
      meanings.get(key).push([Number(rank), line]);
    }
  }
  return meanings;
}

// "Stopped" and "thought" have meanings of their own, but mostly they are forms of a verb. "News" and "number" are not forms of "new" and "numb".
function verbOf(word, meanings) {
  if (!Object.hasOwn(IRREGULAR, word) && !/^.{3,}(?:ed|ing)$/.test(word)) return null;
  return plainForms(word).find(form => form.length > 1 && meanings.get(form)?.some(([, line]) => line.startsWith('verb|'))) || null;
}

function lookIn(meanings, typed) {
  const asked = clean(typed);
  if (!asked || asked.length > MOST_LETTERS) return { word: '', meanings: [] };
  const word = [asked, ...plainForms(asked)].find(form => meanings.has(form));
  if (!word) return { word: asked, meanings: [] };
  const list = part => (part ? part.split(',').map(entry => entry.split(':')[0]) : []);
  const meaningsOf = (form, isWanted = () => true) =>
    [...meanings.get(form)]
      .sort((a, b) => a[0] - b[0])
      .map(([, line]) => {
        const [kind, explanation, same, close, opposite] = line.split('|');
        return { kind, explanation, words: [...list(same).filter(item => item.toLowerCase() !== form), ...list(close)], opposites: list(opposite) };
      })
      .filter(meaning => isWanted(meaning) && (meaning.words.length || meaning.opposites.length));
  const verb = word === asked ? verbOf(word, meanings) : null;
  if (!verb) return { word, meanings: meaningsOf(word).slice(0, MOST_MEANINGS) };
  const own = meaningsOf(word).slice(0, MOST_MEANINGS / 2);
  return { word, meanings: [...own, ...meaningsOf(verb, meaning => meaning.kind === 'verb')].slice(0, MOST_MEANINGS) };
}

let reading = null;
async function lookUp(typed) {
  reading ||= fs.readFile(LIST, "utf8").then(readList);
  try {
    return lookIn(await reading, typed);
  } catch (error) {
    // The next try reads the list again.
    reading = null;
    throw error;
  }
}

module.exports = { lookUp, lookIn, readList, plainForms };
