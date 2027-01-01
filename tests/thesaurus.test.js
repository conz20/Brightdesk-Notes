"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { lookUp, lookIn, readList, plainForms } = require("../src/thesaurus");

const folder = path.join(__dirname, "../src/thesaurus");
const list = fs.readFileSync(path.join(folder, "english.txt"), "utf8");

test("the most usual meaning of a word comes first, with its opposites", async () => {
  const { word, meanings } = await lookUp("  Happy, ");
  assert.equal(word, "happy");
  assert.equal(meanings[0].kind, "adjective");
  assert.match(meanings[0].explanation, /joy/);
  assert.ok(meanings[0].words.includes("blissful"));
  assert.deepEqual(meanings[0].opposites, ["unhappy"]);
  for (const meaning of meanings)
    assert.ok(
      !meaning.words.includes("happy"),
      "the word itself is not offered",
    );
});

test("a word with an ending is found by its plain form", async () => {
  for (const [typed, plain] of [
    ["ideas", "idea"],
    ['walked', 'walk'],
    ["happiest", "happy"],
    ["wrote", "write"],
    ["children", "child"],
  ])
    assert.equal((await lookUp(typed)).word, plain, typed);
  assert.ok(plainForms("running").includes("run"));
});

test('a form of a verb also gets the words of the verb, and other words stay as they are', async () => {
  const offered = async typed => (await lookUp(typed)).meanings.flatMap(meaning => meaning.words);
  assert.ok((await offered('stopped')).includes('halt'));
  assert.ok((await offered('making')).includes('create'));
  const thought = (await lookUp('thought')).meanings;
  assert.equal(thought[0].kind, 'noun');
  assert.ok(thought.some(meaning => meaning.kind === 'verb' && meaning.words.includes('believe')));
  assert.ok(!(await offered('number')).includes('asleep'), 'not the words of "numb"');
  assert.ok((await lookUp('news')).meanings.every(meaning => meaning.kind === 'noun'), 'not the words of "new"');
});

test("nothing typed, a very long text and an unknown word give no meanings", async () => {
  for (const typed of [
    "",
    "   ",
    "123",
    null,
    "a".repeat(5000),
    "qzxv",
    "constructor",
    "__proto__",
  ])
    assert.deepEqual(
      (await lookUp(typed)).meanings.filter((meaning) => !meaning.words.length),
      [],
      String(typed).slice(0, 20),
    );
  assert.deepEqual((await lookUp("qzxv")).meanings, []);
  assert.deepEqual((await lookUp("a".repeat(5000))).meanings, []);
});

test("a small list: order by use, close words and opposites", () => {
  const meanings = readList(
    "verb|second|go:2,leave||stay\nverb|first|go,move|walk,run|\n",
  );
  assert.deepEqual(lookIn(meanings, "GO").meanings, [
    {
      kind: "verb",
      explanation: "first",
      words: ["move", "walk", "run"],
      opposites: [],
    },
    {
      kind: "verb",
      explanation: "second",
      words: ["leave"],
      opposites: ["stay"],
    },
  ]);
});

test("every line of the list is complete, and its licence is beside it", () => {
  const lines = list.trimEnd().split("\n");
  assert.ok(lines.length > 45000);
  for (const line of lines)
    assert.match(
      line,
      /^(?:noun|verb|adjective|adverb)\|[^|]+\|[^|]+\|[^|]*\|[^|]*$/,
    );
  const licence = fs.readFileSync(
    path.join(folder, "LICENSE-wordnet.txt"),
    "utf8",
  );
  assert.match(licence, /Permission to use, copy, modify and distribute/);
  assert.match(licence, /WordNet 3\.1 Copyright 2011 by Princeton University/);
});

test('crude and abusive words are not offered', () => {
  const offered = new Set(list.split('\n').flatMap(line => line.split('|').slice(2).join(',').split(',')).map(entry => entry.split(':')[0].toLowerCase()));
  assert.ok(offered.has('happy') && offered.has('blue tit') === false);
  for (const word of ['arse', 'ass', 'bitch', 'bollocks', 'cunt', 'fuck up', 'negro', 'pissed', 'retard', 'retarded', 'shit', 'slut', 'twat', 'wanker', 'whore']) assert.ok(!offered.has(word), word);
  for (const line of list.split('\n')) assert.doesNotMatch(line.split('|')[1] || '', /(?:obscene|offensive|disparaging) terms?\b/);
});
