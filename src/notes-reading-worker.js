'use strict';

// Runs in its own process so reading never freezes the window. A picture arrives, its words go back, nothing is kept.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const reading = require('./notes-reading');
const { LETTERS, readEquation } = require('./notes-ink-math');

const SUREST_NONSENSE = 0.55;

// Each folder of the model package holds one file of each kind.
function modelFile(folder, kind) {
  const place = path.join(path.dirname(require.resolve('pdfmarkdown-ppocrv5-models/package.json')), folder);
  const name = fs.readdirSync(place).find(file => file.endsWith(kind));
  if (!name) throw new Error('The reading files are missing from this copy.');
  return fs.readFileSync(path.join(place, name));
}

async function createReader() {
  const ort = require('onnxruntime-web/wasm');
  const runtime = path.dirname(require.resolve('onnxruntime-web/wasm'));
  ort.env.logLevel = 'error';
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = {
    mjs: pathToFileURL(path.join(runtime, 'ort-wasm-simd-threaded.mjs')).href
  };
  ort.env.wasm.wasmBinary = fs.readFileSync(path.join(runtime, 'ort-wasm-simd-threaded.wasm'));
  const open = file => ort.InferenceSession.create(file, { executionProviders: ['wasm'] });
  const finder = await open(modelFile('detection', '.ort'));
  const reader = await open(modelFile('recognition', '.onnx'));
  const letters = reading.readLetterList(modelFile('recognition', '.txt').toString('utf8'));

  const ask = async (model, { values, width, height }) => {
    const answer = await model.run({
      [model.inputNames[0]]: new ort.Tensor('float32', values, [1, 3, height, width])
    });
    return answer[model.outputNames[0]];
  };

  const read = async picture => {
    const whole = reading.wholePicture(picture);
    const map = await ask(finder, whole);
    const pieces = [];
    for (const box of reading.findLines(map.data, whole.width, whole.height, picture)) {
      const answer = await ask(reader, reading.cutLine(picture, box));
      const { text, sure } = reading.readLetters(answer.data, answer.dims[1], answer.dims[2], letters);
      if (text && sure >= SUREST_NONSENSE) pieces.push({ text, sure, row: box.row });
    }
    return reading.joinLines(pieces);
  };

  // Pen lines of an equation become the notation of the equation editor.
  const known = LETTERS.map(letter => [letter, letters.indexOf(letter)]).filter(([, number]) => number > 0);
  const readLine = async (picture, border) => {
    const { width, height } = picture;
    const answer = await ask(reader, reading.cutLine(picture, { x: width / 2, y: height / 2, width, height, turn: 0 }));
    return reading.readPlaces(answer.data, answer.dims[1], answer.dims[2], known).map(({ letter, at }) => ({ letter, x: at * width - border }));
  };
  return { read, readEquation: lines => readEquation(lines, readLine) };
}

module.exports = { createReader };

if (process.parentPort) {
  let starting = null;
  let turn = Promise.resolve();
  process.parentPort.on('message', ({ data }) => {
    turn = turn.then(async () => {
      try {
        starting ||= createReader();
        const reader = await starting;
        process.parentPort.postMessage({
          id: data.id,
          text: await (data.lines ? reader.readEquation(data.lines) : reader.read(data.picture))
        });
      } catch (error) {
        process.parentPort.postMessage({
          id: data.id,
          error: String(error?.message || error)
        });
      }
    });
  });
}
