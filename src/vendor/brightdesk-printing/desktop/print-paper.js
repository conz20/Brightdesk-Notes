'use strict';

// Sends finished paper to a printer: the same PDF that the preview shows, so the two are always alike.
//
// Printing the product window itself is not enough. Electron leaves out margins of a chosen size and chosen
// pages when it prints without a window of its own, so everything came out edge to edge and in full.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const READY_WITHIN = 120_000;
const wait = time => new Promise(resolve => setTimeout(resolve, time));

// How many pages the PDF reader of Electron has ready. Printing before that gives a blank page and no error.
const PAGES_READY = `(() => {
  const reader = document.querySelector('pdf-viewer');
  return reader?.shadowRoot?.querySelector('viewer-toolbar')?.docLength || reader?.docLength_ || 0;
})()`;

async function untilReady(contents, count, readyWithin) {
  const end = Date.now() + readyWithin;
  while (Date.now() < end) {
    if (contents.isDestroyed()) break;
    const reader = contents.mainFrame.framesInSubtree.find(frame => frame.url.startsWith('chrome-extension://'));
    const ready = reader ? await reader.executeJavaScript(PAGES_READY).catch(() => 0) : 0;
    if (ready === count) return;
    await wait(40);
  }
  throw new Error('The pages could not be made ready for the printer.');
}

function openHiddenWindow() {
  const { BrowserWindow } = require('electron');
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      plugins: true,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      partition: 'brightdesk-print'
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  return window;
}

async function printPaper(pdf, count, options, { openWindow = openHiddenWindow, folder = os.tmpdir(), readyWithin = READY_WITHIN } = {}) {
  // Only this person can read the folder, and it is gone as soon as the printer has the pages.
  const place = await fs.mkdtemp(path.join(folder, 'brightdesk-print-'));
  let window = null;
  try {
    const file = path.join(place, 'paper.pdf');
    await fs.writeFile(file, pdf, { mode: 0o600, flag: 'wx' });
    window = openWindow();
    await window.loadFile(file);
    await untilReady(window.webContents, count, readyWithin);
    return await new Promise(resolve => {
      window.once('closed', () => resolve({ printed: false, reason: '' }));
      window.webContents.print(options, (printed, reason) => resolve({ printed, reason: reason || '' }));
    });
  } finally {
    if (window && !window.isDestroyed()) window.destroy();
    await fs.rm(place, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 200
    });
  }
}

module.exports = { printPaper };
