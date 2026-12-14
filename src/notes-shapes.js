'use strict';

(function initialiseNotesShapes(root) {
  const SHAPE_TYPES = Object.freeze(['rectangle', 'ellipse', 'triangle', 'diamond', 'line', 'arrow']);
  const DEFINITIONS = Object.freeze({
    rectangle: Object.freeze([[0.2, 0.22], [0.8, 0.22], [0.8, 0.78], [0.2, 0.78], [0.2, 0.22]]),
    triangle: Object.freeze([[0.5, 0.18], [0.82, 0.78], [0.18, 0.78], [0.5, 0.18]]),
    diamond: Object.freeze([[0.5, 0.16], [0.84, 0.5], [0.5, 0.84], [0.16, 0.5], [0.5, 0.16]]),
    line: Object.freeze([[0.18, 0.5], [0.82, 0.5]]),
    arrow: Object.freeze([[0.18, 0.5], [0.82, 0.5], [0.68, 0.36], [0.82, 0.5], [0.68, 0.64]])
  });

  function listShapeTypes() {
    return [...SHAPE_TYPES];
  }

  function createShapePoints(type) {
    if (!SHAPE_TYPES.includes(type)) throw new Error('Unsupported shape. Choose one of the supported drawing shapes.');
    let source;
    if (type === 'ellipse') {
      source = Array.from({ length: 32 }, (_, index) => {
        const angle = (-Math.PI / 2) + (Math.PI * 2 * index / 32);
        return [0.5 + Math.cos(angle) * 0.32, 0.5 + Math.sin(angle) * 0.32];
      });
      source.push([source[0][0], source[0][1]]);
    } else {
      source = DEFINITIONS[type];
    }
    return source.map(point => [point[0], point[1]]);
  }

  const api = Object.freeze({ listShapeTypes, createShapePoints });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesShapes = api;
})(typeof window !== 'undefined' ? window : globalThis);
