'use strict';

// Runs in its own process so dictation never freezes the window. Sound arrives, words go back, nothing is kept.
const path = require('node:path');

const MAX_SAMPLES = 16000 * 15;
// The usual limit of 6 was reached by ordinary Ukrainian and French speech, so quicker speech could lose words.
const MOST_TOKENS_PER_SECOND = '15';
const folder = process.argv[2];
const language = process.argv[3] || 'en';
const kind = process.argv[4];
const file = name => path.join(folder, name);
let recognizer = null;

const thaiFiles = () => ({
  transducer: {
    encoder: file('encoder-epoch-12-avg-5.int8.onnx'),
    decoder: file('decoder-epoch-12-avg-5.onnx'),
    joiner: file('joiner-epoch-12-avg-5.int8.onnx')
  },
  tokens: file('tokens.txt')
});

// The Thai files write the vowel sara am as two characters. It is typed as the one character a Thai keyboard gives.
const tidy = text => (kind === 'transducer' ? text.replace(/\u0e4d\u0e32/g, '\u0e33') : text);

const sharedFiles = () =>
  language === 'en'
    ? {
        moonshine: {
          preprocessor: file('preprocess.onnx'),
          encoder: file('encode.int8.onnx'),
          uncachedDecoder: file('uncached_decode.int8.onnx'),
          cachedDecoder: file('cached_decode.int8.onnx')
        },
        tokens: file('tokens.txt')
      }
    : {
        whisper: {
          encoder: file('base-encoder.int8.onnx'),
          decoder: file('base-decoder.int8.onnx'),
          language,
          task: 'transcribe',
          tailPaddings: -1
        },
        tokens: file('base-tokens.txt')
      };

function start() {
  const sherpa = require('sherpa-onnx');
  recognizer = sherpa.createOfflineRecognizer({
    modelConfig: {
      ...(kind === 'transducer' ? thaiFiles() : sharedFiles()),
      numThreads: 1,
      debug: 0
    }
  });
}

function recognise(samples) {
  if (!(samples instanceof Float32Array) || !samples.length || samples.length > MAX_SAMPLES) throw new Error('That sound cannot be used.');
  const stream = recognizer.createStream();
  try {
    if (language !== 'en' && kind !== 'transducer') stream.setOption('max_tokens_per_second', MOST_TOKENS_PER_SECOND);
    stream.acceptWaveform(16000, samples);
    recognizer.decode(stream);
    return tidy(recognizer.getResult(stream).text);
  } finally {
    stream.free();
  }
}

process.parentPort.on('message', ({ data }) => {
  try {
    if (!recognizer) start();
    process.parentPort.postMessage({
      id: data.id,
      text: data.samples ? recognise(data.samples) : ''
    });
  } catch (error) {
    process.parentPort.postMessage({
      id: data.id,
      error: String(error?.message || error)
    });
  }
});
