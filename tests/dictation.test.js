'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createSegmenter, readPhrase, spaceBefore, SAMPLE_RATE } = require('../src/frame/speech-segmenter');
const { createSpeechService, findSpeechModel } = require('../src/frame/speech-service');
const { checkModel } = require('../scripts/prepare-speech-model');
const MODEL = require('../src/frame/speech-model.json');
const LANGUAGES_MODEL = require('../src/frame/speech-model-languages.json');
const THAI_MODEL = require('../src/frame/speech-model-thai.json');
const { LANGUAGES, pickLanguage } = require('../src/frame/dictation-languages');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

const piece = level => Float32Array.from({ length: 1600 }, (_, index) => (index % 2 ? level : -level));
const speak = (segmenter, level, seconds) => {
  for (let count = 0; count < seconds * 10; count++) segmenter.push(piece(level));
};

test('a pause ends a phrase and silence on its own is never sent', () => {
  const phrases = [];
  const segmenter = createSegmenter({
    onPhrase: samples => phrases.push(samples.length / SAMPLE_RATE)
  });
  speak(segmenter, 0.001, 3);
  assert.equal(phrases.length, 0);
  speak(segmenter, 0.2, 1);
  speak(segmenter, 0.001, 1);
  speak(segmenter, 0.2, 2);
  speak(segmenter, 0.001, 1);
  assert.equal(phrases.length, 2);
  assert.ok(phrases[0] > 1.5 && phrases[0] < 2.2, String(phrases[0]));
});

test('long speech is cut into pieces, a click is ignored and stopping sends what is left', () => {
  const phrases = [];
  const segmenter = createSegmenter({
    onPhrase: samples => phrases.push(samples.length / SAMPLE_RATE)
  });
  speak(segmenter, 0.2, 13);
  assert.equal(phrases.length, 1);
  assert.ok(phrases[0] <= 12.1);
  segmenter.flush();
  assert.equal(phrases.length, 2);
  speak(segmenter, 0.2, 0.1);
  speak(segmenter, 0.001, 1);
  assert.equal(phrases.length, 2);
});

test('spoken instructions only work on their own', () => {
  assert.deepEqual(readPhrase(' New line. '), { command: 'line' });
  assert.deepEqual(readPhrase('New paragraph'), { command: 'paragraph' });
  assert.deepEqual(readPhrase('Start a new line of  work.'), {
    text: 'Start a new line of work.'
  });
  assert.deepEqual(readPhrase(' ... '), {});
  assert.deepEqual(readPhrase(null), {});
});

function fakeModelFolder() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-speech-'));
  for (const { name, size } of MODEL.files) {
    fs.writeFileSync(path.join(folder, name), '');
    fs.truncateSync(path.join(folder, name), size);
  }
  return folder;
}

test('the speech process answers in order, is stopped with dictation and never hangs', async t => {
  const folder = fakeModelFolder();
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const workers = [];
  const fork = (script, args) => {
    const worker = new EventEmitter();
    worker.kill = () => {
      worker.killed = true;
    };
    worker.postMessage = ({ id, samples }) => {
      if (worker.silent) return;
      setImmediate(() => worker.emit('message', samples?.[0] === 9 ? { id, error: 'bad' } : { id, text: samples ? `heard ${samples[0]}` : '' }));
    };
    assert.deepEqual(args, [folder, 'en']);
    workers.push(worker);
    return worker;
  };
  const service = createSpeechService({ fork, folders: ['/nowhere', folder] });
  await assert.rejects(service.recognise(Float32Array.of(1)), /not running/);
  await service.start();
  assert.equal(await service.recognise(Float32Array.of(2)), 'heard 2');
  await assert.rejects(service.recognise(Float32Array.of(9)), /bad/);
  await assert.rejects(service.recognise([1, 2]), /cannot be used/);
  await assert.rejects(service.recognise(new Float32Array(16000 * 16)), /cannot be used/);
  workers[0].silent = true;
  const unanswered = service.recognise(Float32Array.of(3));
  service.stop();
  await assert.rejects(unanswered, /stopped/);
  assert.equal(workers[0].killed, true);
  await service.start();
  workers[1].silent = true;
  const crashed = service.recognise(Float32Array.of(4));
  workers[1].emit('exit', 1);
  await assert.rejects(crashed, /stopped/);
});

