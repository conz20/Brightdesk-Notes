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
    Tabloid: ['Tabloid', 279, 432]
  };
  // Inches.
  const MARGINS = {
    normal: ['Normal margins', 1, 1],
    narrow: ['Narrow margins', 0.5, 0.5],
    moderate: ['Moderate margins', 1, 0.75],
    wide: ['Wide margins', 1, 2],
    none: ['No margins', 0, 0]
  };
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
    perSheet: 1,
    colour: true,
    ownPages: false
  });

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
      Object.hasOwn(MARGINS, choices.margins) &&
      PER_SHEET.includes(choices.perSheet) &&
      ['collate', 'landscape', 'colour', 'ownPages'].every(name => typeof choices[name] === 'boolean');
    if (!sound) throw new Error('These print settings cannot be used.');
    return Object.fromEntries(Object.keys(DEFAULTS).map(name => [name, choices[name]]));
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

  const edges = (margins, unit) => {
    const [, upright, sideways] = MARGINS[margins];
    return {
      top: upright * unit,
      bottom: upright * unit,
      left: sideways * unit,
      right: sideways * unit
    };
  };

  // A product whose pages already hold their own margins prints them edge to edge.
  function pdfOptions(choices, pages) {
    return {
      printBackground: true,
      pageSize: choices.paper,
      landscape: choices.landscape,
      margins: edges(choices.ownPages ? 'none' : choices.margins, 1),
      ...(pages
        ? {
            pageRanges: runs(pages)
              .map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`))
              .join(',')
          }
        : {})
    };
  }

  function printJobs(choices, pages, count, platform) {
    const job = {
      silent: true,
      printBackground: true,
      deviceName: choices.printer,
      color: choices.colour,
      margins: {
        marginType: 'custom',
        ...edges(choices.ownPages ? 'none' : choices.margins, 96)
      },
      landscape: choices.landscape,
      pagesPerSheet: choices.perSheet,
      collate: choices.collate,
      copies: choices.copies,
      duplexMode: SIDES[choices.sides],
      pageSize: choices.paper
    };
    if (pages.length === count) return [job];
    const ranges = runs(pages).map(([from, to]) => ({
      from: from - 1,
      to: to - 1
    }));
    // macOS keeps only the first range of a job.
    return platform === 'darwin' ? ranges.map(range => ({ ...job, pageRanges: [range] })) : [{ ...job, pageRanges: ranges }];
  }

  return Object.freeze({
    PAPERS,
    MARGINS,
    PER_SHEET,
    DEFAULTS,
    readChoices,
    readPages,
    choosePages,
    makeSheets,
    isPageList,
    pdfOptions,
    printJobs
  });
});
