const SUPPORTED_FORMATS = new Set(['ttf', 'otf', 'ttc', 'woff', 'woff2']);
const VALID_STYLES = new Set(['normal', 'italic', 'oblique']);
const SHA256 = /^[a-f0-9]{64}$/;
const AXIS_TAG = /^[A-Za-z0-9]{4}$/;
const MAX_SPECIMEN_LENGTH = 32_768;
const MAX_SIZE_PX = 512;

const INVALID_ASSET_PATH_CHARACTERS = new Set([
  String.fromCharCode(92), '%', '?', '#', ':', '<', '>', '"', '|', '*'
]);

function isContainedFontAssetPath(value) {
  if (typeof value !== 'string' || !value.startsWith('assets/fonts/')) return false;
  const segments = value.split('/');
  if (segments.length < 3 || segments[0] !== 'assets' || segments[1] !== 'fonts') return false;

  const reservedDeviceNames = new Set([
    'CON', 'PRN', 'AUX', 'NUL', 'CONIN$', 'CONOUT$', 'CLOCK$',
    'COM¹', 'COM²', 'COM³', 'LPT¹', 'LPT²', 'LPT³'
  ]);

  return segments.slice(2).every(segment => {
    if (!segment || segment === '.' || segment === '..') return false;
    if (segment.endsWith('.') || segment.endsWith(' ')) return false;
    if ([...segment].some(character => {
      const code = character.codePointAt(0);
      return INVALID_ASSET_PATH_CHARACTERS.has(character) || code < 0x20 || code === 0x7f;
    })) return false;

    const stem = segment.split('.')[0].replace(/[ .]+$/g, '').toUpperCase();
    return !reservedDeviceNames.has(stem) && !/^(?:COM|LPT)[1-9]$/.test(stem);
  });
}

