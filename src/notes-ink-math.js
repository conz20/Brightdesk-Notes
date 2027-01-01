'use strict';

// Turns handwriting into the notation of the equation editor. The pen lines show how the equation is built:
// fractions, roots, powers, and plus, minus and equals. The letters and numbers of each line are read by `readLine`.
// Places are in pixels, down is more: a pen line is a list of [x, y].
const PEN = 3.2;
const BORDER = 14;
const LINE_SIZE = 46;
const MOST_LINES = 600;
const MOST_POINTS = 60_000;
const DEEPEST = 6;

const range = (from, to) => Array.from({ length: to.charCodeAt(0) - from.charCodeAt(0) + 1 }, (_, step) => String.fromCharCode(from.charCodeAt(0) + step));
const NOTATION = Object.freeze({
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  ε: 'epsilon',
  θ: 'theta',
  λ: 'lambda',
  μ: 'mu',
  π: 'pi',
  ρ: 'rho',
  σ: 'sigma',
  τ: 'tau',
  φ: 'phi',
  ψ: 'psi',
  ω: 'omega',
  Δ: 'Delta',
  Σ: 'Sigma',
  Ω: 'Omega',
  Π: 'Pi',
  '∑': 'sum',
  '∏': 'prod',
  '∫': 'int',
  '∞': 'infty',
  '∂': 'partial',
  '→': 'to',
  '∈': 'in',
  '×': 'times',
  '÷': 'div',
  '±': 'pm',
  '≤': 'leq',
  '≥': 'geq',
  '≠': 'neq',
  '≈': 'approx',
  '·': 'cdot'
});
const LETTERS = Object.freeze([...range('0', '9'), ...range('a', 'z'), ...range('A', 'Z'), ...'+-=<>()[]|/.,!%', ...Object.keys(NOTATION)]);
// Capitals that differ from the small letter only in size.
const SAME_SHAPE = new Set('COPSUVWXZ');
const isTall = text => /^(?:[0-9]|[bdfhkl])$/.test(text) || (/^[A-Z]$/.test(text) && !SAME_SHAPE.has(text));

/* ---------- places ---------- */
const withMiddle = box => ({
  ...box,
  width: box.right - box.left,
  height: box.bottom - box.top,
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2
});

function boxOf(lines) {
  const box = {
    left: Infinity,
    right: -Infinity,
    top: Infinity,
    bottom: -Infinity
  };
  for (const line of lines) {
    for (const [x, y] of line) {
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
    }
  }
  return withMiddle(box);
}

const around = boxes =>
  withMiddle({
    left: Math.min(...boxes.map(box => box.left)),
    right: Math.max(...boxes.map(box => box.right)),
    top: Math.min(...boxes.map(box => box.top)),
    bottom: Math.max(...boxes.map(box => box.bottom))
  });
const middleOf = numbers => numbers.slice().sort((one, two) => one - two)[Math.floor(numbers.length / 2)] ?? 0;
const between = (value, from, to) => value >= from && value <= to;
const leftToRight = line => (line[0][0] <= line[line.length - 1][0] ? line : line.slice().reverse());

// Points at most `step` apart, so two pen lines can be compared point by point.
function evenly(line, step) {
  const points = [line[0]];
  for (let at = 1; at < line.length; at++) {
    const [fromX, fromY] = line[at - 1];
    const [x, y] = line[at];
    const parts = Math.max(1, Math.ceil(Math.hypot(x - fromX, y - fromY) / step));
    for (let part = 1; part <= parts; part++) points.push([fromX + ((x - fromX) * part) / parts, fromY + ((y - fromY) * part) / parts]);
  }
  return points;
}

function toPiece(line) {
  const box = boxOf([line]);
  return {
    line,
    box,
    points: evenly(line, Math.max(1.5, Math.max(box.width, box.height) / 60))
  };
}

function touching(one, two, near) {
  const [a, b] = [one.box, two.box];
  if (a.left > b.right + near || b.left > a.right + near || a.top > b.bottom + near || b.top > a.bottom + near) return false;
  return one.points.some(([x, y]) => two.points.some(([otherX, otherY]) => Math.hypot(x - otherX, y - otherY) <= near));
}

