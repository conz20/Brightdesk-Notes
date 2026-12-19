/**
 * The font and text size of a whole document: a list, a form, a plan or a page.
 * A classic script, so a product can load it beside its own scripts. The
 * document keeps `fontFamily` and `fontSize` (in points), or neither.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskDocumentText = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const FONTS = Object.freeze(['Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Archivo', 'Geist Mono', 'Carter One']);
  const SIZES = Object.freeze([8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72]);
  const FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u;

  const normalizeFont = value => (typeof value === 'string' && FONT_NAME.test(value) ? value : null);
  const normalizeSize = value => (SIZES.includes(Number(value)) ? Number(value) : null);

  function makeOption(value, text) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    return option;
  }

  /** Set a menu to a value, adding it when the menu does not list it yet. */
  function showChoice(select, value) {
    if (!select) return;
    const wanted = value === null || value === undefined ? '' : String(value);
    if (wanted && ![...select.options].some(option => option.value === wanted)) select.append(makeOption(wanted, wanted));
    if (select.value !== wanted) select.value = wanted;
  }

  /** Choices for a menu: the document's normal setting first, then the list. */
  const fontChoices = current => [['', 'Theme default (Inter)'], ...[...new Set([normalizeFont(current), ...FONTS])].filter(Boolean).map(name => [name, name])];
  const sizeChoices = normal => [['', String(normal)], ...SIZES.map(size => [String(size), String(size)])];

  /** Fill a size menu and report each choice as points, or null for the normal size. */
  function setupSizeMenu(select, normal, choose) {
    if (!select) return;
    select.replaceChildren(...sizeChoices(normal).map(([value, text]) => makeOption(value, text)));
    select.addEventListener('change', () => choose(normalizeSize(select.value)));
  }

  /** Draw a document in its own font and size, and keep the ribbon's menus showing them. */
  function paint(element, record, menus = {}) {
    const font = normalizeFont(record?.fontFamily);
    const size = normalizeSize(record?.fontSize);
    element.style.fontFamily = font && font !== 'Inter' ? `"${font}", "Inter", system-ui, sans-serif` : '"Inter", system-ui, sans-serif';
    element.toggleAttribute('data-text-size', Boolean(size));
    if (size) element.style.setProperty('--text-size', `${size}pt`);
    else element.style.removeProperty('--text-size');
    const inRibbon = label => label && element.ownerDocument.querySelector(`#toolbar select[aria-label="${label}"]`);
    showChoice(inRibbon(menus.font), font);
    showChoice(inRibbon(menus.size), size);
  }

  return Object.freeze({
    FONTS,
    SIZES,
    normalizeFont,
    normalizeSize,
    showChoice,
    fontChoices,
    sizeChoices,
    setupSizeMenu,
    paint
  });
});
