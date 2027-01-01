'use strict';

// The sums behind reading words in pictures and handwriting: finding each line of writing, straightening it and
// turning the recogniser's answer into text. Pictures are plain RGBA pixels: { data, width, height }.
const LONGEST_SIDE = 1280;
const LINE_HEIGHT = 48;
const WIDEST_LINE = 3200;
const MOST_LINES = 400;
const MOST_PIXELS = 16_000_000;
const INK = 0.3;
const SURE = 0.5;
const GROW = 1.6;
const MEAN = [0.485, 0.456, 0.406];
const SPREAD = [0.229, 0.224, 0.225];

function checkPicture(picture) {
  const { data, width, height } = picture || {};
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > MOST_PIXELS) {
    throw new Error('That picture cannot be read.');
  }
  if (!ArrayBuffer.isView(data) || data.length !== width * height * 4) throw new Error('That picture cannot be read.');
  return picture;
}

// One colour at a place between pixels. See-through parts count as white paper.
function colourAt({ data, width, height }, x, y, into) {
  const left = Math.max(0, Math.min(width - 1, Math.floor(x)));
  const top = Math.max(0, Math.min(height - 1, Math.floor(y)));
  const right = Math.min(width - 1, left + 1);
  const bottom = Math.min(height - 1, top + 1);
  const across = Math.max(0, Math.min(1, x - left));
  const down = Math.max(0, Math.min(1, y - top));
  for (let part = 0; part < 3; part++) {
    const one = (column, row) => {
      const at = (row * width + column) * 4;
      const cover = data[at + 3] / 255;
      return data[at + part] * cover + 255 * (1 - cover);
    };
    into[part] =
      (one(left, top) * (1 - across) + one(right, top) * across) * (1 - down) + (one(left, bottom) * (1 - across) + one(right, bottom) * across) * down;
  }
}

// The whole picture, made the right size for the part that finds the lines. Colours go in as blue, green, red.
function wholePicture(picture) {
  checkPicture(picture);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const fit = side => Math.max(32, Math.round((side * scale) / 32) * 32);
  const width = fit(picture.width);
  const height = fit(picture.height);
  const size = width * height;
  const values = new Float32Array(size * 3);
  const colour = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      colourAt(picture, ((x + 0.5) * picture.width) / width - 0.5, ((y + 0.5) * picture.height) / height - 0.5, colour);
      for (let part = 0; part < 3; part++) values[part * size + y * width + x] = (colour[2 - part] / 255 - MEAN[part]) / SPREAD[part];
    }
  }
  return { values, width, height };
}

// Each patch of writing becomes a slanted box: its middle, its direction and its size, in the picture's own pixels.
function boxAround(points, sure, scaleX, scaleY) {
  const count = points.length;
  let middleX = 0;
  let middleY = 0;
  points.forEach(([x, y]) => {
    middleX += x;
    middleY += y;
  });
  middleX /= count;
  middleY /= count;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  points.forEach(([x, y]) => {
    xx += (x - middleX) ** 2;
    yy += (y - middleY) ** 2;
    xy += (x - middleX) * (y - middleY);
  });
  // A short word has no clear direction, so only long patches are turned, and never past 45 degrees.
  let turn = xx > yy * 6 ? 0.5 * Math.atan2(2 * xy, xx - yy) : 0;
  if (Math.abs(turn) > Math.PI / 4 || Math.abs(turn) < 0.01) turn = 0;
  const along = [Math.cos(turn), Math.sin(turn)];
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  points.forEach(([x, y]) => {
    const a = (x - middleX) * along[0] + (y - middleY) * along[1];
    const b = (y - middleY) * along[0] - (x - middleX) * along[1];
    left = Math.min(left, a);
    right = Math.max(right, a);
    top = Math.min(top, b);
    bottom = Math.max(bottom, b);
  });
  const width = right - left + 1;
  const height = bottom - top + 1;
  const more = (width * height * GROW) / (2 * (width + height));
  const a = (left + right) / 2;
  const b = (top + bottom) / 2;
  return {
    x: (middleX + a * along[0] - b * along[1] + 0.5) * scaleX,
    y: (middleY + a * along[1] + b * along[0] + 0.5) * scaleY,
    width: (width + more * 2) * scaleX,
    height: (height + more * 2) * scaleY,
    turn,
    sure
  };
}

