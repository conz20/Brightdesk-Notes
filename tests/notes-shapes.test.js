'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Shapes = require('../native/notecraft/notes-shapes');

const TYPES = ['rectangle', 'ellipse', 'triangle', 'diamond', 'line', 'arrow'];

test('lists the six supported local drawing shapes', () => {
  assert.deepEqual(Shapes.listShapeTypes(), TYPES);
});

test('generates valid, bounded normalised points for each shape', () => {
  for (const type of TYPES) {
    const points = Shapes.createShapePoints(type);
    assert.ok(Array.isArray(points) && points.length >= 2, type + ' needs at least two points');
    for (const point of points) {
      assert.equal(point.length, 2, type + ' point must have two coordinates');
      assert.ok(point.every(value => Number.isFinite(value) && value >= 0 && value <= 1), type + ' point must be within the drawing canvas');
    }
  }
});

test('closes polygon and ellipse outlines without closing a straight line', () => {
  for (const type of ['rectangle', 'ellipse', 'triangle', 'diamond']) {
    const points = Shapes.createShapePoints(type);
    assert.deepEqual(points[0], points[points.length - 1], type + ' outline must be closed');
  }
  const line = Shapes.createShapePoints('line');
  assert.notDeepEqual(line[0], line[line.length - 1]);
});



function walkShape(points, step = 4) {
  const output = [];
  for (const [start, end] of points.slice(1).map((point, index) => [points[index], point])) {
    const distance = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const count = Math.max(1, Math.ceil(distance / step));
    for (let index = 0; index < count; index += 1) {
      const ratio = index / count;
      output.push([start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio]);
    }
  }
  output.push(points[points.length - 1]);
  return output;
}

function handDraw(points) {
  const wobble = [0, 0.8, -0.6, 0.5, -0.9];
  return points.map(([x, y], index) => {
    const drift = wobble[index % wobble.length] * 0.5;
    return [(x + drift) / 600, (y + wobble[index % wobble.length]) / 320];
  });
}

const CANVAS = { width: 600, height: 320 };

test('recognises a lightly wobbled straight line and keeps its endpoints', () => {
  const points = handDraw(walkShape([[10, 10], [200, 60]]));
  const original = structuredClone(points);
  const result = Shapes.recogniseHandDrawnShape(points, CANVAS);
  assert.equal(result?.type, 'line');
  assert.ok(Math.hypot(result.points[0][0] - points[0][0], result.points[0][1] - points[0][1]) < 0.01);
  assert.ok(Math.hypot(result.points.at(-1)[0] - points.at(-1)[0], result.points.at(-1)[1] - points.at(-1)[1]) < 0.01);
  assert.deepEqual(points, original, 'recognition must not mutate the original drawing');
});

test('recognises a page-aligned hand-drawn rectangle', () => {
  const points = handDraw(walkShape([[50, 50], [250, 50], [250, 150], [50, 150], [52, 54]]));
  const result = Shapes.recogniseHandDrawnShape(points, CANVAS);
  assert.equal(result?.type, 'rectangle');
  assert.deepEqual(result.points[0], result.points.at(-1));
  assert.equal(result.points.length, 5);
});

test('recognises a hand-drawn ellipse and closes the cleaned outline', () => {
  const points = handDraw(Array.from({ length: 73 }, (_, index) => {
    const angle = index / 72 * Math.PI * 2 * 1.02;
    return [150 + 90 * Math.cos(angle), 100 + 50 * Math.sin(angle)];
  }));
  const result = Shapes.recogniseHandDrawnShape(points, CANVAS);
  assert.equal(result?.type, 'ellipse');
  assert.deepEqual(result.points[0], result.points.at(-1));
  assert.ok(result.points.length >= 24);
});

test('recognises a hand-drawn triangle and preserves its three corners', () => {
  const points = handDraw(walkShape([[100, 20], [180, 160], [20, 150], [98, 24]]));
  const result = Shapes.recogniseHandDrawnShape(points, CANVAS);
  assert.equal(result?.type, 'triangle');
  assert.equal(result.points.length, 4);
  assert.deepEqual(result.points[0], result.points.at(-1));
});

test('leaves handwriting, open loops, waves, pentagons and line scribbles unchanged', () => {
  const tick = handDraw([[20, 20], [24, 26], [32, 12], [34, 11]]);
  const wave = handDraw(Array.from({ length: 80 }, (_, index) => [10 + index * 3, 100 + 20 * Math.sin(index * 0.3)]));
  const openLoop = handDraw(Array.from({ length: 41 }, (_, index) => {
    const angle = index / 40 * Math.PI * 1.3;
    return [100 + 60 * Math.cos(angle), 100 + 60 * Math.sin(angle)];
  }));
  const pentagon = handDraw(walkShape(Array.from({ length: 6 }, (_, index) => {
    const angle = index / 5 * Math.PI * 2 - Math.PI / 2;
    return [100 + 80 * Math.cos(angle), 100 + 80 * Math.sin(angle)];
  })));
  const lineScribble = handDraw(walkShape([[20, 20], [120, 20], [30, 20], [120, 20]]));
  for (const points of [tick, wave, openLoop, pentagon, lineScribble]) {
    assert.equal(Shapes.recogniseHandDrawnShape(points, CANVAS), null);
  }
});

test('rejects malformed, too-short, oversized and out-of-bounds input', () => {
  assert.equal(Shapes.recogniseHandDrawnShape([[0, 0], [0.01, 0.01]], CANVAS), null);
  assert.equal(Shapes.recogniseHandDrawnShape([[0, 0], [0.2, 0.2], [NaN, 0.3], [0.4, 0.4]], CANVAS), null);
  assert.equal(Shapes.recogniseHandDrawnShape([[0, 0], [0.2, 0.2], [0.3, 0.3], [1.1, 0.4]], CANVAS), null);
  assert.equal(Shapes.recogniseHandDrawnShape(Array.from({ length: 5001 }, () => [0.5, 0.5]), CANVAS), null);
});

test('recognised points remain finite and within the normalised canvas', () => {
  const points = handDraw(walkShape([[50, 50], [250, 50], [250, 150], [50, 150], [52, 54]]));
  const result = Shapes.recogniseHandDrawnShape(points, CANVAS);
  assert.ok(result);
  for (const point of result.points) {
    assert.equal(point.length, 2);
    assert.ok(point.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
  }
});

test('returns independent point data and rejects unknown shapes', () => {
  const first = Shapes.createShapePoints('rectangle');
  first[0][0] = 0.99;
  assert.notEqual(Shapes.createShapePoints('rectangle')[0][0], 0.99);
  assert.throws(() => Shapes.createShapePoints('star'), /unsupported shape/i);
});
