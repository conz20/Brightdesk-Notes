// The rules behind Read aloud and the Immersive Reader: sentences, words, syllables, voices and kept choices.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskNotesReader = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const MOST_LETTERS = 400;
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const LOOKS = ['page', 'white', 'cream', 'blue', 'green', 'dark'];
  const LINES = [0, 1, 3, 5];
  const DEFAULTS = Object.freeze({
    size: 24,
    look: 'page',
    lines: 0,
    wide: false,
    syllables: false,
    speed: 1,
    voice: ''
  });

  function cutter(language, granularity) {
    try {
      return new Intl.Segmenter(language || 'en', { granularity });
    } catch {
      return new Intl.Segmenter('en', { granularity });
    }
  }

  // Cuts one long sentence between words.
  function pieces(text, start) {
    const list = [];
    let from = 0;
    while (text.length - from > MOST_LETTERS) {
      const gap = text.lastIndexOf(' ', from + MOST_LETTERS);
      const end = gap > from ? gap : from + MOST_LETTERS;
      list.push({ start: start + from, text: text.slice(from, end) });
      from = end;
      while (text[from] === ' ') from++;
    }
    list.push({ start: start + from, text: text.slice(from) });
    return list;
  }

  function sentences(text, language) {
    return [...cutter(language, 'sentence').segment(String(text))].flatMap(({ segment, index }) => {
      const words = segment.trim();
      return words ? pieces(words, index + segment.indexOf(words)) : [];
    });
  }

  const words = (text, language) =>
    [...cutter(language, 'word').segment(String(text))].filter(part => part.isWordLike).map(part => [part.index, part.index + part.segment.length]);

  // The word at this letter, or the next one after it.
  const wordAt = (text, at, language) => words(text, language).find(([, end]) => end > at) || null;

  const short = language =>
    String(language || '')
      .toLowerCase()
      .replace('_', '-');

  // A voice that works over the internet would send the page away, so only voices of this computer are used.
  function voicesFor(voices, language) {
    const wanted = short(language);
    const rank = voice => (short(voice.lang) === wanted ? 0 : short(voice.lang).split('-')[0] === wanted.split('-')[0] ? 1 : 2);
    return [...(voices || [])].filter(voice => voice?.localService === true).sort((one, two) => rank(one) - rank(two));
  }

  const TOGETHER = /^(?:[bcfgkp][lr]|[dt]r|[cgpstw]h|ck|s[klmnptw]|qu)$/;

  // Follows the usual rules of English. Words with other letters stay whole.
  function syllables(word) {
    if (word.length < 4 || !/^[a-z]+$/i.test(word)) return [word];
    const low = word.toLowerCase();
    const sounds = [...low.matchAll(/[aeiouy]+/g)].map(found => [found.index, found.index + found[0].length]);
    const last = sounds.at(-1);
    const silent = last && /[^aeiouy]e$/.test(low) && !/[^aeiouyl]le$/.test(low);
    if (silent) sounds.pop();
    const cuts = [];
    for (let at = 1; at < sounds.length; at++) {
      const from = sounds[at - 1][1];
      const between = low.slice(from, sounds[at][0]);
      const ending = at === sounds.length - 1 && /^[^aeiouyl]le$/.test(low.slice(sounds[at][0] - 2));
      if (between.length === 1 || TOGETHER.test(between) || (ending && between.length === 2)) cuts.push(from);
      else cuts.push(ending ? sounds[at][0] - 2 : from + 1);
    }
    return [0, ...cuts].map((cut, index) => word.slice(cut, cuts[index] ?? word.length));
  }

  // Choices kept from last time. Anything that is not one of the real choices is left out.
  function soundChoices(kept) {
    const value = kept && typeof kept === 'object' ? kept : {};
    const tests = {
      size: item => Number.isInteger(item) && item >= 14 && item <= 72,
      look: item => LOOKS.includes(item),
      lines: item => LINES.includes(item),
      wide: item => typeof item === 'boolean',
      syllables: item => typeof item === 'boolean',
      speed: item => SPEEDS.includes(item),
      voice: item => typeof item === 'string' && item.length < 300
    };
    return Object.fromEntries(Object.entries(DEFAULTS).map(([name, usual]) => [name, tests[name](value[name]) ? value[name] : usual]));
  }

  return Object.freeze({
    MOST_LETTERS,
    SPEEDS,
    LOOKS,
    LINES,
    DEFAULTS,
    sentences,
    words,
    wordAt,
    voicesFor,
    syllables,
    soundChoices
  });
});
