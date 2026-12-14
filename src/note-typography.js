(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskNoteTypography = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const FONT_FAMILIES = Object.freeze([
    'Inter',
    'Roboto',
    'Open Sans',
    'IBM Plex Sans',
    'Playfair Display',
    'Archivo',
    'Geist Mono',
    'Carter One',
    'Aptos',
    'Aptos Display',
    'Aptos Mono',
    'Aptos Narrow',
    'Aptos Serif'
  ]);
  const ALLOWED_FAMILIES = new Set(FONT_FAMILIES);
  const SYSTEM_ONLY_FAMILIES = new Set([
    'Aptos',
    'Aptos Display',
    'Aptos Mono',
    'Aptos Narrow',
    'Aptos Serif'
  ]);
  const SYSTEM_ONLY_FAMILY_NAMES = Object.freeze([...SYSTEM_ONLY_FAMILIES]);

  let installedSystemFamilies = new Set();

  function isSafeSystemFamilyName(value) {
    if (typeof value !== 'string' || value.length === 0 || value.length > 120 || value.trim() !== value) return false;
    if (value.toLowerCase().includes('url(') || value.includes(';') || value.includes('{') || value.includes('}')) return false;
    return ![...value].some(character => {
      const code = character.codePointAt(0);
      return code === 0 || code < 0x20 || code === 0x7f;
    });
  }

  function setInstalledSystemFontFamilies(families) {
    if (!Array.isArray(families) || families.length > 10000) {
      throw new TypeError('Installed system font families must be a bounded array.');
    }
    const next = new Set();
    for (const family of families) {
      if (!isSafeSystemFontName(family)) throw new TypeError('An installed system font family name is invalid.');
      next.add(family);
    }
    installedSystemFamilies = next;
    return [...installedSystemFamilies];
  }

  function isSafeSystemFontName(value) {
    return isSafeSystemFamilyName(value);
  }

  function getAvailableFontFamilies(installedSystemFamilies = []) {
    const installed = new Set(
      (Array.isArray(installedSystemFamilies) ? installedSystemFamilies : [])
        .filter(family => typeof family === 'string' && SYSTEM_ONLY_FAMILIES.has(family))
    );
    return FONT_FAMILIES.filter(family => !SYSTEM_ONLY_FAMILIES.has(family) || installed.has(family));
  }

  function normalizeFontFamily(value) {
    return typeof value === 'string'
      && (ALLOWED_FAMILIES.has(value) || installedSystemFamilies.has(value))
      ? value : null;
  }

  function fontFamilyLabel(value) {
    const family = normalizeFontFamily(value);
    if (!family) return '';
    if (SYSTEM_ONLY_FAMILIES.has(family)) return family + ' (local system only)';
    if (installedSystemFamilies.has(family) && !ALLOWED_FAMILIES.has(family)) return family + ' (system font)';
    return family;
  }

  function quoteFontFamily(value) {
    const slash = String.fromCharCode(92);
    return '"' + [...value].map(character => {
      const code = character.codePointAt(0);
      if (character === '"' || character === slash) return slash + character;
      if (code === 0) return slash + 'fffd ';
      if (code < 0x20 || code === 0x7f) return slash + code.toString(16) + ' ';
      return character;
    }).join('') + '"';
  }

  function fontFamilyStack(value) {
    const family = normalizeFontFamily(value);
    if (!family || family === 'Inter') return '"Inter", system-ui, sans-serif';
    return quoteFontFamily(family) + ', "Inter", system-ui, sans-serif';
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function setNoteFontFamily(note, value) {
    if (!isRecord(note)) throw new TypeError('A note object is required.');
    return { ...note, fontFamily: normalizeFontFamily(value) };
  }

  function getNoteFontFamily(note) {
    return isRecord(note) ? normalizeFontFamily(note.fontFamily) : null;
  }

  return Object.freeze({
    FONT_FAMILIES,
    SYSTEM_ONLY_FAMILIES: SYSTEM_ONLY_FAMILY_NAMES,
    setInstalledSystemFontFamilies,
    getAvailableFontFamilies,
    normalizeFontFamily,
    fontFamilyLabel,
    fontFamilyStack,
    setNoteFontFamily,
    getNoteFontFamily
  });
});