/* ---------- pen lines with a meaning of their own ---------- */
function isFlat({ box, line }) {
  if (box.width < 6 || box.height > Math.max(5, box.width * 0.3)) return false;
  let length = 0;
  for (let at = 1; at < line.length; at++) length += Math.hypot(line[at][0] - line[at - 1][0], line[at][1] - line[at - 1][1]);
  return length < box.width * 1.35;
}

// A root goes down to its lowest point, up to its corner, and then flat to the right over what it holds.
function rootOf({ line, box }) {
  if (box.width < 12 || box.height < 12) return null;
  const points = leftToRight(line);
  const low = points.reduce((lowest, [, y], at) => (y > points[lowest][1] ? at : lowest), 0);
  if (low === 0 || low === points.length - 1 || points[low][0] > box.left + box.width * 0.55) return null;
  const rest = points.slice(low);
  const corner = rest.findIndex(([, y]) => y <= box.top + box.height * 0.3);
  if (corner < 1) return null;
  const roof = rest.slice(corner);
  if (roof[0][0] < points[low][0] + box.width * 0.04) return null;
  const end = roof[roof.length - 1];
  const fallen = Math.max(...roof.map(([, y]) => y)) - box.top;
  if (end[0] - roof[0][0] < box.width * 0.35 || end[0] < box.right - box.width * 0.1 || fallen > box.height * 0.45) return null;
  return withMiddle({ left: roof[0][0], right: box.right, top: box.top, bottom: box.bottom });
}

// Some people draw a root in two goes: first the tick, then the roof.
function joinRoots(pieces) {
  const left = pieces.slice();
  for (const roof of pieces.filter(isFlat)) {
    const start = leftToRight(roof.line);
    const tick = left.find(({ line, box }) => {
      const end = line[line.length - 1];
      const endsHigh = end[1] < box.top + box.height * 0.2 && end[0] > box.right - box.width * 0.15;
      return line !== roof.line && box.height > 12 && endsHigh && Math.hypot(end[0] - start[0][0], end[1] - start[0][1]) < box.height * 0.25;
    });
    if (!tick) continue;
    const joined = toPiece([...tick.line, ...start]);
    if (!rootOf(joined)) continue;
    left.splice(left.indexOf(tick), 1, joined);
    left.splice(left.indexOf(roof), 1);
  }
  return left;
}

// The sign for an integral is tall and thin, with a hook at both ends.
function isIntegral({ lines, box }) {
  if (lines.length !== 1 || box.height < box.width * 1.7) return false;
  const line = lines[0];
  const [first, last] = line[0][1] < line[line.length - 1][1] ? [line[0], line[line.length - 1]] : [line[line.length - 1], line[0]];
  const hooked = first[1] > box.top + box.height * 0.02 && last[1] < box.bottom - box.height * 0.02;
  return hooked && first[0] > box.left + box.width * 0.6 && last[0] < box.left + box.width * 0.4;
}

// A round bracket is one thin bow: its ends are on one side and its middle on the other.
function bracketOf({ lines, box }) {
  if (lines.length !== 1 || box.height < box.width * 2.2 || box.width < box.height * 0.06) return '';
  const line = lines[0];
  const ends = [line[0], line[line.length - 1]];
  const middle = line.filter(([, y]) => Math.abs(y - box.y) < box.height * 0.15);
  if (!middle.length || Math.abs(ends[0][1] - ends[1][1]) < box.height * 0.85) return '';
  const side = ([x]) => (x - box.left) / box.width;
  if (ends.every(point => side(point) > 0.6) && middle.every(point => side(point) < 0.4)) return '(';
  return ends.every(point => side(point) < 0.4) && middle.every(point => side(point) > 0.6) ? ')' : '';
}

// A one can have a flag: it starts a little lower, goes up to its top, and then straight down.
function isOne({ lines, box }) {
  if (lines.length !== 1 || box.width > box.height * 0.6) return false;
  const line = lines[0][0][1] < lines[0][lines[0].length - 1][1] ? lines[0] : lines[0].slice().reverse();
  const high = line.reduce((best, [, y], at) => (y < line[best][1] ? at : best), 0);
  const stem = line.slice(high);
  const [from, to] = [stem[0], stem[stem.length - 1]];
  const straight = stem.every(([x, y]) => Math.abs(x - from[0] - ((to[0] - from[0]) * (y - from[1])) / (to[1] - from[1] || 1)) < box.height * 0.07);
  return (
    straight &&
    to[1] > box.bottom - box.height * 0.05 &&
    line[0][1] < box.top + box.height * 0.5 &&
    (high === 0 ? box.width < box.height * 0.3 : line[0][1] > box.top + box.height * 0.08)
  );
}