test('missing or changed speech files are refused', async t => {
  assert.equal(findSpeechModel(['/nowhere']), null);
  await assert.rejects(createSpeechService({ fork: assert.fail, folders: ['/nowhere'] }).start(), /speech files are missing/);
  const folder = fakeModelFolder();
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  assert.throws(() => checkModel(folder), /not the reviewed one/);
});
test("the dictation language follows the choice, then the computer, then English", () => {
  assert.equal(pickLanguage("fr", ["de-DE"]), "fr");
  assert.equal(pickLanguage(null, ["xx", "pt-BR", "en-AU"]), "pt");
  assert.equal(pickLanguage("klingon", ["zh-TW"]), "zh");
  assert.equal(pickLanguage(null, ["ha-NG"]), "en");
  assert.equal(LANGUAGES[0].code, "en");
  assert.equal(
    new Set(LANGUAGES.map(({ code }) => code)).size,
    LANGUAGES.length,
  );
});

test("another language starts its own speech files, and an unknown one is refused", async (t) => {
  const folder = fakeModelFolder();
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const started = [];
  const fork = (_script, args) => {
    const worker = new EventEmitter();
    worker.kill = () => {};
    worker.postMessage = ({ id }) =>
      setImmediate(() => worker.emit("message", { id, text: "" }));
    started.push(args);
    return worker;
  };
  const service = createSpeechService({ fork, folders: [folder] });
  await assert.rejects(service.start("fr"), /speech files are missing/);
  const languages = path.join(folder, LANGUAGES_MODEL.subfolder);
  fs.mkdirSync(languages);
  for (const { name, size } of LANGUAGES_MODEL.files) {
    fs.writeFileSync(path.join(languages, name), "");
    fs.truncateSync(path.join(languages, name), size);
  }
  await service.start("fr");
  await service.start("en");
  assert.deepEqual(started, [
    [languages, "fr"],
    [folder, "en"],
  ]);
  await assert.rejects(service.start("../x"), /language is not available/);
  assert.throws(
    () => checkModel(languages, LANGUAGES_MODEL),
    /not the reviewed one/,
  );
});

test('Thai uses its own speech files, and the shared ones when they are missing', async t => {
  const folder = fakeModelFolder();
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const started = [];
  const fork = (_script, args) => {
    const worker = new EventEmitter();
    worker.kill = () => {};
    worker.postMessage = ({ id }) => setImmediate(() => worker.emit('message', { id, text: '' }));
    started.push(args);
    return worker;
  };
  const place = model => {
    const into = path.join(folder, model.subfolder);
    fs.mkdirSync(into);
    for (const { name, size } of model.files) {
      fs.writeFileSync(path.join(into, name), '');
      fs.truncateSync(path.join(into, name), size);
    }
    return into;
  };
  const service = createSpeechService({ fork, folders: [folder] });
  await assert.rejects(service.start('th'), /speech files are missing/);
  const shared = place(LANGUAGES_MODEL);
  await service.start('th');
  const thai = place(THAI_MODEL);
  await service.start('th');
  await service.start('ja');
  assert.deepEqual(started, [
    [shared, 'th'],
    [thai, 'th', 'transducer'],
    [shared, 'ja']
  ]);
});

test('the Thai speech files are named as reviewed, and the vowel sara am is typed as one character', () => {
  const worker = path.join(__dirname, '../src/frame/speech-worker.js');
  const engine = require.resolve('sherpa-onnx');
  const saved = { argv: process.argv, port: process.parentPort, engine: require.cache[engine] };
  const answers = [];
  let used;
  const stream = { setOption: () => assert.fail('the Thai files have no word limit'), acceptWaveform() {}, free() {} };
  const recognizer = { createStream: () => stream, decode() {}, getResult: () => ({ text: '\u0e0b\u0e49\u0e4d\u0e32' }) };
  try {
    require.cache[engine] = { id: engine, filename: engine, loaded: true, exports: { createOfflineRecognizer: ({ modelConfig }) => { used = modelConfig; return recognizer; } } };
    process.argv = [process.argv[0], worker, 'folder', 'th', 'transducer'];
    process.parentPort = Object.assign(new EventEmitter(), { postMessage: answer => answers.push(answer) });
    delete require.cache[require.resolve(worker)];
    require(worker);
    process.parentPort.emit('message', { data: { id: 1, samples: new Float32Array(1600) } });
    assert.deepEqual(answers, [{ id: 1, text: '\u0e0b\u0e49\u0e33' }]);
    assert.deepEqual([...Object.values(used.transducer), used.tokens].map(name => path.basename(name)).sort(), THAI_MODEL.files.map(({ name }) => name).sort());
  } finally {
    process.argv = saved.argv;
    process.parentPort = saved.port;
    delete require.cache[require.resolve(worker)];
    if (saved.engine) require.cache[engine] = saved.engine;
    else delete require.cache[engine];
  }
});

