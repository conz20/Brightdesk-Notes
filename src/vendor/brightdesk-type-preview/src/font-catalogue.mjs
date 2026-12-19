import { normalizeSystemFontCollection } from './system-fonts.mjs';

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

function normalizeCollections(category, value, label) {
  if (value !== undefined && !Array.isArray(value)) fail(label + ' must be an array of strings.');
  const values = value === undefined ? [] : value;
  const result = [];
  const seen = new Set();
  const supplied = new Set();
  if (category) {
    result.push(category);
    seen.add(category);
  }
  for (const [index, item] of values.entries()) {
    const exact = requireText(item, label + '[' + index + ']');
    if (supplied.has(exact)) fail(label + ' contains duplicate values.');
    supplied.add(exact);
    if (seen.has(exact)) {
      if (exact === category) continue;
      fail(label + ' repeats the primary category inconsistently.');
    }
    seen.add(exact);
    result.push(exact);
  }
  return result.length ? result : undefined;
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

    const category = detail.category === undefined
      ? undefined
      : requireText(detail.category, familyName + '.category');
    if (font.category !== category) fail(familyName + ' category metadata does not match catalogue/fonts.json.');
    const collections = normalizeCollections(category, detail.collections, familyName + '.collections');
    const catalogueCollections = font.collections === undefined
      ? undefined
      : normalizeCollections(font.category, font.collections, familyName + '.catalogue.collections');
    if (JSON.stringify(catalogueCollections || null) !== JSON.stringify(collections || null)) {
      fail(familyName + ' collection metadata does not match catalogue/fonts.json.');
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
      ...(category ? { category } : {}),
      ...(collections ? { collections } : {}),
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
  const normalized = normalizeSystemFontCollection({
    platform: systemFonts.platform,
    provider: systemFonts.provider,
    families: systemFonts.families
  });
  return {
    ...normalized,
    families: normalized.families.map(family => ({
      ...family,
      category: 'System Fonts',
      collections: ['System Fonts']
    }))
  };
}

/**
 * Combine approved Brightdesk catalogue metadata with locally installed fonts.
 *
 * Only package IDs explicitly confirmed as installed are marked ready. Other
 * approved families remain discoverable but require a Brightdesk package
 * download. Asset paths, source URLs, checksums and licence internals stay in
 * the trusted catalogue/build pipeline and never reach the font-picker UI.
 */
export function createFontCatalogueCollection({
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
