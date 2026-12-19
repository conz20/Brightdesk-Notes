const PROVIDERS = new Map([
  ['windows', 'windows-directwrite'],
  ['macos', 'macos-coretext'],
  ['linux', 'linux-fontconfig']
]);
const VALID_STYLES = new Set(['normal', 'italic', 'oblique']);
const AXIS_TAG = /^[A-Za-z0-9]{4}$/;

function fail(message) {
  throw new TypeError(`Type Preview: ${message}`);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertOnlyKeys(value, allowed, label, fieldKind = 'metadata') {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) fail(`${label} contains unsupported ${fieldKind} field: ${key}.`);
  }
}

function requireText(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) fail(`${label} must be a non-empty string.`);
  return value;
}

function normalizeStringList(value, label) {
  if (!Array.isArray(value)) fail(`${label} must be an array of strings.`);
  const seen = new Set();
  return value.map((item, index) => {
    requireText(item, `${label}[${index}]`);
    if (seen.has(item)) fail(`${label} must not contain duplicate values.`);
    seen.add(item);
    return item;
  });
}

function normalizeAxes(axes, weight, label) {
  if (!Array.isArray(axes)) fail(`${label}.axes must be an array.`);
  const seen = new Set();
  return axes.map((axis, index) => {
    const axisLabel = `${label}.axes[${index}]`;
    if (!isRecord(axis)) fail(`${axisLabel} must be an object.`);
    assertOnlyKeys(axis, ['tag', 'min', 'default', 'max'], axisLabel, 'axis');
    if (typeof axis.tag !== 'string' || !AXIS_TAG.test(axis.tag)) fail(`${axisLabel}.tag must be a four-character OpenType axis tag.`);
    if (seen.has(axis.tag)) fail(`${label}.axes contains a duplicate axis tag.`);
    seen.add(axis.tag);
    if (![axis.min, axis.default, axis.max].every(Number.isFinite) || axis.min > axis.default || axis.default > axis.max) {
      fail(`${axisLabel} has an invalid axis range; expected finite min <= default <= max.`);
    }
    if (axis.tag === 'wght' && Math.round(axis.default) !== weight) fail(`${axisLabel} wght default must match the face weight.`);
    return { tag: axis.tag, min: axis.min, default: axis.default, max: axis.max };
  });
}

function normalizeFace(face, familyLabel, index) {
  const label = `${familyLabel}.faces[${index}]`;
  if (!isRecord(face)) fail(`${label} must be an object.`);
  const allowed = ['faceName', 'postScriptName', 'style', 'weight', 'italic', 'oblique', 'axes', 'scripts', 'languages'];
  assertOnlyKeys(face, allowed, label, 'face');
  const faceName = requireText(face.faceName, `${label}.faceName`);
  if (face.postScriptName !== undefined) requireText(face.postScriptName, `${label}.postScriptName`);
  if (!VALID_STYLES.has(face.style) || !Number.isInteger(face.weight) || face.weight < 1 || face.weight > 1000 || typeof face.italic !== 'boolean' || typeof face.oblique !== 'boolean') {
    fail(`${label} has invalid style or weight metadata.`);
  }
  if ((face.style === 'normal' && (face.italic || face.oblique)) ||
      (face.style === 'italic' && (!face.italic || face.oblique)) ||
      (face.style === 'oblique' && (face.italic || !face.oblique))) {
    fail(`${label} has contradictory style flags.`);
  }

  const result = {
    faceName,
    ...(face.postScriptName === undefined ? {} : { postScriptName: face.postScriptName }),
    style: face.style,
    weight: face.weight,
    italic: face.italic,
    oblique: face.oblique,
    axes: normalizeAxes(face.axes, face.weight, label)
  };
  if (face.scripts !== undefined) result.scripts = normalizeStringList(face.scripts, `${label}.scripts`);
  if (face.languages !== undefined) result.languages = normalizeStringList(face.languages, `${label}.languages`);
  return result;
}

/**
 * Normalize the output of a local DirectWrite, CoreText or Fontconfig adapter.
 * This function never reads font files, installs fonts or accesses the network.
 */
export function normalizeSystemFontCollection(input) {
  if (!isRecord(input)) fail('system font collection must be an object.');
  assertOnlyKeys(input, ['platform', 'provider', 'families'], 'system collection', 'system collection');
  const expectedProvider = PROVIDERS.get(input.platform);
  if (!expectedProvider) fail('unsupported system font platform; expected windows, macos or linux.');
  if (typeof input.provider !== 'string' || ![...PROVIDERS.values()].includes(input.provider)) fail('unsupported system font provider.');
  if (input.provider !== expectedProvider) fail(`provider must match platform ${input.platform} (${expectedProvider}).`);
  if (!Array.isArray(input.families)) fail('system font families must be an array.');

  const families = input.families.map((family, familyIndex) => {
    const label = `families[${familyIndex}]`;
    if (!isRecord(family)) fail(`${label} must be an object.`);
    assertOnlyKeys(family, ['familyName', 'faces'], label, 'family');
    const familyName = requireText(family.familyName, `${label}.familyName`);
    if (!Array.isArray(family.faces) || family.faces.length === 0) fail(`${label}.faces must contain at least one installed face.`);
    return {
      familyName,
      faces: family.faces.map((face, faceIndex) => normalizeFace(face, label, faceIndex))
    };
  });

  return {
    source: 'system',
    platform: input.platform,
    provider: input.provider,
    families
  };
}

/** Run one supplied local native adapter and normalize its installed-font result. */
export async function discoverSystemFonts(adapter) {
  if (!isRecord(adapter)) fail('system font adapter must be an object.');
  assertOnlyKeys(adapter, ['platform', 'provider', 'enumerate'], 'system font adapter', 'adapter');
  const expectedProvider = PROVIDERS.get(adapter.platform);
  if (!expectedProvider) fail('unsupported system font platform; expected windows, macos or linux.');
  if (typeof adapter.provider !== 'string' || ![...PROVIDERS.values()].includes(adapter.provider)) fail('unsupported system font provider.');
  if (adapter.provider !== expectedProvider) fail(`provider must match platform ${adapter.platform} (${expectedProvider}).`);
  if (typeof adapter.enumerate !== 'function') fail('system font adapter enumerate must be a function.');

  const output = await adapter.enumerate();
  if (!isRecord(output)) fail('system font adapter result must be an object.');
  assertOnlyKeys(output, ['families'], 'system font adapter result', 'adapter result');
  return normalizeSystemFontCollection({
    platform: adapter.platform,
    provider: adapter.provider,
    families: output.families
  });
}

/** Return every installed family record matching a query, preserving OS names and duplicates. */
export function findSystemFontFamilies(collection, familyName) {
  if (!isRecord(collection) || collection.source !== 'system' || !Array.isArray(collection.families)) {
    fail('collection must be a normalized system font collection.');
  }
  requireText(familyName, 'familyName query');
  const query = familyName.trim().toLocaleLowerCase('en-US');
  return collection.families.filter(family => family.familyName.toLocaleLowerCase('en-US') === query);
}
