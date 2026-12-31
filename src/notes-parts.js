// What can stand inside a page next to the text: a small spreadsheet, a picture, a recording, a file printout or a sticker.
// The page stores plain text for each one: the cells of a sheet, or the number and the name of the attached file.
((root, factory) => {
  const api = factory(typeof module === 'object' && module.exports ? require('./formula') : root.BrightdeskFormula);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskNotesParts = api;
})(typeof window === 'undefined' ? globalThis : window, formula => {
  'use strict';

  const MOST_ROWS = 200;
  const MOST_COLUMNS = 26;
  const MOST_LETTERS = 100_000;
  const FILE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\n[^\n]{1,255}(?:\n(?:0|90|180|270)\n[^\n]{0,300}(?:\n\d{1,3}(?: \d{1,3}){3})?)?$/i;

  // The part of a picture that is shown: left, top, width and height in hundredths. Null is the whole picture.
  function soundCrop(crop) {
    const [left, top, width, height] = crop || [];
    const sound =
      crop?.length === 4 && crop.every(Number.isInteger) && left >= 0 && top >= 0 && width >= 5 && height >= 5 && left + width <= 100 && top + height <= 100;
    return sound && (width < 100 || height < 100) ? [left, top, width, height] : null;
  }
  // A quarter turn to the right moves the shown part along with the picture.
  const turnCrop = crop => crop && [100 - crop[1] - crop[3], crop[0], crop[3], crop[2]];

  // A picture can also keep how far it is turned, the words that describe it, and the part that is shown.
  function readFile(text) {
    const [id, name, turned = '0', about = '', crop = ''] = String(text).split('\n');
    return { id, name, turned: Number(turned), about, crop: soundCrop(crop ? crop.split(' ').map(Number) : null) };
  }
  const writeFile = ({ id, name, turned, about, crop }) => {
    const words = about.replace(/\s+/g, ' ').trim().slice(0, 300);
    const part = soundCrop(crop);
    return turned || words || part ? [id, name, turned, words, ...(part ? [part.join(' ')] : [])].join('\n') : `${id}\n${name}`;
  };

  const STICKER = /^[a-z][a-z-]{1,30} (?:small|medium|large)\n[^\n]{1,60}$/;

  const level = rows => {
    const width = Math.max(1, ...rows.map(row => row.length));
    return rows.map(row => [...row, ...Array(width - row.length).fill('')]);
  };

  const split = text =>
    String(text)
      .replace(/\r\n?/g, '\n')
      .replace(/\n$/, '')
      .split('\n')
      .slice(0, MOST_ROWS)
      .map(line => line.split('\t').slice(0, MOST_COLUMNS));

  const readSheet = text => level(split(text));
  const writeSheet = cells => cells.map(row => row.map(value => String(value).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');

  function shown(cells, row, column) {
    const value = cells[row][column];
    return value.startsWith('=') ? formula.calculateCell(cells, row, column) : value;
  }

  function addRow(cells, after) {
    if (cells.length < MOST_ROWS) cells.splice(after + 1, 0, Array(cells[0].length).fill(''));
  }
  function removeRow(cells, row) {
    if (cells.length > 1) cells.splice(row, 1);
  }
  function addColumn(cells, after) {
    if (cells[0].length < MOST_COLUMNS) cells.forEach(row => row.splice(after + 1, 0, ''));
  }
  function removeColumn(cells, column) {
    if (cells[0].length > 1) cells.forEach(row => row.splice(column, 1));
  }

  // Cells copied from a spreadsheet go in from the chosen cell. The sheet grows when they need more room.
  function paste(cells, row, column, text) {
    split(text).forEach((line, down) =>
      line.forEach((value, across) => {
        if (row + down >= MOST_ROWS || column + across >= MOST_COLUMNS) return;
        while (cells.length <= row + down) addRow(cells, cells.length - 1);
        while (cells[0].length <= column + across) addColumn(cells, cells[0].length - 1);
        cells[row + down][column + across] = value;
      })
    );
  }

  function isSound(kind, text) {
    if (kind === 'sheet') return text.length <= MOST_LETTERS;
    return (kind === 'sticker' ? STICKER : FILE).test(text) && ['picture', 'video', 'printout', 'sticker'].includes(kind);
  }

  return Object.freeze({
    MOST_ROWS,
    MOST_COLUMNS,
    readSheet,
    writeSheet,
    shown,
    addRow,
    removeRow,
    addColumn,
    removeColumn,
    paste,
    readFile,
    turnCrop,
    writeFile,
    isSound
  });
});