// Two straight lines that cross in the middle, one flat and one upright.
function isPlus({ lines }) {
  if (lines.length !== 2) return false;
  const [flat, upright] = lines.map(line => boxOf([line])).sort((one, two) => two.width - one.width);
  const straight = flat.height < flat.width * 0.35 && upright.width < upright.height * 0.35;
  const crossed = Math.abs(flat.x - upright.x) < flat.width * 0.25 && Math.abs(flat.y - upright.y) < upright.height * 0.22;
  return straight && crossed && upright.height < flat.width * 1.9;
}

/* ---------- from pen lines to signs ---------- */
// Takes the fraction lines and roots out first, because what they hold can touch them. The rest becomes signs.
function findParts(pieces, size) {
  const near = Math.max(2.5, size * 0.14);
  const equals = pairEquals(pieces, near, size);
  const paired = new Set(equals.flat());
  const left = new Set(pieces);
  const parts = [];
  const take = (part, held) => {
    held.forEach(one => left.delete(one));
    parts.push({
      ...part,
      pieces: held,
      box: around(held.map(one => one.box))
    });
  };

  for (const piece of pieces.slice().sort((one, two) => two.box.width - one.box.width)) {
    if (!left.has(piece)) continue;
    const others = [...left].filter(other => other !== piece);
    const hold = rootOf(piece);
    const held = hold
      ? others.filter(({ box }) => between(box.x, hold.left, hold.right) && between(box.y, hold.top - hold.height * 0.1, hold.bottom + hold.height * 0.15))
      : [];
    // The second line of an x or an a also lies there, but it reaches out to the left, above or below.
    const slack = hold ? hold.height * 0.2 : 0;
    if (held.length && held.every(({ box }) => box.left > hold.left - slack && box.top > hold.top - slack && box.bottom < hold.bottom + slack * 2)) {
      take({ kind: 'root', held }, [piece, ...held]);
      continue;
    }
    if (!isFlat(piece) || paired.has(piece)) continue;
    const bar = piece.box;
    const reach = Math.min(bar.width * 0.06, size * 0.2) + near;
    const over = others.filter(({ box }) => between(box.x, bar.left - reach, bar.right + reach));
    const above = over.filter(({ box }) => box.y < bar.top && box.bottom < bar.bottom + size * 0.25);
    const below = over.filter(({ box }) => box.y > bar.bottom && box.top > bar.top - size * 0.25);
    if (!above.length || !below.length) continue;
    // The bar in the middle of E or of a plus belongs to a sign that reaches over and under it.
    const through = ({ box }) => box.top < bar.top - size * 0.2 && box.bottom > bar.bottom + size * 0.2;
    if (others.some(other => through(other) && touching(piece, other, near))) continue;
    const all = [piece, ...above, ...below];
    const dots = [...above, ...below].every(({ box }) => Math.max(box.width, box.height) < size * 0.22);
    if (dots) take({ kind: 'sign', lines: all.map(one => one.line), known: '÷' }, all);
    else take({ kind: 'fraction', above, below }, all);
  }
  return [...parts, ...joinSigns([...left], equals, near, size)];
}

// Two flat lines of about the same length, one just above the other, with nothing between them.
function pairEquals(pieces, near, size) {
  const flats = pieces.filter(isFlat).sort((one, two) => one.box.y - two.box.y);
  const pairs = [];
  const used = new Set();
  flats.forEach((one, at) => {
    if (used.has(one)) return;
    const two = flats.slice(at + 1).find(other => {
      const [long, short] = [Math.max(one.box.width, other.box.width), Math.min(one.box.width, other.box.width)];
      const gap = other.box.y - one.box.y;
      const close = long < short * 1.8 && long < size * 2.2 && Math.abs(other.box.x - one.box.x) < long * 0.4 && gap < Math.max(size * 0.55, long * 0.8);
      if (used.has(other) || !close) return false;
      const among = ({ box }) =>
        between(box.x, Math.min(one.box.left, other.box.left), Math.max(one.box.right, other.box.right)) && box.bottom > one.box.y && box.top < other.box.y;
      return !pieces.some(piece => piece !== one && piece !== other && (among(piece) || (touching(piece, one, near) && touching(piece, other, near))));
    });
    if (!two) return;
    used.add(one).add(two);
    pairs.push([one, two]);
  });
  return pairs;
}

