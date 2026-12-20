'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const reader = require('../src/notes-reader');

test('text is cut into sentences that keep their place', () => {
  const text = 'Dr. Lee came. Was it late?  Yes!';
  const parts = reader.sentences(text, 'en');
  assert.ok(parts.length >= 3);
  parts.forEach(({ start, text: words }) => assert.equal(text.slice(start, start + words.length), words));
  assert.equal(parts.at(-1).text, 'Yes!');
  assert.deepEqual(reader.sentences('   ', 'en'), []);
});

test('a very long sentence is cut between words so a voice never gets too much', () => {
  const parts = reader.sentences('word '.repeat(200), 'en');
  assert.ok(parts.length > 1);
  assert.ok(parts.every(part => part.text.length <= reader.MOST_LETTERS && /^word/.test(part.text) && /word$/.test(part.text)));
});

test('the word at a place in the sentence is found, also between words and at the end', () => {
  assert.deepEqual(reader.wordAt('Red, blue sky', 5, 'en'), [5, 9]);
  assert.deepEqual(reader.wordAt('Red, blue sky', 3, 'en'), [5, 9]);
  assert.equal(reader.wordAt('Red', 9, 'en'), null);
});

test('only voices that work on this computer are offered, the page language first', () => {
  const voices = [
    { name: 'Online', lang: 'en-AU', localService: false },
    { name: 'Anna', lang: 'de-DE', localService: true },
    { name: 'Sam', lang: 'en_US', localService: true },
    { name: 'Kate', lang: 'en-AU', localService: true }
  ];
  assert.deepEqual(
    reader.voicesFor(voices, 'en-AU').map(voice => voice.name),
    ['Kate', 'Sam', 'Anna']
  );
  assert.deepEqual(reader.voicesFor(undefined, 'en'), []);
});

test('words are split into syllables', () => {
  const split = word => reader.syllables(word).join('-');
  assert.equal(split('garden'), 'gar-den');
  assert.equal(split('table'), 'ta-ble');
  assert.equal(split('make'), 'make');
  assert.equal(split('computer'), 'com-pu-ter');
  assert.equal(split('teacher'), 'tea-cher');
  assert.equal(split('cat'), 'cat');
  assert.equal(split('Größe'), 'Größe');
  ['wonderful', 'strength', 'reading', 'Byron'].forEach(word => assert.equal(reader.syllables(word).join(''), word));
});

test('choices that were kept are checked before they are used', () => {
  assert.deepEqual(reader.soundChoices(null), reader.DEFAULTS);
  assert.deepEqual(
    reader.soundChoices({
      size: 900,
      look: 'x',
      lines: 3,
      wide: true,
      speed: 1.5,
      voice: 7
    }),
    { ...reader.DEFAULTS, lines: 3, wide: true, speed: 1.5 }
  );
});
