// What can be chosen on the Print page, and what those choices mean for a printer or a PDF. Used by the window and the desktop side.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPrintSettings = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // Sizes in millimetres, narrow side first.
  const PAPERS = {
    A4: ['A4', 210, 297],
    A3: ['A3', 297, 420],
    A5: ['A5', 148, 210],
    Letter: ['Letter', 216, 279],
    Legal: ['Legal', 216, 356],
    Tabloid: ['Tabloid', 279, 432],
    DL: ['Envelope DL', 110, 220],
    C6: ['Envelope C6', 114, 162],
    C5: ['Envelope C5', 162, 229],
    Com10: ['Envelope No. 10', 104.8, 241.3]
  };
  // Inches.
  const MARGINS = {
    normal: ['Normal margins', 1, 1],
    narrow: ['Narrow margins', 0.5, 0.5],
    moderate: ['Moderate margins', 1, 0.75],
    wide: ['Wide margins', 1, 2],
    none: ['No margins', 0, 0]
  };
  // The desktop side knows ordinary paper by name. Envelopes need their size, in inches for a PDF and in thousandths of a millimetre for a printer.
  const ENVELOPES = ['DL', 'C6', 'C5', 'Com10'];
  const pageSizeOf = (paper, perMillimetre) =>
    ENVELOPES.includes(paper) ? { width: PAPERS[paper][1] * perMillimetre, height: PAPERS[paper][2] * perMillimetre } : paper;
  const SIDES = { one: 'simplex', long: 'longEdge', short: 'shortEdge' };
  const PER_SHEET = [1, 2, 4, 6, 9, 16];
  const MAX_PAGES = 10000;
  const DEFAULTS = Object.freeze({
    printer: '',
    copies: 1,
    sides: 'one',
    collate: true,
    landscape: false,
    paper: 'A4',
    margins: 'normal',
    // Inches, used when margins is 'custom'.
    ownMargins: null,
    perSheet: 1,
    colour: true,
    ownPages: false
  });

  // The widest margins still leave an inch of paper to print on.
  function areMargins(own, paper, landscape) {
    if (own === null || typeof own !== 'object') return false;
    const sides = ['top', 'bottom', 'left', 'right'].map(side => own[side]);
    if (!sides.every(size => typeof size === 'number' && Number.isFinite(size) && size >= 0)) return false;
    const [, narrow, long] = PAPERS[paper].map(size => size / 25.4);
    const [width, height] = landscape ? [long, narrow] : [narrow, long];
    return sides[0] + sides[1] <= height - 1 && sides[2] + sides[3] <= width - 1;
  }

  function readChoices(choices) {
    const sound =
      choices !== null &&
      typeof choices === 'object' &&
      typeof choices.printer === 'string' &&
      choices.printer.length <= 500 &&
      Number.isInteger(choices.copies) &&
      choices.copies >= 1 &&
      choices.copies <= 999 &&
      Object.hasOwn(SIDES, choices.sides) &&
      Object.hasOwn(PAPERS, choices.paper) &&
      (Object.hasOwn(MARGINS, choices.margins) || (choices.margins === 'custom' && areMargins(choices.ownMargins, choices.paper, choices.landscape))) &&
      PER_SHEET.includes(choices.perSheet) &&
      ['collate', 'landscape', 'colour', 'ownPages'].every(name => typeof choices[name] === 'boolean');
    if (!sound) throw new Error('These print settings cannot be used.');
    const { top, bottom, left, right } = choices.ownMargins ?? {};
    return {
      ...Object.fromEntries(Object.keys(DEFAULTS).map(name => [name, choices[name]])),
      ownMargins: choices.margins === 'custom' ? { top, bottom, left, right } : null
    };
  }

  // "1, 3-5" becomes [1, 3, 4, 5]. Nothing written means every page. Answers null when it cannot be read.
  function readPages(words, count) {
    if (!words.trim()) return Array.from({ length: count }, (_, index) => index + 1);
    const chosen = new Set();
    for (const part of words.split(',')) {
      const match = /^\s*(\d{1,5})\s*(?:(-|–)\s*(\d{1,5})?\s*)?$/.exec(part);
      if (!match) return null;
      const first = Number(match[1]);
      const last = match[2] ? Number(match[3] ?? count) : first;
      if (first < 1 || last < 1) return null;
      for (let page = Math.min(first, last); page <= Math.min(Math.max(first, last), count); page += 1) chosen.add(page);
    }
    return chosen.size ? [...chosen].sort((one, two) => one - two) : null;
  }

  function choosePages({ range, pages = '', current = 1 }, count) {
    if (range === 'custom') return readPages(pages, count);
    if (range === 'current') return [Math.min(current, count)];
    const all = readPages('', count);
    if (range === 'odd') return all.filter(page => page % 2 === 1);
    if (range === 'even') return all.filter(page => page % 2 === 0);
    return all;
  }

  function makeSheets(pages, perSheet) {
    const sheets = [];
    for (let start = 0; start < pages.length; start += perSheet) sheets.push(pages.slice(start, start + perSheet));
    return sheets;
  }

  function runs(pages) {
    const found = [];
    pages.forEach(page => {
      const last = found.at(-1);
      if (last && last[1] === page - 1) last[1] = page;
      else found.push([page, page]);
    });
    return found;
  }

  const isPageList = (pages, count) =>
    Array.isArray(pages) &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= MAX_PAGES &&
    pages.length >= 1 &&
    pages.every((page, index) => Number.isInteger(page) && page >= 1 && page <= count && (index === 0 || page > pages[index - 1]));

  const edges = ({ ownPages, margins, ownMargins }) => {
    if (!ownPages && margins === 'custom') return { ...ownMargins };
    const [, upright, sideways] = MARGINS[ownPages ? 'none' : margins];
    return {
      top: upright,
      bottom: upright,
      left: sideways,
      right: sideways
    };
  };

  // A product whose pages already hold their own margins prints them edge to edge.
  function pdfOptions(choices, pages) {
    return {
      printBackground: true,
      pageSize: pageSizeOf(choices.paper, 1 / 25.4),
      landscape: choices.landscape,
      margins: edges(choices),
      // Such a product also knows which of its pages lie on their side.
      ...(choices.ownPages ? { preferCSSPageSize: true } : {}),
      ...(pages
        ? {
            pageRanges: runs(pages)
              .map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`))
              .join(',')
          }
        : {})
    };
  }

  // How the finished paper is printed. Its margins and pages are already in the PDF, so they are not repeated here.
  function printJob(choices) {
    return {
      printBackground: true,
      ...(choices.printer ? { deviceName: choices.printer } : {}),
      color: choices.colour,
      margins: { marginType: 'none' },
      landscape: choices.landscape,
      pagesPerSheet: choices.perSheet,
      collate: choices.collate,
      copies: choices.copies,
      duplexMode: SIDES[choices.sides],
      pageSize: pageSizeOf(choices.paper, 1000)
    };
  }

  return Object.freeze({
    PAPERS,
    ENVELOPES,
    pageSizeOf,
    MARGINS,
    PER_SHEET,
    DEFAULTS,
    areMargins,
    readChoices,
    readPages,
    choosePages,
    makeSheets,
    isPageList,
    pdfOptions,
    printJob
  });
});
