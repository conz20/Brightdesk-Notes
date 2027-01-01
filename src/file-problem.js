'use strict';
// Why a file could not be opened, in one of a few plain sentences that every language has.
// The exact technical reason is for the log only: some of them come from the zip and Excel readers.
const fs = require('node:fs/promises');

const PROBLEMS = Object.freeze({
  size: 'The file is over the 50 MB limit.',
  cells: 'This file holds more than 250,000 cells, which is the most a workbook can hold.',
  sheets: 'This file has more than 256 sheets.',
  kind: 'This kind of file cannot be opened. Choose a DOCX, XLSX, XLSM, CSV, TSV, PPTX, TXT, MD, HTML or BDESK file.',
  locked:
    'This file is locked with a password or saved in an old format. Open it in its own program, remove the password and save it again, then import it.',
  damaged: 'The file is damaged or incomplete.',
  other: 'This file could not be imported.'
});

// Old Office files, and new ones locked with a password, begin with these bytes.
const OLD_OR_LOCKED = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

function fileProblem(error, start) {
  const reason = String(error?.message ?? '');
  // The computer could not read it: it was moved, it is in use, or this person may not open it.
  if (/^E[A-Z]+$/.test(error?.code ?? '')) return PROBLEMS.other;
  if (/^Brightdesk cannot open /.test(reason)) return PROBLEMS.kind;
  if (start && OLD_OR_LOCKED.equals(start.subarray(0, 8))) return PROBLEMS.locked;
  if (/250,000-cell/.test(reason)) return PROBLEMS.cells;
  if (/256-worksheet/.test(reason)) return PROBLEMS.sheets;
  if (/\b50 MB\b/.test(reason)) return PROBLEMS.size;
  if (/damaged|invalid|not valid|not an? |duplicate|central directory|corrupted|end of data/i.test(reason)) return PROBLEMS.damaged;
  return PROBLEMS.other;
}

// Opens a file, and gives the plain reason when that fails.
async function openWithReason(open, filePath) {
  try {
    return await open(filePath);
  } catch (error) {
    console.error('A file could not be opened.', error);
    let start = null;
    try {
      const file = await fs.open(filePath, 'r');
      try {
        start = (await file.read(Buffer.alloc(8), 0, 8, 0)).buffer;
      } finally {
        await file.close();
      }
    } catch {
      // It cannot be read at all, and the reason above says so.
    }
    throw new Error(fileProblem(error, start));
  }
}

module.exports = { PROBLEMS, fileProblem, openWithReason };
