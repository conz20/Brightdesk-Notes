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
  const ALLOWED_AXES = new Set(['opsz', 'wdth', 'slnt', 'ital', 'GRAD']);

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function normalizeNoteTypography(value) {
    const source = isRecord(value) ? value : {};
    const fontFamily = typeof source.fontFamily === 'string' && ALLOWED_FAMILIES.has(source.fontFamily)
      ? source.fontFamily : 'Inter';
    const fontSizePt = Number.isInteger(source.fontSizePt) && source.fontSizePt >= 8 && source.fontSizePt <= 96
      ? source.fontSizePt : 11;
    const fontWeight = typeof source.fontWeight === 'number' && Number.isFinite(source.fontWeight)
      && source.fontWeight >= 1 && source.fontWeight <= 1000 ? source.fontWeight : 400;
    const fontStyle = ['normal', 'italic', 'oblique'].includes(source.fontStyle) ? source.fontStyle : 'normal';
    const fontAxes = {};
    if (isRecord(source.fontAxes)) {
      for (const [tag, value] of Object.entries(source.fontAxes).slice(0, 5)) {
        if (ALLOWED_AXES.has(tag) && typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1000) {
          fontAxes[tag] = value;
        }
      }
    }
    return { fontFamily, fontSizePt, fontWeight, fontStyle, fontAxes };
  }

  function setNoteTypography(note, value) {
    if (!isRecord(note)) throw new TypeError('A note object is required.');
    return { ...note, typography: normalizeNoteTypography(value) };
  }

  function getNoteTypography(note) {
    return normalizeNoteTypography(isRecord(note) ? note.typography : null);
  }

  function fontFamilyStack(value) {
    const family = typeof value === 'string' && ALLOWED_FAMILIES.has(value) ? value : 'Inter';
    if (family === 'Inter') return '"Inter", system-ui, sans-serif';
    return '"' + family + '", "Inter", system-ui, sans-serif';
  }

  function applyNoteTypography(element, value) {
    if (!element || !element.style) throw new TypeError('A note editor element is required.');
    const style = normalizeNoteTypography(value);
    element.style.fontFamily = fontFamilyStack(style.fontFamily);
    element.style.fontSize = style.fontSizePt + 'pt';
    element.style.fontWeight = String(style.fontWeight);
    element.style.fontStyle = style.fontStyle;
    element.style.fontVariationSettings = Object.entries(style.fontAxes)
      .map(([tag, axisValue]) => '"' + tag + '" ' + axisValue).join(', ');
    return style;
  }

  return Object.freeze({
    FONT_FAMILIES,
    normalizeNoteTypography,
    setNoteTypography,
    getNoteTypography,
    fontFamilyStack,
    applyNoteTypography
  });
});