// The finder answers with how likely each place is to be writing. Touching places belong to the same line.
function findLines(map, width, height, picture) {
  const seen = new Uint8Array(width * height);
  const boxes = [];
  const scaleX = picture.width / width;
  const scaleY = picture.height / height;
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start] <= INK) continue;
    const waiting = [start];
    const points = [];
    let total = 0;
    seen[start] = 1;
    while (waiting.length) {
      const at = waiting.pop();
      const x = at % width;
      const y = (at - x) / width;
      points.push([x, y]);
      total += map[at];
      for (const [nextX, nextY] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1]
      ]) {
        const next = nextY * width + nextX;
        if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height || seen[next] || map[next] <= INK) continue;
        seen[next] = 1;
        waiting.push(next);
      }
    }
    const sure = total / points.length;
    if (points.length < 12 || sure < SURE) continue;
    boxes.push(boxAround(points, sure, scaleX, scaleY));
  }
  return inReadingOrder(boxes).slice(0, MOST_LINES);
}

// Top to bottom, and left to right for pieces that sit on the same line. `row` says which line a piece is on.
function inReadingOrder(boxes) {
  const rows = [];
  boxes
    .slice()
    .sort((one, two) => one.y - two.y)
    .forEach(box => {
      const row = rows.find(list => Math.abs(list.y - box.y) < Math.min(list.height, box.height) * 0.4);
      if (row) row.boxes.push(box);
      else rows.push({ y: box.y, height: box.height, boxes: [box] });
    });
  return rows.flatMap((row, index) => row.boxes.sort((one, two) => one.x - two.x).map(box => ({ ...box, row: index })));
}

// One straightened line of writing, always the same height, for the part that reads it.
function cutLine(picture, box) {
  const width = Math.max(LINE_HEIGHT, Math.min(WIDEST_LINE, Math.round((box.width * LINE_HEIGHT) / box.height)));
  const size = width * LINE_HEIGHT;
  const values = new Float32Array(size * 3);
  const cos = Math.cos(box.turn);
  const sin = Math.sin(box.turn);
  const colour = [0, 0, 0];
  for (let y = 0; y < LINE_HEIGHT; y++) {
    const b = ((y + 0.5) / LINE_HEIGHT - 0.5) * box.height;
    for (let x = 0; x < width; x++) {
      const a = ((x + 0.5) / width - 0.5) * box.width;
      colourAt(picture, box.x + a * cos - b * sin - 0.5, box.y + a * sin + b * cos - 0.5, colour);
      for (let part = 0; part < 3; part++) values[part * size + y * width + x] = colour[2 - part] / 127.5 - 1;
    }
  }
  return { values, width, height: LINE_HEIGHT };
}

// The reader scores every letter at every step. The same letter twice in a row is one letter, and 0 means "nothing here".
function readLetters(scores, steps, choices, letters) {
  let text = '';
  let last = 0;
  let sure = 0;
  let count = 0;
  for (let step = 0; step < steps; step++) {
    let best = 0;
    let most = -Infinity;
    for (let choice = 0; choice < choices; choice++) {
      const score = scores[step * choices + choice];
      if (score > most) [most, best] = [score, choice];
    }
    if (best && best !== last) {
      text += letters[best] ?? ' ';
      sure += most;
      count++;
    }
    last = best;
  }
  return {
    text: text.normalize('NFKC').replace(/\s+/g, ' ').trim(),
    sure: count ? sure / count : 0
  };
}

// Only these letters count, each with its place across the picture. `known` holds [letter, its number].
function readPlaces(scores, steps, choices, known) {
  const found = [];
  let last = '';
  for (let step = 0; step < steps; step++) {
    let best = '';
    let most = scores[step * choices];
    for (const [letter, number] of known) {
      const score = scores[step * choices + number];
      if (score > most) [best, most] = [letter, score];
    }
    if (best && best !== last) found.push({ letter: best, at: (step + 0.5) / steps });
    last = best;
  }
  return found;
}

// The letters file has one letter on each line. The first line stands for "nothing here".
const readLetterList = text => text.replace(/\r/g, '').replace(/\n$/, '').split('\n');

// Pieces on the same line are joined with a space, and every line keeps its own line.
function joinLines(pieces) {
  const rows = new Map();
  pieces.filter(piece => piece.text).forEach(piece => rows.set(piece.row, [...(rows.get(piece.row) || []), piece.text]));
  return [...rows.values()].map(row => row.join(' ')).join('\n');
}

module.exports = {
  LINE_HEIGHT,
  LONGEST_SIDE,
  MOST_PIXELS,
  checkPicture,
  wholePicture,
  findLines,
  cutLine,
  readLetters,
  readPlaces,
  readLetterList,
  joinLines
};