function fail(message) {
  throw new TypeError(`Type Preview: ${message}`);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateAxis(axis, label) {
  if (!isRecord(axis) || !AXIS_TAG.test(axis.tag ?? '')) {
    fail(`${label} must contain a four-character OpenType axis tag.`);
  }
  const { min, default: defaultValue, max } = axis;
  if (![min, defaultValue, max].every(Number.isFinite) || min > defaultValue || defaultValue > max) {
    fail(`${label} has invalid axis metadata; expected finite min <= default <= max.`);
  }
}

function validateFont(font) {
  if (!isRecord(font)) fail('font metadata must be an object.');
  if (typeof font.id !== 'string' || !font.id.trim()) fail('font id must be a non-empty string.');
  if (typeof font.family !== 'string' || !font.family.trim()) fail('font family must be a non-empty string.');
  if (!Array.isArray(font.files) || font.files.length === 0) fail('font metadata must include at least one file.');

  const faceIds = new Set();
  for (const [index, file] of font.files.entries()) {
    const label = `font.files[${index}]`;
    if (!isRecord(file) || !isRecord(file.face)) fail(`${label} is missing explicit per-file face metadata.`);
    const fileKeys = ['path', 'format', 'sha256', 'face'];
    if (Object.keys(file).some(key => !fileKeys.includes(key))) fail(`${label} contains unsupported file metadata.`);
    if (!isContainedFontAssetPath(file.path)) {
      fail(`${label}.path must be a contained local font asset path.`);
    }
    if (!SUPPORTED_FORMATS.has(file.format) || file.path.split('.').pop().toLowerCase() !== file.format) {
      fail(`${label}.format must match a supported font file extension.`);
    }
    if (typeof file.sha256 !== 'string' || !SHA256.test(file.sha256)) fail(`${label}.sha256 must be a lowercase SHA-256 digest.`);

    const face = file.face;
    const faceKeys = ['id', 'style', 'weight', 'italic', 'oblique', 'axes'];
    if (Object.keys(face).some(key => !faceKeys.includes(key))) fail(`${label}.face contains unsupported face metadata.`);
    if (typeof face.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(face.id) || faceIds.has(face.id)) fail(`${label}.face.id must use lowercase kebab-case and be unique.`);
    faceIds.add(face.id);
    if (!VALID_STYLES.has(face.style) || !Number.isInteger(face.weight) || face.weight < 1 || face.weight > 1000 || typeof face.italic !== 'boolean' || typeof face.oblique !== 'boolean') {
      fail(`${label} has invalid style metadata; provide style, numeric weight, italic and oblique values.`);
    }
    if ((face.style === 'normal' && (face.italic || face.oblique)) || (face.style === 'italic' && (!face.italic || face.oblique)) || (face.style === 'oblique' && (face.italic || !face.oblique))) {
      fail(`${label} has contradictory style metadata.`);
    }
    if (!Array.isArray(face.axes)) fail(`${label}.face.axes must be an array.`);
    const tags = new Set();
    for (const [axisIndex, axis] of face.axes.entries()) {
      validateAxis(axis, `${label}.face.axes[${axisIndex}]`);
      if (Object.keys(axis).some(key => !['tag', 'min', 'default', 'max'].includes(key))) fail(`${label}.face.axes[${axisIndex}] contains unsupported axis metadata.`);
      if (tags.has(axis.tag)) fail(`${label}.face.axes contains a duplicate axis tag.`);
      tags.add(axis.tag);
      if (axis.tag === 'wght' && Math.round(axis.default) !== face.weight) fail(`${label}.face.weight must match the default wght axis value.`);
    }
  }
}

function validateWeight(weight) {
  if (!Number.isInteger(weight) || weight < 1 || weight > 1000) fail('weight must be an integer from 1 to 1000.');
}

function validateStyle(style) {
  if (!VALID_STYLES.has(style)) fail('style must be normal, italic or oblique.');
}

function escapeCssString(value) {
  return [...value].map(character => {
    const code = character.codePointAt(0);
    if (character === '"' || character === '\\') return `\\${character}`;
    if (code === 0) return '\\fffd ';
    if (code < 0x20 || code === 0x7f) return `\\${code.toString(16)} `;
    return character;
  }).join('');
}

/**
 * Resolve a precise local font face using explicit per-file metadata.
 * This function does not read files, access the network or render content.
 */
export function resolveFontFace(font, options = {}) {
  validateFont(font);
  if (!isRecord(options)) fail('face options must be an object.');
  const style = options.style ?? 'normal';
  const weight = options.weight ?? 400;
  const requestedAxes = options.axes ?? {};
  validateStyle(style);
  validateWeight(weight);
  if (!isRecord(requestedAxes)) fail('axes must be an object keyed by OpenType axis tag.');

  const exactStyle = font.files.filter(file => file.face.style === style);
  let candidates = exactStyle;
  const warnings = [];
  if (candidates.length === 0 && style !== 'normal') {
    candidates = font.files.filter(file => file.face.style === 'normal');
    if (candidates.length === 0) fail(`font has no ${style} face and no normal face for an explicit fallback.`);
    warnings.push({ code: 'STYLE_FALLBACK', requested: style, used: 'normal' });
  }
  if (candidates.length === 0) fail(`font has no ${style} face.`);

  const scored = candidates.map(file => {
    const weightAxis = file.face.axes.find(axis => axis.tag === 'wght');
    if (weightAxis) {
      const usedWeight = Math.min(weightAxis.max, Math.max(weightAxis.min, weight));
      return { file, usedWeight, distance: Math.abs(weight - usedWeight), variable: true };
    }
    return { file, usedWeight: file.face.weight, distance: Math.abs(weight - file.face.weight), variable: false };
  }).sort((a, b) => a.distance - b.distance || Number(a.variable) - Number(b.variable) || a.file.path.localeCompare(b.file.path));

  const selected = scored[0];
  if (selected.usedWeight !== weight) {
    warnings.push({ code: 'WEIGHT_FALLBACK', requested: weight, used: selected.usedWeight });
  }

  const declaredAxes = new Map(selected.file.face.axes.map(axis => [axis.tag, axis]));
  const resolvedAxes = {};
  for (const [tag, value] of Object.entries(requestedAxes)) {
    if (!AXIS_TAG.test(tag) || tag === 'wght' || !declaredAxes.has(tag)) fail(`unsupported axis: ${tag}.`);
    if (!Number.isFinite(value)) fail(`axis ${tag} must have a finite numeric value.`);
  }
  for (const [tag, axis] of declaredAxes) {
    const requestedValue = Object.hasOwn(requestedAxes, tag) ? requestedAxes[tag] : (tag === 'wght' ? selected.usedWeight : axis.default);
    if (requestedValue < axis.min || requestedValue > axis.max) fail(`axis ${tag} value is outside the declared range ${axis.min}–${axis.max}.`);
    resolvedAxes[tag] = requestedValue;
  }

  return {
    file: { path: selected.file.path, format: selected.file.format, sha256: selected.file.sha256 },
    face: { ...selected.file.face, axes: selected.file.face.axes.map(axis => ({ ...axis })) },
    weight: selected.usedWeight,
    axes: resolvedAxes,
    warnings
  };
}

/** Create a renderer-neutral, local-only preview model for an Electron product. */
export function createPreviewModel({ font, text = '', sizePx = 32, style = 'normal', weight = 400, axes = {} } = {}) {
  if (typeof text !== 'string') fail('specimen text must be a string.');
  if (text.length > MAX_SPECIMEN_LENGTH) fail(`specimen text must not exceed ${MAX_SPECIMEN_LENGTH} characters.`);
  if (!Number.isFinite(sizePx) || sizePx <= 0 || sizePx > MAX_SIZE_PX) fail(`sizePx must be greater than 0 and no more than ${MAX_SIZE_PX}.`);

  const resolved = resolveFontFace(font, { style, weight, axes });
  const axisSettings = Object.entries(resolved.axes).sort(([a], [b]) => a.localeCompare(b));
  const fontVariationSettings = axisSettings.map(([tag, value]) => `"${tag}" ${value}`).join(', ');
  return {
    apiVersion: 1,
    font: { id: font.id, family: font.family, faceId: resolved.face.id, file: resolved.file.path },
    specimen: { text, sizePx },
    css: {
      fontFamily: `"${escapeCssString(font.family)}", sans-serif`,
      fontStyle: resolved.face.style,
      fontWeight: resolved.weight,
      ...(fontVariationSettings ? { fontVariationSettings } : {})
    },
    axes: resolved.axes,
    warnings: resolved.warnings
  };
}