// Pen lines that touch are one sign. So are the two lines of an equals sign, and the dot over an i or a j.
function joinSigns(pieces, equals, near, size) {
  const pairs = equals.filter(pair => pair.every(one => pieces.includes(one)));
  const groups = [];
  for (const piece of pieces.filter(one => !pairs.flat().includes(one))) {
    const found = groups.filter(group => group.some(other => touching(piece, other, near)));
    found.forEach(group => groups.splice(groups.indexOf(group), 1));
    groups.push([...found.flat(), piece]);
  }
  const toSign = (held, known) => ({
    kind: 'sign',
    pieces: held,
    lines: held.map(one => one.line),
    box: around(held.map(one => one.box)),
    flat: held.length === 1 && isFlat(held[0]),
    known
  });
  const signs = [...groups.map(group => toSign(group)), ...pairs.map(pair => toSign(pair, '='))];
  const join = (one, two) => {
    signs.splice(signs.indexOf(two), 1);
    signs[signs.indexOf(one)] = { ...toSign([...one.pieces, ...two.pieces]), dotted: true };
  };

  for (const dot of signs.filter(sign => !sign.known && Math.max(sign.box.width, sign.box.height) < size * 0.3)) {
    const away = other => Math.abs(other.box.x - dot.box.x);
    const stems = signs.filter(other => {
      const thin = other !== dot && !other.known && !other.flat && other.box.height > size * 0.3 && other.box.width < size * 0.6;
      return thin && Math.abs(other.box.x - dot.box.x) < size * 0.5 && between(other.box.top - dot.box.bottom, 0, size * 0.75);
    });
    if (stems.length)
      join(
        stems.reduce((best, other) => (away(other) < away(best) ? other : best)),
        dot
      );
  }
  signs.forEach(sign => {
    if (sign.known) return;
    if (sign.flat) sign.known = '-';
    else if (sign.box.height > size * 1.25 && isIntegral(sign)) sign.known = '∫';
    else if (isPlus(sign)) sign.known = '+';
  });
  return signs;
}

/* ---------- powers and indexes ---------- */
const OPERATORS = new Set(['-', '=', '+', '÷']);

// Where a part stands beside the sign before it: on the line, raised or lowered.
function standing(base, part, size) {
  if (OPERATORS.has(base.known)) return 'line';
  const { top, bottom, height } = base.box;
  if (part.known === '=') return 'line';
  if (OPERATORS.has(part.known)) {
    const clear = part.box.height < size * 0.15 || part.box.bottom < bottom - Math.max(height, size * 0.6) * 0.45;
    if (clear && part.box.y < bottom - Math.max(height * 0.85, size * 0.6)) return 'up';
    return part.box.y > bottom + height * 0.1 ? 'down' : 'line';
  }
  if (part.box.height < height * 0.3) {
    if (part.box.y < top + height * 0.2) return 'up';
    return part.box.y > bottom + height * 0.22 && part.box.width > height * 0.2 ? 'down' : 'line';
  }

  if (part.box.bottom < top + height * 0.58 && part.box.top < top + height * 0.2) return 'up';
  return part.box.top > top + height * 0.5 && part.box.bottom > bottom + height * 0.15 ? 'down' : 'line';
}

// Signs over and under a large sign, such as a sum, are its limits.
function takeLimits(parts) {
  const taken = new Set();
  for (const part of parts) {
    if (part.kind !== 'sign' || OPERATORS.has(part.known) || taken.has(part)) continue;
    const reach = part.box.width * 0.6;
    const over = parts.filter(other => other !== part && !taken.has(other) && between(other.box.x, part.box.left - reach, part.box.right + reach));
    const up = over.filter(other => other.box.bottom < part.box.top + part.box.height * 0.1);
    const down = over.filter(other => other.box.top > part.box.bottom - part.box.height * 0.1);
    if (!up.length || !down.length) continue;
    [...up, ...down].forEach(other => taken.add(other));
    Object.assign(part, { up, down, large: true });
  }
  return parts.filter(part => !taken.has(part));
}

