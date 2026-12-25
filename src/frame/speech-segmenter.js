// Splits live microphone sound into phrases, and tidies the words that come back. No sound is ever stored.
(() => {
  'use strict';

  const SAMPLE_RATE = 16000;
  const QUIETEST_SPEECH = 0.008;
  const SILENCE_SECONDS = 0.7;
  const LONGEST_SECONDS = 12;
  const SHORTEST_SECONDS = 0.25;
  const LEAD_IN_SECONDS = 0.3;

  const loudness = samples => Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / Math.max(1, samples.length));

  function join(parts) {
    const whole = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    parts.forEach(part => {
      whole.set(part, at);
      at += part.length;
    });
    return whole;
  }

  // onPhrase receives one Float32Array for each phrase, after a short pause or when it gets too long.
  function createSegmenter({ onPhrase }) {
    let room = 0.003;
    let parts = [];
    let leadIn = [];
    let quiet = 0;
    let spoken = 0;
    const lengthOf = list => list.reduce((sum, part) => sum + part.length, 0) / SAMPLE_RATE;

    function finish() {
      const phrase = parts;
      const enough = spoken >= SHORTEST_SECONDS;
      parts = [];
      quiet = 0;
      spoken = 0;
      if (enough) onPhrase(join(phrase));
    }

    return {
      push(samples) {
        const level = loudness(samples);
        const seconds = samples.length / SAMPLE_RATE;
        const speaking = level > Math.max(QUIETEST_SPEECH, room * 2.5);
        if (!speaking) room += (level - room) * 0.1;
        if (!parts.length) {
          if (!speaking) {
            leadIn.push(samples);
            while (lengthOf(leadIn) > LEAD_IN_SECONDS) leadIn.shift();
            return level;
          }
          parts = leadIn;
          leadIn = [];
        }
        parts.push(samples);
        quiet = speaking ? 0 : quiet + seconds;
        if (speaking) spoken += seconds;
        if (quiet >= SILENCE_SECONDS || lengthOf(parts) >= LONGEST_SECONDS) finish();
        return level;
      },
      flush() {
        if (parts.length) finish();
        leadIn = [];
      }
    };
  }

  // "New line" and "new paragraph" said on their own are instructions. Everything else is typed.
  function readPhrase(text) {
    const words = String(text ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    const spoken = words.toLowerCase().replace(/[^a-z ]/g, '');
    if (spoken === 'new line') return { command: 'line' };
    if (spoken === 'new paragraph') return { command: 'paragraph' };
    // The speech files write a sound that is not speech as a label, such as [Music].
    if (/^[[(（【].*[\])）】]$/u.test(words)) return {};
    return /[\p{L}\p{N}]/u.test(words) ? { text: words } : {};
  }

  // Chinese, Japanese and Thai are written without spaces between words.
  const spaceBefore = (before, text) => (before && !/\s$/.test(before) && !/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(text) ? ' ' : '');

  const api = { SAMPLE_RATE, createSegmenter, readPhrase, spaceBefore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskSpeechSegmenter = api;
})();
