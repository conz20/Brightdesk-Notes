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


  /*
   * Automatic shape recognition adapted from NoteCraft's
   * crates/ink/src/recognise.rs (AlienTech Software and NoteCraft contributors).
   * The source project offers MIT OR Apache-2.0; this Brightdesk port uses MIT.
   * The upstream MIT notice is reproduced in THIRD_PARTY_NOTICES.md.
   * This port is modified for Brightdesk's normalised canvas points and JavaScript runtime.
   */
  const AUTO_RECOGNISED_TYPES = Object.freeze(['line', 'rectangle', 'ellipse', 'triangle']);
  const MIN_RECOGNISED_LENGTH = 24;
  const MAX_RECOGNITION_POINTS = 2000;

  function distanceBetween(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  }

  function distanceToSegment(point, start, end) {
    const dx = end[0] - start[0], dy = end[1] - start[1];
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared <= Number.EPSILON) return distanceBetween(point, start);
    const ratio = Math.max(0, Math.min(1,
      ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / lengthSquared
    ));
    return distanceBetween(point, [start[0] + dx * ratio, start[1] + dy * ratio]);
  }

  function simplifyOpenPath(points, tolerance) {
    if (points.length <= 2) return points.map(point => [...point]);
    const keep = new Uint8Array(points.length);
    keep[0] = 1;
    keep[points.length - 1] = 1;
    const pending = [[0, points.length - 1]];
    while (pending.length) {
      const [startIndex, endIndex] = pending.pop();
      let bestIndex = -1, bestDistance = tolerance;
      for (let index = startIndex + 1; index < endIndex; index += 1) {
        const distance = distanceToSegment(points[index], points[startIndex], points[endIndex]);
        if (distance > bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      }
      if (bestIndex >= 0) {
        keep[bestIndex] = 1;
        pending.push([startIndex, bestIndex], [bestIndex, endIndex]);
      }
    }
    return points.filter((point, index) => keep[index]).map(point => [...point]);
  }

  function simplifyClosedPath(points, tolerance) {
    if (!Array.isArray(points) || points.length < 4) return [];
    let farIndex = 0, farDistance = 0;
    for (let index = 1; index < points.length; index += 1) {
      const distance = distanceBetween(points[index], points[0]);
      if (distance > farDistance) {
        farDistance = distance;
        farIndex = index;
      }
    }
    const firstArc = simplifyOpenPath(points.slice(0, farIndex + 1), tolerance);
    firstArc.pop();
    const secondArcSource = points.slice(farIndex).map(point => [...point]);
    secondArcSource.push([...points[0]]);
    const secondArc = simplifyOpenPath(secondArcSource, tolerance);
    secondArc.pop();
    const corners = [...firstArc, ...secondArc];
    if (corners.length >= 4) {
      return corners.filter((point, index) => {
        const previous = corners[(index + corners.length - 1) % corners.length];
        const next = corners[(index + 1) % corners.length];
        return distanceToSegment(point, previous, next) > tolerance;
      });
    }
    return corners;
  }

  function snapBoundsToSquare(bounds, canvasWidth, canvasHeight) {
    const { left, top, right, bottom } = bounds;
    const width = right - left, height = bottom - top;
    const aspect = width / Math.max(height, Number.EPSILON);
    if (aspect < 0.85 || aspect > 1.18) return { left, top, right, bottom };
    const side = (width + height) / 2;
    const centreX = (left + right) / 2, centreY = (top + bottom) / 2;
    let nextLeft = centreX - side / 2, nextRight = centreX + side / 2;
    let nextTop = centreY - side / 2, nextBottom = centreY + side / 2;
    if (nextLeft < 0) { nextRight -= nextLeft; nextLeft = 0; }
    if (nextRight > canvasWidth) { nextLeft -= nextRight - canvasWidth; nextRight = canvasWidth; }
    if (nextTop < 0) { nextBottom -= nextTop; nextTop = 0; }
    if (nextBottom > canvasHeight) { nextTop -= nextBottom - canvasHeight; nextBottom = canvasHeight; }
    return {
      left: Math.max(0, nextLeft), top: Math.max(0, nextTop),
      right: Math.min(canvasWidth, nextRight), bottom: Math.min(canvasHeight, nextBottom)
    };
  }

  function recognisedResult(type, points, canvasWidth, canvasHeight) {
    return {
      type,
      points: points.map(([x, y]) => [
        Number(Math.max(0, Math.min(1, x / canvasWidth)).toFixed(6)),
        Number(Math.max(0, Math.min(1, y / canvasHeight)).toFixed(6))
      ])
    };
  }

  /**
   * Strictly recognises one hand-drawn line, page-aligned rectangle, ellipse or triangle.
   * Input points are normalised to 0..1; width/height restore their page-pixel proportions.
   * Unclear marks are returned as null so handwriting is never silently reshaped.
   */
  function recogniseHandDrawnShape(points, dimensions = {}) {
    if (!Array.isArray(points) || points.length < 4 || points.length > MAX_RECOGNITION_POINTS) return null;
    const canvasWidth = Number(dimensions.width);
    const canvasHeight = Number(dimensions.height);
    if (!Number.isFinite(canvasWidth) || !Number.isFinite(canvasHeight) ||
        canvasWidth <= 0 || canvasHeight <= 0 || canvasWidth > 100000 || canvasHeight > 100000) return null;
    if (points.some(point => !Array.isArray(point) || point.length !== 2 ||
        !point.every(value => Number.isFinite(value) && value >= 0 && value <= 1))) return null;

    const pixelPoints = points.map(([x, y]) => [x * canvasWidth, y * canvasHeight]);
    const first = pixelPoints[0], last = pixelPoints[pixelPoints.length - 1];
    let length = 0;
    for (let index = 1; index < pixelPoints.length; index += 1) {
      length += distanceBetween(pixelPoints[index - 1], pixelPoints[index]);
    }
    if (length < MIN_RECOGNISED_LENGTH) return null;

    let minX = first[0], minY = first[1], maxX = first[0], maxY = first[1];
    for (const [x, y] of pixelPoints) {
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    const diagonal = Math.hypot(maxX - minX, maxY - minY);

    // A line must stay close to its end-to-end chord and must not double back over itself.
    const chord = distanceBetween(first, last);
    if (chord >= MIN_RECOGNISED_LENGTH) {
      let greatestOffset = 0;
      for (const point of pixelPoints) greatestOffset = Math.max(greatestOffset, distanceToSegment(point, first, last));
      if (greatestOffset <= Math.max(chord * 0.05, 2.5) && length <= chord * 1.12) {
        return recognisedResult('line', [first, last], canvasWidth, canvasHeight);
      }
    }

    // A closed shape must return near its start and have a meaningful two-dimensional size.
    if (chord > diagonal * 0.2 || maxX - minX < MIN_RECOGNISED_LENGTH / 2 ||
        maxY - minY < MIN_RECOGNISED_LENGTH / 2) return null;

    // Rectangle: every point hugs an axis-aligned edge, and all four corners were visited.
    const nearEdge = ([x, y]) => Math.min(
      Math.abs(x - minX), Math.abs(x - maxX), Math.abs(y - minY), Math.abs(y - maxY)
    );
    const slack = Math.max(diagonal * 0.06, 3);
    let edgeOffset = 0;
    for (const point of pixelPoints) edgeOffset = Math.max(edgeOffset, nearEdge(point));
    const corners = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]];
    const visitedCorners = corners.every(corner =>
      pixelPoints.some(point => distanceBetween(point, corner) <= diagonal * 0.12)
    );
    if (edgeOffset <= slack && visitedCorners) {
      const box = snapBoundsToSquare(
        { left: minX, top: minY, right: maxX, bottom: maxY },
        canvasWidth, canvasHeight
      );
      return recognisedResult('rectangle', [
        [box.left, box.top], [box.right, box.top],
        [box.right, box.bottom], [box.left, box.bottom], [box.left, box.top]
      ], canvasWidth, canvasHeight);
    }

    // Ellipse: stay close to the fitted ellipse and travel at least 85% around it.
    const centreX = (minX + maxX) / 2, centreY = (minY + maxY) / 2;
    const radiusX = (maxX - minX) / 2, radiusY = (maxY - minY) / 2;
    let worstRadialError = 0, totalTurn = 0;
    const angles = pixelPoints.map(([x, y]) =>
      Math.atan2((y - centreY) / radiusY, (x - centreX) / radiusX)
    );
    for (let index = 0; index < pixelPoints.length; index += 1) {
      const [x, y] = pixelPoints[index];
      const radial = Math.sqrt(((x - centreX) / radiusX) ** 2 + ((y - centreY) / radiusY) ** 2);
      worstRadialError = Math.max(worstRadialError, Math.abs(radial - 1));
      if (index > 0) {
        let delta = angles[index] - angles[index - 1];
        if (delta > Math.PI) delta -= Math.PI * 2;
        else if (delta < -Math.PI) delta += Math.PI * 2;
        totalTurn += delta;
      }
    }
    if (worstRadialError <= 0.2 && Math.abs(totalTurn) >= Math.PI * 2 * 0.85) {
      const box = snapBoundsToSquare(
        { left: minX, top: minY, right: maxX, bottom: maxY },
        canvasWidth, canvasHeight
      );
      const ellipsePoints = Array.from({ length: 32 }, (_, index) => {
        const angle = -Math.PI / 2 + Math.PI * 2 * index / 32;
        return [
          (box.left + box.right) / 2 + Math.cos(angle) * (box.right - box.left) / 2,
          (box.top + box.bottom) / 2 + Math.sin(angle) * (box.bottom - box.top) / 2
        ];
      });
      ellipsePoints.push([...ellipsePoints[0]]);
      return recognisedResult('ellipse', ellipsePoints, canvasWidth, canvasHeight);
    }

    // Triangle: reduce a closed path to three corners and check every reading against a side.
    const triangleCorners = simplifyClosedPath(pixelPoints, slack);
    if (triangleCorners.length === 3) {
      const [a, b, c] = triangleCorners;
      let sideOffset = 0;
      for (const point of pixelPoints) {
        sideOffset = Math.max(sideOffset, Math.min(
          distanceToSegment(point, a, b),
          distanceToSegment(point, b, c),
          distanceToSegment(point, c, a)
        ));
      }
      const shortestSide = Math.min(
        distanceBetween(a, b), distanceBetween(b, c), distanceBetween(c, a)
      );
      if (sideOffset <= slack && shortestSide >= diagonal * 0.2) {
        return recognisedResult('triangle', [a, b, c, a], canvasWidth, canvasHeight);
      }
    }
    return null;
  }

  const api = Object.freeze({ listShapeTypes, createShapePoints, recogniseHandDrawnShape });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesShapes = api;
})(typeof window !== 'undefined' ? window : globalThis);
