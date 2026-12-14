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

  const MAX_LASSO_POINTS = 512;

  function isNormalisedPoint(point) {
    return Array.isArray(point) && point.length === 2 &&
      point.every(value => Number.isFinite(value) && value >= 0 && value <= 1);
  }

  function pointOnSegment(point, start, end) {
    const cross = (point[1] - start[1]) * (end[0] - start[0]) -
      (point[0] - start[0]) * (end[1] - start[1]);
    if (Math.abs(cross) > 1e-9) return false;
    const dot = (point[0] - start[0]) * (end[0] - start[0]) +
      (point[1] - start[1]) * (end[1] - start[1]);
    if (dot < 0) return false;
    const lengthSquared = (end[0] - start[0]) ** 2 + (end[1] - start[1]) ** 2;
    return dot <= lengthSquared;
  }

  function pointInPolygon(point, polygon) {
    let inside = false;
    for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
      const a = polygon[previous], b = polygon[index];
      if (pointOnSegment(point, a, b)) return true;
      const crosses = (b[1] > point[1]) !== (a[1] > point[1]) &&
        point[0] < ((a[0] - b[0]) * (point[1] - b[1])) / (a[1] - b[1]) + b[0];
      if (crosses) inside = !inside;
    }
    return inside;
  }

  function orientation(a, b, c) {
    const value = (b[1] - a[1]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[1] - b[1]);
    return Math.abs(value) <= 1e-9 ? 0 : value > 0 ? 1 : 2;
  }

  function segmentsIntersect(a, b, c, d) {
    const first = orientation(a, b, c);
    const second = orientation(a, b, d);
    const third = orientation(c, d, a);
    const fourth = orientation(c, d, b);
    if (first !== second && third !== fourth) return true;
    return (first === 0 && pointOnSegment(c, a, b)) ||
      (second === 0 && pointOnSegment(d, a, b)) ||
      (third === 0 && pointOnSegment(a, c, d)) ||
      (fourth === 0 && pointOnSegment(b, c, d));
  }

  function getPointsBounds(points) {
    if (!Array.isArray(points) || !points.length) return null;
    let minX = 1, minY = 1, maxX = 0, maxY = 0;
    for (const point of points) {
      if (!isNormalisedPoint(point)) return null;
      minX = Math.min(minX, point[0]);
      minY = Math.min(minY, point[1]);
      maxX = Math.max(maxX, point[0]);
      maxY = Math.max(maxY, point[1]);
    }
    return { minX, minY, maxX, maxY };
  }

  function boundsOverlap(first, second) {
    return first.maxX >= second.minX && first.minX <= second.maxX &&
      first.maxY >= second.minY && first.minY <= second.maxY;
  }

  function strokeIntersectsPolygon(points, polygon, polygonBounds) {
    if (!Array.isArray(points) || points.length < 2) return false;
    const strokeBounds = getPointsBounds(points);
    if (!strokeBounds || !boundsOverlap(strokeBounds, polygonBounds)) return false;
    if (points.some(point => pointInPolygon(point, polygon))) return true;
    for (let pointIndex = 1; pointIndex < points.length; pointIndex += 1) {
      const start = points[pointIndex - 1], end = points[pointIndex];
      for (let edgeIndex = 0; edgeIndex < polygon.length; edgeIndex += 1) {
        if (segmentsIntersect(start, end, polygon[edgeIndex], polygon[(edgeIndex + 1) % polygon.length])) return true;
      }
    }
    return false;
  }

  function selectStrokesInPolygon(strokes, polygon) {
    if (!Array.isArray(polygon) || polygon.length < 3) {
      throw new Error('A lasso selection needs at least three points.');
    }
    if (polygon.length > MAX_LASSO_POINTS) {
      throw new Error('A lasso selection exceeds the point limit.');
    }
    const polygonBounds = getPointsBounds(polygon);
    if (!polygonBounds) {
      throw new Error('Lasso points must use normalised coordinates between 0 and 1.');
    }
    if (!Array.isArray(strokes)) return [];
    return strokes.reduce((selected, stroke, index) => {
      if (strokeIntersectsPolygon(stroke?.points, polygon, polygonBounds)) selected.push(index);
      return selected;
    }, []);
  }

  function getStrokeBounds(strokes, indexes) {
    if (!Array.isArray(strokes) || !Array.isArray(indexes) || !indexes.length) return null;
    const selected = [...new Set(indexes)];
    if (selected.some(index => !Number.isInteger(index) || index < 0 || index >= strokes.length)) {
      throw new Error('Selection contains invalid stroke indexes.');
    }
    let minX = 1, minY = 1, maxX = 0, maxY = 0, pointCount = 0;
    for (const index of selected) {
      const points = strokes[index]?.points;
      if (!Array.isArray(points)) continue;
      for (const point of points) {
        if (!isNormalisedPoint(point)) return null;
        pointCount += 1;
        minX = Math.min(minX, point[0]);
        minY = Math.min(minY, point[1]);
        maxX = Math.max(maxX, point[0]);
        maxY = Math.max(maxY, point[1]);
      }
    }
    if (!pointCount) return null;
    return { minX, minY, maxX, maxY, x: minX, y: minY, width: Number((maxX - minX).toFixed(6)), height: Number((maxY - minY).toFixed(6)) };
  }

  function translateStrokes(strokes, indexes, deltaX, deltaY) {
    if (!Array.isArray(strokes) || !Array.isArray(indexes) || !indexes.length) {
      throw new Error('Move selection requires valid stroke indexes.');
    }
    if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) {
      throw new Error('Move selection offsets must be finite.');
    }
    const selected = [...new Set(indexes)];
    if (selected.some(index => !Number.isInteger(index) || index < 0 || index >= strokes.length)) {
      throw new Error('Move selection contains invalid stroke indexes.');
    }
    const bounds = getStrokeBounds(strokes, selected);
    if (!bounds) throw new Error('Move selection contains no valid stroke points.');
    const appliedX = Math.max(-bounds.minX, Math.min(1 - bounds.maxX, deltaX));
    const appliedY = Math.max(-bounds.minY, Math.min(1 - bounds.maxY, deltaY));
    const updates = selected.map(index => ({
      index,
      points: strokes[index].points.map(point => [Number((point[0] + appliedX).toFixed(6)), Number((point[1] + appliedY).toFixed(6))])
    }));
    return { updates, deltaX: appliedX, deltaY: appliedY };
  }

  function canAddBlock(existingCount) {
    return Number.isInteger(existingCount) && existingCount >= 0 && existingCount < MAX_CANVAS_BLOCKS;
  }

  function roundedPoint(x, y) {
    return [Number(x.toFixed(6)), Number(y.toFixed(6))];
  }

  function transformSelectedPoints(strokes, indexes, transform) {
    if (!Array.isArray(strokes) || !Array.isArray(indexes) || !indexes.length) {
      throw new Error('A drawing selection is required.');
    }
    const selected = [...new Set(indexes)];
    if (selected.some(index => !Number.isInteger(index) || index < 0 || index >= strokes.length)) {
      throw new Error('Selection contains invalid stroke indexes.');
    }
    const bounds = getStrokeBounds(strokes, selected);
    if (!bounds) throw new Error('The drawing selection has no valid points.');
    const points = selected.flatMap(index => strokes[index].points);
    const centreX = (bounds.minX + bounds.maxX) / 2;
    const centreY = (bounds.minY + bounds.maxY) / 2;
    const transformed = points.map(point => transform(point, centreX, centreY));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const point of transformed) {
      if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
        throw new Error('The transformed drawing is invalid.');
      }
      minX = Math.min(minX, point[0]);
      minY = Math.min(minY, point[1]);
      maxX = Math.max(maxX, point[0]);
      maxY = Math.max(maxY, point[1]);
    }
    const nextBounds = { minX, minY, maxX, maxY };
    return { selected, transformed, bounds, centreX, centreY, nextBounds };
  }

  function scaleStrokes(strokes, indexes, factor) {
    if (!Number.isFinite(factor) || factor < 0.5 || factor > 2) {
      throw new Error('Drawing scale must be between 0.5 and 2.');
    }
    const result = transformSelectedPoints(strokes, indexes, (point, cx, cy) => [
      cx + (point[0] - cx) * factor,
      cy + (point[1] - cy) * factor
    ]);
    let appliedFactor = factor;
    const halfWidth = (result.bounds.maxX - result.bounds.minX) / 2;
    const halfHeight = (result.bounds.maxY - result.bounds.minY) / 2;
    if (halfWidth > 0) appliedFactor = Math.min(appliedFactor,
      Math.min(result.centreX, 1 - result.centreX) / halfWidth);
    if (halfHeight > 0) appliedFactor = Math.min(appliedFactor,
      Math.min(result.centreY, 1 - result.centreY) / halfHeight);
    appliedFactor = Math.max(0, appliedFactor);

    const updates = result.selected.map(index => ({
      index,
      points: strokes[index].points.map(point => roundedPoint(
        result.centreX + (point[0] - result.centreX) * appliedFactor,
        result.centreY + (point[1] - result.centreY) * appliedFactor
      ))
    }));
    return { updates, factor: appliedFactor };
  }

  function rotateStrokes(strokes, indexes, degrees) {
    if (!Number.isFinite(degrees) || Math.abs(degrees) > 360 || degrees === 0) {
      throw new Error('Drawing rotation must be between -360 and 360 degrees.');
    }
    const radians = degrees * Math.PI / 180;
    const cosine = Math.cos(radians), sine = Math.sin(radians);
    const result = transformSelectedPoints(strokes, indexes, (point, cx, cy) => {
      const dx = point[0] - cx, dy = point[1] - cy;
      return [cx + dx * cosine - dy * sine, cy + dx * sine + dy * cosine];
    });
    const halfWidth = (result.nextBounds.maxX - result.nextBounds.minX) / 2;
    const halfHeight = (result.nextBounds.maxY - result.nextBounds.minY) / 2;
    let fit = 1;
    if (halfWidth > 0) fit = Math.min(fit, Math.min(result.centreX, 1 - result.centreX) / halfWidth);
    if (halfHeight > 0) fit = Math.min(fit, Math.min(result.centreY, 1 - result.centreY) / halfHeight);
    fit = Math.max(0, fit);

    const updates = result.selected.map(index => ({
      index,
      points: strokes[index].points.map(point => {
        const dx = point[0] - result.centreX, dy = point[1] - result.centreY;
        return roundedPoint(
          result.centreX + (dx * cosine - dy * sine) * fit,
          result.centreY + (dx * sine + dy * cosine) * fit
        );
      })
    }));
    return { updates, fit };
  }


  function restyleStrokes(strokes, indexes, color, width) {
    if (!Array.isArray(strokes) || !Array.isArray(indexes) || !indexes.length) {
      throw new Error('A drawing selection is required to restyle ink.');
    }
    if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) {
      throw new Error('Ink colour must be a six-digit HEX colour.');
    }
    if (!Number.isFinite(width) || width < 1 || width > 20) {
      throw new Error('Ink width must be between 1 and 20.');
    }
    const selected = [...new Set(indexes)];
    if (selected.some(index => !Number.isInteger(index) || index < 0 || index >= strokes.length)) {
      throw new Error('Restyle selection contains invalid stroke indexes.');
    }
    return {
      updates: selected.map(index => ({ index, color: color.toLowerCase(), width }))
    };
  }

  const api = Object.freeze({
    MAX_CANVAS_BLOCKS,
    DEFAULT_CANVAS_RECT,
    normaliseRect,
    moveRect,
    resizeRect,
    nextRect,
    canAddBlock,
    MAX_LASSO_POINTS,
    selectStrokesInPolygon,
    getStrokeBounds,
    translateStrokes,
    scaleStrokes,
    rotateStrokes,
    restyleStrokes
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesCanvas = api;
})(typeof window !== 'undefined' ? window : globalThis);
