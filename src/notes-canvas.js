'use strict';

(function initialiseNotesCanvas(root) {
  const MAX_CANVAS_BLOCKS = 100;
  const DEFAULT_CANVAS_RECT = Object.freeze({ x: 24, y: 24, width: 560, height: 360 });
  const LIMITS = Object.freeze({
    x: Object.freeze([0, 20000]),
    y: Object.freeze([0, 20000]),
    width: Object.freeze([160, 2400]),
    height: Object.freeze([100, 2000])
  });

  function boundedNumber(value, fallback, minimum, maximum) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(minimum, Math.min(maximum, Math.round(parsed)));
  }

  function normaliseRect(rect = {}) {
    const value = rect && typeof rect === 'object' ? rect : {};
    return {
      x: boundedNumber(value.x, DEFAULT_CANVAS_RECT.x, ...LIMITS.x),
      y: boundedNumber(value.y, DEFAULT_CANVAS_RECT.y, ...LIMITS.y),
      width: boundedNumber(value.width, DEFAULT_CANVAS_RECT.width, ...LIMITS.width),
      height: boundedNumber(value.height, DEFAULT_CANVAS_RECT.height, ...LIMITS.height)
    };
  }

  function moveRect(rect, deltaX = 0, deltaY = 0) {
    const current = normaliseRect(rect);
    const dx = Number.isFinite(Number(deltaX)) ? Math.round(Number(deltaX)) : 0;
    const dy = Number.isFinite(Number(deltaY)) ? Math.round(Number(deltaY)) : 0;
    return normaliseRect({ ...current, x: current.x + dx, y: current.y + dy });
  }

  function resizeRect(rect, deltaWidth = 0, deltaHeight = 0) {
    const current = normaliseRect(rect);
    const dw = Number.isFinite(Number(deltaWidth)) ? Math.round(Number(deltaWidth)) : 0;
    const dh = Number.isFinite(Number(deltaHeight)) ? Math.round(Number(deltaHeight)) : 0;
    return normaliseRect({ ...current, width: current.width + dw, height: current.height + dh });
  }

  function nextRect(existingCount = 0) {
    const index = boundedNumber(existingCount, 0, 0, MAX_CANVAS_BLOCKS);
    return normaliseRect({
      x: DEFAULT_CANVAS_RECT.x + index * 28,
      y: DEFAULT_CANVAS_RECT.y + index * 28,
      width: DEFAULT_CANVAS_RECT.width,
      height: DEFAULT_CANVAS_RECT.height
    });
  }

  function canAddBlock(existingCount) {
    return Number.isInteger(existingCount) && existingCount >= 0 && existingCount < MAX_CANVAS_BLOCKS;
  }

  const api = Object.freeze({
    MAX_CANVAS_BLOCKS,
    DEFAULT_CANVAS_RECT,
    normaliseRect,
    moveRect,
    resizeRect,
    nextRect,
    canAddBlock
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesCanvas = api;
})(typeof window !== 'undefined' ? window : globalThis);
