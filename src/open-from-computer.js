'use strict';

// Files opened from the computer itself: by double-clicking one, with "Open with", or by dropping one on
// the program. Windows and Linux start the program with the name of the file. macOS sends it to the program.

const path = require('node:path');
const { fileURLToPath } = require('node:url');

// Notes offers to open these. It does not become the program for files that already have one.
const FILE_TYPES = Object.freeze([
  { ext: 'txt', name: 'Text file', mimeType: 'text/plain' },
  { ext: 'md', name: 'Markdown file', mimeType: 'text/markdown' },
  { ext: 'bdesk', name: 'Brightdesk project', mimeType: 'application/x-brightdesk-project' }
].map(Object.freeze));
const EXTENSIONS = new Set(FILE_TYPES.map(({ ext }) => ext));
const MAX_PATH_LENGTH = 32_767;

function readPath(value, folder) {
  if (typeof value !== 'string' || !value || value.length > MAX_PATH_LENGTH) return null;
  if (value.startsWith('-') || value.includes('\0')) return null;
  let name = value;
  if (/^file:/i.test(value)) {
    try {
      name = fileURLToPath(value);
    } catch {
      return null;
    }
  } else if (/^[a-z][a-z0-9+.-]+:\/\//i.test(value)) return null;
  return EXTENSIONS.has(path.extname(name).slice(1).toLowerCase()) ? path.resolve(folder, name) : null;
}

/** The file named when the program was started. Notes opens one file at a time, so the last one counts. */
function findFile(values, folder = process.cwd()) {
  return (Array.isArray(values) ? values : []).map(value => readPath(value, folder)).findLast(Boolean) ?? null;
}

/** Keeps the file that was asked for until the window is ready to open it. */
function createWaitingFile() {
  let waiting = null;
  return Object.freeze({
    ask(values, folder) {
      waiting = findFile(values, folder) ?? waiting;
    },
    isWaiting: () => waiting !== null,
    take() {
      const file = waiting;
      waiting = null;
      return file;
    }
  });
}

/** The window is only told that a file is waiting. It cannot name a file itself. */
function connectWaitingFile({ ipcMain, isMain, waitingFile, open }) {
  const handle = (name, action) =>
    ipcMain.handle(name, event => {
      if (!isMain(event)) throw new Error('Invalid sender.');
      return action();
    });
  handle('file:is-waiting', () => waitingFile.isWaiting());
  handle('file:open-waiting', () => {
    const file = waitingFile.take();
    return file ? open(file) : null;
  });
  handle('file:forget-waiting', () => void waitingFile.take());
}

module.exports = { FILE_TYPES, findFile, createWaitingFile, connectWaitingFile };
