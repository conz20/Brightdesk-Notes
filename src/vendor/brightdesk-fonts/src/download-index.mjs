import { officialSourceFor } from './official-sources.mjs';

export const DOWNLOAD_INDEX_FORMAT = 'brightdesk-font-download-index';
export const MAX_FONT_FILE_BYTES = 64 * 1024 * 1024;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHA256 = /^[a-f0-9]{64}$/;
const STYLES = new Set(['normal', 'italic', 'oblique']);
const LICENCES = new Set(['OFL-1.1', 'OFL-1.1-no-RFN', 'OFL-1.0', 'Apache-2.0', 'UFL-1.0']);

function fail(message) {
  throw new TypeError('Brightdesk Fonts: ' + message);
}

function text(value, label) {
  if (typeof value !== 'string' || !value.trim()) fail(label + ' must be a non-empty string.');
  return value;
}

export function canonicalFamilyName(value) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
}

function validateFace(face, label) {
  if (!face || typeof face !== 'object' || !ID.test(face.id ?? '')) fail(label + ' has an invalid face ID.');
  if (!STYLES.has(face.style) || !Number.isInteger(face.weight) || face.weight < 1 || face.weight > 1000 ||
      face.italic !== (face.style === 'italic') || face.oblique !== (face.style === 'oblique')) {
    fail(label + ' has invalid style or weight metadata.');
  }
  if (!Array.isArray(face.axes)) fail(label + ' axes must be an array.');
  const tags = new Set();
  for (const axis of face.axes) {
    if (!/^[A-Za-z0-9]{4}$/.test(axis?.tag ?? '') || tags.has(axis.tag) ||
        ![axis.min, axis.default, axis.max].every(Number.isFinite) || axis.min > axis.default || axis.default > axis.max) {
      fail(label + ' has invalid variable-font axis metadata.');
    }
    tags.add(axis.tag);
  }
}

/**
 * Check a download index before trusting it. The shipped index and an index
 * refreshed from the internet go through exactly the same checks.
 */
export function validateDownloadIndex(index) {
  if (!index || typeof index !== 'object' || index.format !== DOWNLOAD_INDEX_FORMAT || index.schemaVersion !== 1) {
    fail('the font download index has an unsupported format.');
  }
  if (!Number.isSafeInteger(index.catalogueVersion) || index.catalogueVersion < 1) fail('catalogueVersion must be a positive integer.');
  if (!Array.isArray(index.families) || index.families.length === 0) fail('the font download index has no families.');
  const ids = new Set();
  const names = new Set();
  for (const family of index.families) {
    const id = text(family?.id, 'family ID');
    if (!ID.test(id) || ids.has(id)) fail('the font download index has an invalid or duplicate family ID: ' + id + '.');
    ids.add(id);
    const name = canonicalFamilyName(text(family.family, id + ' family name'));
    if (names.has(name)) fail('the font download index lists a family name twice: ' + family.family + '.');
    names.add(name);
    text(family.version, id + ' version');
    text(family.category, id + ' category');
    if (!Array.isArray(family.collections) || !Array.isArray(family.scripts)) fail(id + ' must list its collections and scripts.');
    text(family.source?.name, id + ' source name');
    text(family.source?.url, id + ' source address');
    const licence = family.license;
    if (!licence || !LICENCES.has(licence.spdxId)) fail(id + ' does not have an approved redistributable licence.');
    text(licence.copyright, id + ' copyright');
    text(licence.author, id + ' author');
    officialSourceFor(licence.textUrl);
    if (!SHA256.test(licence.textSha256 ?? '')) fail(id + ' licence text has no valid checksum.');
    if (!Array.isArray(family.files) || family.files.length === 0) fail(id + ' has no font files.');
    const faces = new Set();
    for (const file of family.files) {
      const label = id + ' file ' + (file?.path ?? '');
      if (!['ttf', 'otf'].includes(file?.format)) fail(label + ' has an unsupported format.');
      if (!SHA256.test(file.sha256 ?? '')) fail(label + ' has no valid checksum.');
      if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > MAX_FONT_FILE_BYTES) fail(label + ' has an invalid size.');
      officialSourceFor(file.url);
      validateFace(file.face, label);
      if (faces.has(file.face.id)) fail(id + ' repeats a face ID.');
      faces.add(file.face.id);
    }
  }
  return index;
}
