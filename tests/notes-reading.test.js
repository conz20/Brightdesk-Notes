'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const reading = require('../src/notes-reading');
const { isValidEquationSource } = require('../src/notes-equations');
const { createReader } = require('../src/notes-reading-worker');
const { createReadingService } = require('../src/notes-reading-service');

const grey = (name, width, height) => {
  const values = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', 'notes-reading', name)));
  assert.equal(values.length, width * height);
  const data = new Uint8Array(width * height * 4);
  values.forEach((value, index) => data.set([value, value, value, 255], index * 4));
  return { data, width, height };
};

test('printed words and handwriting are read on this computer', async () => {
  const { read } = await createReader();
  assert.equal(await read(grey('printed.gray.gz', 620, 170)), 'Brightdesk Notes opening hours\nMonday to Friday 9:00 to 17:30');
  assert.equal(await read(grey('handwriting.gray.gz', 640, 210)), 'Call Ana about the garden fence\nMilk, bread, 12 eggs and tea');
  const blank = {
    data: new Uint8Array(200 * 100 * 4).fill(255),
    width: 200,
    height: 100
  };
  assert.equal(await read(blank), '');
});

test('handwritten equations are read into the notation of the equation editor', async () => {
  const { readEquation } = await createReader();
  const { formulas } = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'notes-reading', 'equations.json'), 'utf8'));
  const plain = equation => equation.replace(/\s+/g, '').replace(/([_^])\{(.)\}/g, '$1$2');
  for (const { answer, lines } of formulas) {
    const equation = await readEquation(lines);
    assert.equal(plain(equation), plain(answer));
    assert.ok(isValidEquationSource(equation), equation);
  }
  assert.equal(await readEquation([]), '');
  for (const wrong of [null, [[['a', 1]]], [[[1, NaN]]], Array(601).fill([[1, 1]])]) await assert.rejects(readEquation(wrong), /cannot be read/);
});

test('the same letter twice in a row is one letter, and a gap between them keeps both', () => {
  const letters = ['', 'a', 'b'];
  const scores = Float32Array.from([1, 1, 0, 2, 2, 0, 2].flatMap(best => [0, 1, 2].map(choice => (choice === best ? 0.9 : 0.05))));
  const { text, sure } = reading.readLetters(scores, 7, 3, letters);
  assert.equal(text, 'abb');
  assert.ok(Math.abs(sure - 0.9) < 0.001);
});

test('lines are found where the writing is, and small specks are left out', () => {
  const map = new Float32Array(64 * 64);
  for (let x = 10; x < 50; x++) for (let y = 20; y < 24; y++) map[y * 64 + x] = 0.9;
  map[5 * 64 + 5] = 0.9;
  const [line, ...others] = reading.findLines(map, 64, 64, {
    width: 128,
    height: 64
  });
  assert.equal(others.length, 0);
  assert.ok(Math.abs(line.x - 60) < 1 && Math.abs(line.y - 22) < 1, `${line.x} ${line.y}`);
  assert.ok(line.width > 80 && line.height > 4);
  assert.equal(line.turn, 0);
});

test('pieces on one line are joined and lines keep their order', () => {
  assert.equal(
    reading.joinLines([
      { text: 'Total:', row: 0 },
      { text: '14', row: 0 },
      { text: '', row: 1 },
      { text: 'Thank you', row: 2 }
    ]),
    'Total: 14\nThank you'
  );
});

test('a picture that cannot be right is refused', () => {
  for (const picture of [
    null,
    { data: new Uint8Array(4), width: 2, height: 2 },
    { data: new Uint8Array(0), width: 0, height: 5 },
    { data: [], width: 99999, height: 99999 }
  ]) {
    assert.throws(() => reading.checkPicture(picture), /cannot be read/);
  }
});

test('the reading process is shared, answers each request and goes away when it is not needed', async () => {
  const workers = [];
  const fork = () => {
    const worker = new EventEmitter();
    worker.kill = () => {
      worker.killed = true;
      worker.emit('exit');
    };
    worker.postMessage = ({ id, picture }) =>
      setImmediate(() => worker.emit('message', picture.width === 3 ? { id, error: 'no' } : { id, text: `words ${picture.width}` }));
    workers.push(worker);
    return worker;
  };
  const service = createReadingService({ fork, restAfter: 20 });
  const picture = width => ({
    data: new Uint8Array(width * 4),
    width,
    height: 1
  });
  assert.deepEqual(await Promise.all([service.read(picture(1)), service.read(picture(2))]), ['words 1', 'words 2']);
  await assert.rejects(service.read(picture(3)), /no/);
  assert.equal(workers.length, 1);
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(workers[0].killed, true);
  assert.equal(await service.read(picture(4)), 'words 4');
  assert.equal(workers.length, 2);
  await assert.rejects(service.readEquation('x'), /cannot be read/);
  const waiting = service.read(picture(5));
  service.stop();
  await assert.rejects(waiting, /stopped/);
});
