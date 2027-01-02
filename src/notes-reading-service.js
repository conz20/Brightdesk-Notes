'use strict';

const path = require('node:path');
const { checkPicture } = require('./notes-reading');

// fork starts the reading process. It starts with the first picture and stops when nothing was read for a while.
function createReadingService({ fork, restAfter = 60_000 }) {
  let worker = null;
  let nextId = 1;
  let resting = null;
  const waiting = new Map();

  function stop() {
    const ending = worker;
    worker = null;
    clearTimeout(resting);
    waiting.forEach(({ reject }) => reject(new Error('Reading stopped.')));
    waiting.clear();
    ending?.kill();
  }

  function start() {
    const started = fork(path.join(__dirname, 'notes-reading-worker.js'), []);
    worker = started;
    started.on('message', ({ id, text, error }) => {
      const request = waiting.get(id);
      waiting.delete(id);
      if (error) request?.reject(new Error(error));
      else request?.resolve(text);
      if (!waiting.size && worker === started) {
        resting = setTimeout(stop, restAfter);
        resting.unref?.();
      }
    });
    started.on('exit', () => {
      if (worker === started) stop();
    });
  }

  function ask(work) {
    clearTimeout(resting);
    if (!worker) start();
    return new Promise((resolve, reject) => {
      const id = nextId++;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, ...work });
    });
  }

  return {
    async read(picture) {
      const { data, width, height } = checkPicture(picture);
      return ask({ picture: { data, width, height } });
    },
    async readEquation(lines) {
      if (!Array.isArray(lines)) throw new Error('That handwriting cannot be read.');
      return ask({ lines });
    },
    stop
  };
}

module.exports = { createReadingService };
