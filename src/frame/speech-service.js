'use strict';

const fs = require('node:fs');
const path = require('node:path');
const MODEL = require('./speech-model.json');
const LANGUAGES_MODEL = require('./speech-model-languages.json');
const THAI_MODEL = require('./speech-model-thai.json');
const { isLanguage } = require('./dictation-languages');

const MAX_SAMPLES = 16000 * 15;

function findSpeechModel(folders, model = MODEL) {
  return (
    folders.find(folder =>
      model.files.every(({ name, size }) => {
        try {
          return fs.statSync(path.join(folder, name)).size === size;
        } catch {
          return false;
        }
      })
    ) || null
  );
}

// Thai has its own speech files. A copy without them still types Thai with the shared ones, less accurately.
const modelsFor = language => (language === 'en' ? [MODEL] : language === 'th' ? [THAI_MODEL, LANGUAGES_MODEL] : [LANGUAGES_MODEL]);

function findSpeechFiles(folders, language) {
  for (const model of modelsFor(language)) {
    const folder = findSpeechModel(model.subfolder ? folders.map(parent => path.join(parent, model.subfolder)) : folders, model);
    if (folder) return { folder, kind: model.kind };
  }
  return null;
}

// fork starts the recognition process. It is stopped when dictation stops, which also frees its memory.
function createSpeechService({ fork, folders }) {
  let worker = null;
  let nextId = 1;
  const waiting = new Map();

  function stop() {
    const ending = worker;
    worker = null;
    waiting.forEach(({ reject }) => reject(new Error('Dictation stopped.')));
    waiting.clear();
    ending?.kill();
  }

  function ask(samples) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, samples });
    });
  }

  return {
    async start(language = 'en') {
      if (!isLanguage(language)) throw new Error('That dictation language is not available.');
      const found = findSpeechFiles(folders, language);
      if (!found) throw new Error('The speech files are missing from this copy.');
      stop();
      const started = fork(path.join(__dirname, 'speech-worker.js'), [found.folder, language, ...(found.kind ? [found.kind] : [])]);
      worker = started;
      started.on('message', ({ id, text, error }) => {
        const request = waiting.get(id);
        waiting.delete(id);
        if (error) request?.reject(new Error(error));
        else request?.resolve(text);
      });
      started.on('exit', () => {
        if (worker === started) stop();
      });
      await ask(null);
    },
    async recognise(samples) {
      if (!worker) throw new Error('Dictation is not running.');
      if (!(samples instanceof Float32Array) || !samples.length || samples.length > MAX_SAMPLES) throw new Error('That sound cannot be used.');
      return ask(samples);
    },
    stop
  };
}

module.exports = { createSpeechService, findSpeechModel };