function onTheLine(parts, size) {
  const line = [];
  for (const part of takeLimits(parts).sort((one, two) => one.box.left - two.box.left)) {
    const base = line[line.length - 1];
    const place = base ? standing(base, part, size) : 'line';
    if (place === 'line') line.push({ ...part, up: part.up || [], down: part.down || [] });
    else base[place].push(part);
  }
  return line;
}

/* ---------- reading ---------- */
// Draws pen lines dark on white paper.
function drawLines(lines) {
  const box = boxOf(lines);
  const width = Math.ceil(box.width) + BORDER * 2;
  const height = Math.ceil(box.height) + BORDER * 2;
  const data = new Uint8Array(width * height * 4).fill(255);
  const reach = PEN / 2 + 1;
  const onPaper = ([x, y]) => [x - box.left + BORDER, y - box.top + BORDER];
  for (const line of lines) {
    for (let at = line.length > 1 ? 1 : 0; at < line.length; at++) {
      const [fromX, fromY] = onPaper(line[Math.max(0, at - 1)]);
      const [toX, toY] = onPaper(line[at]);
      const [alongX, alongY] = [toX - fromX, toY - fromY];
      const long = alongX * alongX + alongY * alongY;
      for (let y = Math.max(0, Math.floor(Math.min(fromY, toY) - reach)); y <= Math.min(height - 1, Math.max(fromY, toY) + reach); y++) {
        for (let x = Math.max(0, Math.floor(Math.min(fromX, toX) - reach)); x <= Math.min(width - 1, Math.max(fromX, toX) + reach); x++) {
          const part = long ? Math.max(0, Math.min(1, ((x - fromX) * alongX + (y - fromY) * alongY) / long)) : 0;
          const away = Math.hypot(x - fromX - part * alongX, y - fromY - part * alongY);
          const shade = 255 * Math.max(0, Math.min(1, away - PEN / 2 + 0.5));
          const place = (y * width + x) * 4;
          if (shade < data[place]) data[place] = data[place + 1] = data[place + 2] = shade;
        }
      }
    }
  }
  return { data, width, height };
}

const larger = (lines, scale, shift = 0) => lines.map(line => line.map(([x, y]) => [(x + shift) * scale, y * scale]));
const readAlone = async (sign, scale, readLine) => (await readLine(drawLines(larger(sign.lines, scale)), BORDER)).map(({ letter }) => letter);

// The signs of one line are drawn close together, without powers, fractions and roots, and read in one go:
// a letter is far easier to read beside its neighbours than alone. Each letter goes back to the sign it stands on.
async function readSigns(line, readLine) {
  const signs = line.filter(part => part.kind === 'sign' && !part.large && part.known !== '∫');
  if (!signs.length) return;
  const size = middleOf(signs.filter(sign => !OPERATORS.has(sign.known)).map(sign => sign.box.height)) || signs[0].box.width;
  const scale = LINE_SIZE / Math.max(8, size);
  const drawn = [];
  let at = 0;
  signs.forEach((sign, index) => {
    const before = signs[index - 1];
    if (before) {
      const beside = line[line.indexOf(sign) - 1] === before && !before.up.length && !before.down.length;
      at += beside ? Math.max(Math.min(sign.box.left - before.box.right, size * 0.35), -size * 0.3) : size * 0.22;
    }
    sign.place = { left: at * scale, right: (at + sign.box.width) * scale };
    sign.text = '';
    drawn.push(...larger(sign.lines, scale, at - sign.box.left));
    at += sign.box.width;
  });
  const letters = await readLine(drawLines(drawn), BORDER);
  const inOrder = letters.length === signs.length;
  if (inOrder) letters.forEach(({ letter }, index) => (signs[index].text = letter));
  for (const { letter, x } of inOrder ? [] : letters) {
    const away = ({ place }) => Math.max(place.left - x, x - place.right, 0) + Math.abs((place.left + place.right) / 2 - x) * 0.2;
    signs.reduce((best, sign) => (away(sign) < away(best) ? sign : best)).text += letter;
  }
  for (const sign of signs) if (!sign.known && !sign.text) sign.text = (await readAlone(sign, scale, readLine)).join('');
}

