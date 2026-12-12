'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Shapes = require('../src/notes-shapes');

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

test('returns independent point data and rejects unknown shapes', () => {
  const first = Shapes.createShapePoints('rectangle');
  first[0][0] = 0.99;
  assert.notEqual(Shapes.createShapePoints('rectangle')[0][0], 0.99);
  assert.throws(() => Shapes.createShapePoints('star'), /unsupported shape/i);
});
