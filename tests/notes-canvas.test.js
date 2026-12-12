'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Canvas = require('../src/notes-canvas');

test('normalises missing canvas geometry to the standard container size', () => {
  assert.deepEqual(Canvas.normaliseRect(), { x: 24, y: 24, width: 560, height: 360 });
});

test('normalises canvas geometry from persisted data and clamps unsafe bounds', () => {
  assert.deepEqual(
    Canvas.normaliseRect({ x: '-20', y: '20099', width: '80', height: '2200' }),
    { x: 0, y: 20000, width: 160, height: 2000 }
  );
});

test('moves containers without allowing negative or unbounded coordinates', () => {
  assert.deepEqual(
    Canvas.moveRect({ x: 8, y: 12, width: 560, height: 360 }, -40, 35),
    { x: 0, y: 47, width: 560, height: 360 }
  );
  assert.deepEqual(
    Canvas.moveRect({ x: 19995, y: 19995, width: 560, height: 360 }, 100, 100),
    { x: 20000, y: 20000, width: 560, height: 360 }
  );
});

test('resizes containers within the supported minimum and maximum dimensions', () => {
  assert.deepEqual(
    Canvas.resizeRect({ x: 24, y: 24, width: 560, height: 360 }, -900, -900),
    { x: 24, y: 24, width: 160, height: 100 }
  );
  assert.deepEqual(
    Canvas.resizeRect({ x: 24, y: 24, width: 560, height: 360 }, 4000, 4000),
    { x: 24, y: 24, width: 2400, height: 2000 }
  );
});

test('places new containers with a predictable offset and enforces the page limit', () => {
  assert.deepEqual(Canvas.nextRect(0), { x: 24, y: 24, width: 560, height: 360 });
  assert.deepEqual(Canvas.nextRect(3), { x: 108, y: 108, width: 560, height: 360 });
  assert.equal(Canvas.canAddBlock(99), true);
  assert.equal(Canvas.canAddBlock(100), false);
  assert.equal(Canvas.canAddBlock(-1), false);
});