// What the engine cannot know from the shape alone: size tells c from C, and the neighbours tell 0 from O.
function settle(line, usual) {
  const signs = line.filter(part => part.kind === 'sign');
  const tall = middleOf(signs.filter(sign => isTall(sign.text || '')).map(sign => sign.box.height)) || usual;
  signs.forEach((sign, at) => {
    if (sign.known === '∫' && !sign.up.length && !sign.down.length && line[line.indexOf(sign) + 1]?.text === '(') sign.known = 'f';
    if (sign.known) {
      sign.text = sign.known;
      return;
    }
    const one = /^(?:[1278lI|()/JTY]?)$/.test(sign.text) && isOne(sign);
    const bow = one ? '' : bracketOf(sign);
    if (bow && sign.text.length < 2) sign.text = bow;
    else if (one) sign.text = '1';
    if (sign.text === '8' && sign.box.width > sign.box.height * 1.35) sign.text = '∞';
    if (SAME_SHAPE.has(sign.text) && (!tall || sign.box.height < tall * 0.8)) sign.text = sign.text.toLowerCase();
    // Without its tail a q is an a, and so is a d that is no taller than a small letter
    const foot = middleOf(signs.filter(other => other !== sign && !OPERATORS.has(other.known)).map(other => other.box.bottom));
    if (sign.text === 'q' && foot && sign.box.bottom < foot + sign.box.height * 0.2) sign.text = 'a';
    if (sign.text === 'd' && tall && sign.box.height < tall * 0.8) sign.text = 'a';
    const beside = [signs[at - 1], signs[at + 1]].map(one => /[0-9]$/.test(one?.text || ''));
    if (sign.dotted && sign.text !== 'j') sign.text = 'i';
    if (/^(.)\1$/.test(sign.text) && sign.box.width < sign.box.height * 0.5) sign.text = sign.text[0];
    if (/^[oO]$/.test(sign.text) && (signs.length === 1 || beside.some(Boolean))) sign.text = '0';
    if (/^[lI|]$/.test(sign.text)) sign.text = '1';
    if (sign.text === 'K' && sign.box.height < (tall || Infinity) * 1.05) sign.text = 'k';
    if (/^[xX×]$/.test(sign.text)) sign.text = beside[0] && beside[1] && !signs[at - 1].up.length ? '×' : 'x';
  });
  return tall;
}

const inNotation = text => [...text].map(letter => (NOTATION[letter] ? `\\${NOTATION[letter]} ` : letter)).join('');

async function write(pieces, readLine, usual = 0, depth = 0) {
  if (depth > DEEPEST) throw new Error('That handwriting cannot be read.');
  // Signs in a power are smaller, so each part is measured by its own signs.
  const size = middleOf(pieces.filter(piece => !isFlat(piece)).map(piece => piece.box.height)) || Math.max(...pieces.map(piece => piece.box.width));
  const line = onTheLine(findParts(pieces, size), size);

  await readSigns(line, readLine);
  for (const part of line.filter(one => one.large && !one.known)) {
    const read = await readAlone(part, LINE_SIZE / Math.max(8, part.box.height), readLine);
    part.known = isIntegral(part) ? '∫' : read.includes('∏') ? '∏' : '∑';
  }
  const tall = settle(line, usual);
  const inner = (held, part = 1) => write(held, readLine, tall * part, depth + 1);
  let text = '';
  for (const part of line) {
    if (part.kind === 'fraction') text += `\\frac{${await inner(part.above)}}{${await inner(part.below)}}`;
    else if (part.kind === 'root') text += `\\sqrt{${await inner(part.held)}}`;
    else text += inNotation(part.text);
    for (const [mark, held] of [
      ['_', part.down],
      ['^', part.up]
    ]) {
      const script = held.length
        ? await inner(
            held.flatMap(one => one.pieces),
            0.65
          )
        : '';
      if (script) text = `${text.trimEnd()}${mark}{${script}}`;
    }
  }
  return text.trim();
}

// `readLine(picture, border)` answers with [{ letter, x }], where x is counted from the inside of the border.
async function readEquation(lines, readLine) {
  const isPoint = point => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]);
  const good = Array.isArray(lines) && lines.length <= MOST_LINES && lines.every(line => Array.isArray(line) && line.every(isPoint));
  if (!good || lines.reduce((sum, line) => sum + line.length, 0) > MOST_POINTS) throw new Error('That handwriting cannot be read.');
  const pieces = lines.filter(line => line.length).map(line => toPiece(line.map(([x, y]) => [x, y])));
  return pieces.length ? (await write(joinRoots(pieces), readLine)).replace(/\s+([{}^_=+)-])/g, '$1') : '';
}

module.exports = { BORDER, LETTERS, readEquation };
