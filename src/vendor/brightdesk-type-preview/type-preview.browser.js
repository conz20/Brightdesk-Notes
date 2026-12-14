(function attachBrightdeskTypePreview(root) {
  'use strict';
  const system = (function () {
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
    if (axis.tag === 'wght' && axis.default !== weight) fail(`${axisLabel} wght default must match the face weight.`);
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
function normalizeSystemFontCollection(input) {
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
async function discoverSystemFonts(adapter) {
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
function findSystemFontFamilies(collection, familyName) {
  if (!isRecord(collection) || collection.source !== 'system' || !Array.isArray(collection.families)) {
    fail('collection must be a normalized system font collection.');
  }
  requireText(familyName, 'familyName query');
  const query = familyName.trim().toLocaleLowerCase('en-US');
  return collection.families.filter(family => family.familyName.toLocaleLowerCase('en-US') === query);
}

    return { normalizeSystemFontCollection, discoverSystemFonts, findSystemFontFamilies };
  })();
  const catalogue = (function () {
    const { normalizeSystemFontCollection } = system;
const FONT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PACKAGE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9.+_-]{0,63}$/;
const FACE_STYLES = new Set(['normal', 'italic', 'oblique']);
const SHA256 = /^[a-f0-9]{64}$/;

function fail(message) {
  throw new TypeError('Type Preview: ' + message);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertOnlyKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) fail(label + ' contains unsupported field: ' + key + '.');
  }
}

function requireText(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) fail(label + ' must be a non-empty string.');
  return value;
}

function normalizeInstalledIds(value) {
  if (!Array.isArray(value)) fail('installedPackageIds must be an array.');
  const result = new Set();
  for (const [index, item] of value.entries()) {
    const id = requireText(item, 'installedPackageIds[' + index + ']');
    if (!PACKAGE_ID.test(id)) fail('installedPackageIds contains an invalid package ID.');
    if (result.has(id)) fail('installedPackageIds contains duplicate package IDs.');
    result.add(id);
  }
  return result;
}

function normalizeFontFace(file, detail, familyName, index) {
  const label = familyName + '.files[' + index + ']';
  if (!isRecord(file) || !isRecord(file.face)) fail(label + ' must contain verified font-face metadata.');
  assertOnlyKeys(file.face, ['id', 'style', 'weight', 'italic', 'oblique', 'axes'], label + '.face');
  if (!SHA256.test(String(file.sha256 || ''))) fail(label + ' has an invalid SHA-256 digest.');
  if (!['ttf', 'otf'].includes(String(file.format).toLowerCase())) fail(label + ' has an unsupported font format.');
  if (!FACE_STYLES.has(file.face.style) ||
      !Number.isInteger(file.face.weight) ||
      file.face.weight < 1 ||
      file.face.weight > 1000 ||
      typeof file.face.italic !== 'boolean' ||
      typeof file.face.oblique !== 'boolean') {
    fail(label + ' has invalid style or weight metadata.');
  }
  if ((file.face.style === 'normal' && (file.face.italic || file.face.oblique)) ||
      (file.face.style === 'italic' && (!file.face.italic || file.face.oblique)) ||
      (file.face.style === 'oblique' && (file.face.italic || !file.face.oblique))) {
    fail(label + ' has contradictory face style flags.');
  }
  requireText(file.face.id, label + '.face.id');
  if (!Array.isArray(file.face.axes)) fail(label + '.face.axes must be an array.');
  const seenAxisTags = new Set();
  const axes = file.face.axes.map((axis, axisIndex) => {
    const axisLabel = label + '.face.axes[' + axisIndex + ']';
    if (!isRecord(axis) ||
        typeof axis.tag !== 'string' ||
        !/^[A-Za-z0-9]{4}$/.test(axis.tag) ||
        ![axis.min, axis.default, axis.max].every(Number.isFinite) ||
        axis.min > axis.default ||
        axis.default > axis.max) {
      fail(axisLabel + ' contains invalid OpenType axis metadata.');
    }
    if (seenAxisTags.has(axis.tag)) fail(label + '.face.axes contains a duplicate axis tag.');
    seenAxisTags.add(axis.tag);
    if (axis.tag === 'wght' && Math.round(axis.default) !== file.face.weight) {
      fail(axisLabel + ' wght default does not match the face weight.');
    }
    return { tag: axis.tag, min: axis.min, default: axis.default, max: axis.max };
  });
  if (!isRecord(detail)) fail(label + ' has no matching inspected face record.');
  const faceName = requireText(detail.fullName, label + '.fullName');
  const result = {
    faceName,
    style: file.face.style,
    weight: file.face.weight,
    italic: file.face.italic,
    oblique: file.face.oblique,
    axes
  };
  if (detail.postScriptName !== undefined) result.postScriptName = requireText(detail.postScriptName, label + '.postScriptName');
  if (Array.isArray(detail.scripts)) result.scripts = [...new Set(detail.scripts.map((value, scriptIndex) => requireText(value, label + '.scripts[' + scriptIndex + ']')))];
  return result;
}

function normalizeCatalogueFamilies(catalogue, details, installedIds) {
  if (!isRecord(catalogue)) fail('catalogue must be an object.');
  assertOnlyKeys(catalogue, ['schemaVersion', 'fonts'], 'catalogue');
  if (catalogue.schemaVersion !== 1 || !Array.isArray(catalogue.fonts)) fail('catalogue must use schema version 1 and contain a fonts array.');
  if (!isRecord(details) || details.schemaVersion !== 1 || !Array.isArray(details.families)) {
    fail('font details must use schema version 1 and contain a families array.');
  }

  const detailById = new Map();
  for (const [index, detail] of details.families.entries()) {
    if (!isRecord(detail)) fail('details.families[' + index + '] must be an object.');
    const id = requireText(detail.id, 'details.families[' + index + '].id');
    if (detailById.has(id)) fail('font details contain a duplicate family ID.');
    detailById.set(id, detail);
  }

  const seenIds = new Set();
  const seenFamilies = new Set();
  return catalogue.fonts.map((font, index) => {
    const label = 'catalogue.fonts[' + index + ']';
    if (!isRecord(font)) fail(label + ' must be an object.');
    const id = requireText(font.id, label + '.id');
    const familyName = requireText(font.family, label + '.family');
    const version = requireText(font.version, label + '.version');
    if (!FONT_ID.test(id) || !PACKAGE_ID.test(id)) fail(label + '.id is not a safe Brightdesk package ID.');
    if (!VERSION.test(version)) fail(label + '.version is not valid.');
    if (seenIds.has(id)) fail('duplicate family ID in the font catalogue: ' + id + '.');
    seenIds.add(id);
    const canonicalFamily = familyName.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
    if (seenFamilies.has(canonicalFamily)) fail('duplicate family name in the font catalogue: ' + familyName + '.');
    seenFamilies.add(canonicalFamily);

    if (!isRecord(font.license) ||
        font.license.redistributionAllowed !== true ||
        font.license.embeddingAllowed !== true) {
      fail(familyName + ' is not approved for redistribution and application embedding.');
    }
    if (!Array.isArray(font.files) || font.files.length === 0) fail(familyName + ' has no approved desktop font files.');
    const detail = detailById.get(id);
    if (!detail || detail.family !== familyName || !Array.isArray(detail.files)) {
      fail(familyName + ' has no matching inspected face details.');
    }
    const detailByPath = new Map();
    for (const detailFile of detail.files) {
      if (!isRecord(detailFile)) fail(familyName + ' contains invalid inspected face details.');
      const detailPath = requireText(detailFile.path, familyName + '.details.path');
      if (detailByPath.has(detailPath)) fail(familyName + ' contains duplicate detail paths.');
      detailByPath.set(detailPath, detailFile);
    }

    const faces = font.files.map((file, fileIndex) => {
      if (!isRecord(file)) fail(familyName + '.files[' + fileIndex + '] must be an object.');
      const filePath = requireText(file.path, familyName + '.files[' + fileIndex + '].path');
      if (filePath.startsWith('/') || filePath.includes('\\') ||
          filePath.split('/').some(segment => !segment || segment === '.' || segment === '..')) {
        fail(familyName + ' contains an unsafe package asset path.');
      }
      const faceDetail = detailByPath.get(filePath);
      if (!faceDetail) fail(familyName + ' is missing inspected full-name metadata for a face.');
      return normalizeFontFace(file, faceDetail, familyName, fileIndex);
    });
    const ready = installedIds.has(id);
    return {
      familyName,
      faces,
      ...(ready ? {} : {
        availability: 'download-required',
        packageId: id,
        version
      })
    };
  }).sort((left, right) => left.familyName.localeCompare(right.familyName, 'en', { sensitivity: 'base' }));
}

function normalizeOptionalSystemFonts(systemFonts) {
  if (systemFonts === undefined || systemFonts === null) return null;
  if (!isRecord(systemFonts)) fail('systemFonts must be a normalized local system-font collection.');
  if (systemFonts.source !== undefined && systemFonts.source !== 'system') {
    fail('systemFonts.source must identify local system fonts.');
  }
  assertOnlyKeys(systemFonts, ['source', 'platform', 'provider', 'families'], 'systemFonts');
  return normalizeSystemFontCollection({
    platform: systemFonts.platform,
    provider: systemFonts.provider,
    families: systemFonts.families
  });
}

/**
 * Combine approved Brightdesk catalogue metadata with locally installed fonts.
 *
 * Only package IDs explicitly confirmed as installed are marked ready. Other
 * approved families remain discoverable but require a Brightdesk package
 * download. Asset paths, source URLs, checksums and licence internals stay in
 * the trusted catalogue/build pipeline and never reach the font-picker UI.
 */
function createFontCatalogueCollection({
  catalogue,
  details,
  installedPackageIds = [],
  systemFonts
} = {}) {
  const installedIds = normalizeInstalledIds(installedPackageIds);
  const catalogueFamilies = normalizeCatalogueFamilies(catalogue, details, installedIds);
  const system = normalizeOptionalSystemFonts(systemFonts);
  const families = system
    ? [...catalogueFamilies, ...system.families]
    : catalogueFamilies;

  families.sort((left, right) =>
    left.familyName.localeCompare(right.familyName, 'en', { sensitivity: 'base' })
  );
  return {
    source: 'combined',
    ...(system ? { platform: system.platform, provider: system.provider } : {}),
    families
  };
}

    return { createFontCatalogueCollection };
  })();
  root.BrightdeskTypePreview = Object.freeze(catalogue);
})(typeof window === 'object' ? window : globalThis);
