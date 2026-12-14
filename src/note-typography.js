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

  function getAvailableFontFamilies(installedSystemFamilies = []) {
    const installed = new Set(
      (Array.isArray(installedSystemFamilies) ? installedSystemFamilies : [])
        .filter(family => typeof family === 'string' && SYSTEM_ONLY_FAMILIES.has(family))
    );
    return FONT_FAMILIES.filter(family => !SYSTEM_ONLY_FAMILIES.has(family) || installed.has(family));
  }

  function normalizeFontFamily(value) {
    return typeof value === 'string' && ALLOWED_FAMILIES.has(value) ? value : null;
  }

  function fontFamilyLabel(value) {
    const family = normalizeFontFamily(value);
    if (!family) return '';
    return SYSTEM_ONLY_FAMILIES.has(family) ? family + ' (local system only)' : family;
  }

  function fontFamilyStack(value) {
    const family = normalizeFontFamily(value);
    if (!family || family === 'Inter') return '"Inter", system-ui, sans-serif';
    return '"' + family + '", "Inter", system-ui, sans-serif';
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
    getAvailableFontFamilies,
    normalizeFontFamily,
    fontFamilyLabel,
    fontFamilyStack,
    setNoteFontFamily,
    getNoteFontFamily
  });
});
