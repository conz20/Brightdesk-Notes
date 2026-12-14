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


test('lasso selection finds strokes inside and crossing the selection polygon', () => {
  const strokes = [
    { points: [[0.3, 0.3], [0.4, 0.4]] },
    { points: [[0.1, 0.5], [0.9, 0.5]] },
    { points: [[0.05, 0.05], [0.1, 0.1]] }
  ];
  const polygon = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]];
  assert.deepEqual(Canvas.selectStrokesInPolygon(strokes, polygon), [0, 1]);
});

test('lasso selection requires a valid bounded polygon', () => {
  assert.throws(() => Canvas.selectStrokesInPolygon([], [[0, 0], [1, 1]]), /at least three points/i);
  assert.throws(() => Canvas.selectStrokesInPolygon([], [[0, 0], [1, 0], [1.1, 1]]), /normalised/i);
  const tooMany = Array.from({ length: Canvas.MAX_LASSO_POINTS + 1 }, (_, index) => [index % 2, (index % 3) / 3]);
  assert.throws(() => Canvas.selectStrokesInPolygon([], tooMany), /limit/i);
});

test('calculates a bounding rectangle for selected strokes', () => {
  const strokes = [
    { points: [[0.2, 0.3], [0.4, 0.5]] },
    { points: [[0.6, 0.4], [0.7, 0.8]] }
  ];
  assert.deepEqual(Canvas.getStrokeBounds(strokes, [0, 1]), {
    minX: 0.2, minY: 0.3, maxX: 0.7, maxY: 0.8,
    x: 0.2, y: 0.3, width: 0.5, height: 0.5
  });
});

test('translates selected strokes together while preserving their relative geometry', () => {
  const strokes = [
    { color: '#287fa5', width: 2, points: [[0.2, 0.2], [0.4, 0.4]] },
    { color: '#111111', width: 4, points: [[0.5, 0.3], [0.6, 0.4]] },
    { color: '#ffffff', width: 1, points: [[0.9, 0.9], [1, 1]] }
  ];
  const result = Canvas.translateStrokes(strokes, [0, 1], 0.1, 0.2);
  assert.deepEqual(result.updates, [
    { index: 0, points: [[0.3, 0.4], [0.5, 0.6]] },
    { index: 1, points: [[0.6, 0.5], [0.7, 0.6]] }
  ]);
  assert.equal(strokes[0].color, '#287fa5');
  assert.equal(strokes[2].points[0][0], 0.9);
});

test('clamps a multi-stroke move as one group without distorting the selected strokes', () => {
  const strokes = [
    { points: [[0.8, 0.2], [0.9, 0.3]] },
    { points: [[0.95, 0.4], [1, 0.5]] }
  ];
  const result = Canvas.translateStrokes(strokes, [0, 1], 0.2, 0);
  assert.equal(result.deltaX, 0);
  assert.deepEqual(result.updates[0].points, strokes[0].points);
  assert.deepEqual(result.updates[1].points, strokes[1].points);
});

test('rejects invalid stroke indexes and non-finite selection offsets', () => {
  const strokes = [{ points: [[0.1, 0.1], [0.2, 0.2]] }];
  assert.throws(() => Canvas.translateStrokes(strokes, [4], 0.1, 0.1), /valid stroke indexes/i);
  assert.throws(() => Canvas.translateStrokes(strokes, [0], Infinity, 0), /finite/i);
});


test('scales a selected stroke group proportionally around its shared centre', () => {
  const strokes = [
    { points: [[0.3, 0.4], [0.5, 0.6]] },
    { points: [[0.5, 0.5], [0.7, 0.6]] },
    { points: [[0.9, 0.9], [1, 1]] }
  ];
  const result = Canvas.scaleStrokes(strokes, [0, 1], 1.5);
  assert.equal(result.factor, 1.5);
  assert.deepEqual(result.updates, [
    { index: 0, points: [[0.2, 0.35], [0.5, 0.65]] },
    { index: 1, points: [[0.5, 0.5], [0.8, 0.65]] }
  ]);
  assert.equal(strokes[2].points[0][0], 0.9);
});

test('limits group scaling so selected strokes remain inside the page', () => {
  const strokes = [{ points: [[0.8, 0.3], [1, 0.7]] }];
  const result = Canvas.scaleStrokes(strokes, [0], 2);
  assert.equal(result.factor, 1);
  assert.deepEqual(result.updates[0].points, strokes[0].points);
});

test('rotates selected strokes about their shared centre', () => {
  const strokes = [
    { points: [[0.3, 0.4], [0.5, 0.6]] },
    { points: [[0.5, 0.5], [0.7, 0.6]] }
  ];
  const result = Canvas.rotateStrokes(strokes, [0, 1], 90);
  assert.deepEqual(result.updates, [
    { index: 0, points: [[0.6, 0.3], [0.4, 0.5]] },
    { index: 1, points: [[0.5, 0.5], [0.4, 0.7]] }
  ]);
});

test('fits rotated groups back inside the page without cropping points', () => {
  const strokes = [{ points: [[0.2, 0.1], [0.3, 0.9]] }];
  const result = Canvas.rotateStrokes(strokes, [0], 90);
  assert.ok(result.fit < 1);
  for (const point of result.updates[0].points) {
    assert.ok(point[0] >= 0 && point[0] <= 1);
    assert.ok(point[1] >= 0 && point[1] <= 1);
  }
});

test('rejects invalid scaling and rotation values', () => {
  const strokes = [{ points: [[0.2, 0.2], [0.3, 0.3]] }];
  assert.throws(() => Canvas.scaleStrokes(strokes, [0], 0), /scale/i);
  assert.throws(() => Canvas.rotateStrokes(strokes, [0], 0), /rotation/i);
  assert.throws(() => Canvas.rotateStrokes(strokes, [0], 361), /rotation/i);
});

test('restyles selected strokes without changing their geometry or unselected strokes', () => {
  const strokes = [
    { color: '#287fa5', width: 2, points: [[0.1, 0.2], [0.3, 0.4]] },
    { color: '#111111', width: 4, points: [[0.6, 0.7], [0.8, 0.9]] }
  ];
  const result = Canvas.restyleStrokes(strokes, [0], '#ff8800', 6);
  assert.deepEqual(result.updates, [{ index: 0, color: '#ff8800', width: 6 }]);
  assert.deepEqual(strokes[0].points, [[0.1, 0.2], [0.3, 0.4]]);
  assert.deepEqual(result.updates.map(update => update.index), [0]);
});

test('rejects invalid ink restyling selections, colours and widths', () => {
  const strokes = [{ color: '#287fa5', width: 2, points: [[0.1, 0.2], [0.3, 0.4]] }];
  assert.throws(() => Canvas.restyleStrokes(strokes, [], '#ff8800', 4), /selection/i);
  assert.throws(() => Canvas.restyleStrokes(strokes, [1], '#ff8800', 4), /stroke indexes/i);
  assert.throws(() => Canvas.restyleStrokes(strokes, [0], 'orange', 4), /colour/i);
  assert.throws(() => Canvas.restyleStrokes(strokes, [0], '#ff8800', 21), /width/i);
});