test("words are spaced the way each language writes, and noise labels are not typed", () => {
  assert.equal(spaceBefore("Hallo", "Welt"), " ");
  assert.equal(spaceBefore("Hallo ", "Welt"), "");
  assert.equal(spaceBefore("", "Welt"), "");
  assert.equal(spaceBefore("안녕", "하세요"), " ");
  assert.equal(spaceBefore("こんにちは。", "元気です"), "");
  assert.equal(spaceBefore("สวัสดี", "ครับ"), "");
  assert.deepEqual(readPhrase("[Musik]"), {});
  assert.deepEqual(readPhrase("(音楽)"), {});
  assert.deepEqual(readPhrase("Guten Tag (heute)"), {
    text: "Guten Tag (heute)",
  });
});

test('a stuck repeat is typed once, and ordinary repeats are left alone', () => {
  const typed = heard => readPhrase(heard).text;
  // What the speech files wrote for unclear sound.
  assert.equal(typed(`아, 넌 하세요. ${'오, '.repeat(40)}오`), '아, 넌 하세요. 오');
  assert.equal(typed(`Ви не рано, то ${'пепи '.repeat(17)}п`), 'Ви не рано, то пепи');
  assert.equal(typed(`mon chapeau ${'de la pire '.repeat(12)}de`), 'mon chapeau de la pire');
  for (const words of ['No, no, no, no, no.', 'ha ha ha ha', 'one two one two one two', '1 1 1 1 1 2', '早上好，今天我们去市场。']) assert.equal(typed(words), words);
  const began = Date.now();
  typed(`${'a b '.repeat(400)}x`);
  typed('ab'.repeat(900));
  assert.ok(Date.now() - began < 1000, 'long text must not hold the window up');
});

test('long phrases may finish in every language, and English keeps its own speech files', () => {
  const worker = path.join(__dirname, '../src/frame/speech-worker.js');
  const engine = require.resolve('sherpa-onnx');
  const saved = { argv: process.argv, port: process.parentPort, engine: require.cache[engine] };
  const optionsFor = language => {
    const options = {};
    const answers = [];
    const stream = { setOption: (key, value) => { options[key] = value; }, acceptWaveform() {}, free() {} };
    require.cache[engine] = { id: engine, filename: engine, loaded: true, exports: { createOfflineRecognizer: () => ({ createStream: () => stream, decode() {}, getResult: () => ({ text: 'words' }) }) } };
    process.argv = [process.argv[0], worker, 'folder', language];
    process.parentPort = Object.assign(new EventEmitter(), { postMessage: answer => answers.push(answer) });
    delete require.cache[require.resolve(worker)];
    require(worker);
    process.parentPort.emit('message', { data: { id: 1, samples: new Float32Array(1600) } });
    assert.deepEqual(answers, [{ id: 1, text: 'words' }]);
    return options;
  };
  try {
    for (const { code } of LANGUAGES) assert.deepEqual(optionsFor(code), code === 'en' ? {} : { max_tokens_per_second: '15' }, code);
  } finally {
    process.argv = saved.argv;
    process.parentPort = saved.port;
    delete require.cache[require.resolve(worker)];
    if (saved.engine) require.cache[engine] = saved.engine;
    else delete require.cache[engine];
  }
});

test('dictation stays on this computer', () => {
  for (const file of ['frame-dictation', 'speech-worker', 'speech-service', 'speech-capture-worklet', 'speech-segmenter'].map(name => `src/frame/${name}.js`)) {
    assert.doesNotMatch(read(file), /https?:|fetch\(|XMLHttpRequest|WebSocket|writeFile|MediaRecorder|localStorage/, file);
  }
  assert.equal(JSON.parse(read('package.json')).dependencies['sherpa-onnx'], '2.0.4');
  for (const model of [MODEL, LANGUAGES_MODEL, THAI_MODEL]) assert.match(model.archive.sha256, /^[a-f0-9]{64}$/);
  assert.match(read('electron-builder.app.config.js'), /NSMicrophoneUsageDescription/);
  assert.match(read('electron-builder.app.config.js'), /to: 'speech-model'/);
});
