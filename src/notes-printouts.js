'use strict';

// File printouts: a file is kept with the page, and its pages are shown as they would look on paper.
// Word, Excel and text files get a PDF copy that is made on this computer.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const PICTURES = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);
const DOCUMENTS = new Set(['.docx', '.xlsx', '.csv', '.tsv', '.txt', '.md']);
const FILTERS = [
  {
    name: 'Documents and pictures',
    extensions: ['pdf', ...[...DOCUMENTS, ...PICTURES].map(name => name.slice(1))]
  }
];
const MOST_ROWS = 2000;

const plain = value => String(value ?? '').replace(/[&<>"]/g, letter => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[letter]);

const STYLE = `body{margin:0;color:#1f1f24;font:11pt/1.45 Calibri,Carlito,Arial,sans-serif}h1{font-size:19pt}h2{font-size:15pt}h3{font-size:12.5pt}
table{border-collapse:collapse}td,th{padding:3pt 6pt;border:.75pt solid #8a8a94;vertical-align:top}td.n{text-align:right}tr{break-inside:avoid}
img{max-width:100%}pre{margin:0;font:10pt/1.45 Consolas,"DejaVu Sans Mono",monospace;white-space:pre-wrap;overflow-wrap:anywhere}`;

const cell = value => `<td${typeof value === 'number' || /^-?\d+(?:\.\d+)?$/.test(String(value ?? '')) ? ' class="n"' : ''}>${plain(value)}</td>`;

function paperFor(opened) {
  let body;
  if (opened.kind === 'sheets') {
    body = `<table>${opened.cells
      .slice(0, MOST_ROWS)
      .map(row => `<tr>${row.map(cell).join('')}</tr>`)
      .join('')}</table>`;
  } else body = opened.html ?? `<pre>${plain(opened.text)}</pre>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>${STYLE}</style></head><body>${body}</body></html>`;
}

// Draws the document in a window that is never shown. It runs no scripts, and everything but its own file is refused.
function createPaperMaker(BrowserWindow) {
  return async html => {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-printout-'));
    const file = path.join(folder, 'page.html');
    const window = new BrowserWindow({
      show: false,
      webPreferences: {
        partition: 'notes-printout',
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        javascript: false,
        spellcheck: false
      }
    });
    try {
      const { session } = window.webContents;
      session.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
      session.webRequest.onBeforeRequest(({ url }, answer) => answer({ cancel: !/^(?:file|data|devtools):/.test(url) }));
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      await fs.writeFile(file, html, { mode: 0o600 });
      await window.loadFile(file);
      return await window.webContents.printToPDF({
        pageSize: 'A4',
        printBackground: true,
        margins: { top: 0.7, bottom: 0.7, left: 0.7, right: 0.7 }
      });
    } finally {
      window.destroy();
      await fs.rm(folder, { recursive: true, force: true });
    }
  };
}

function createPrintouts({ getStore, openOfficeFile, toPdf }) {
  async function add(filePath) {
    const store = getStore();
    const extension = path.extname(String(filePath)).toLowerCase();
    if (extension !== '.pdf' && !PICTURES.has(extension) && !DOCUMENTS.has(extension)) {
      throw new Error('Choose a PDF, a Word or Excel file, a text file or a picture.');
    }
    const files = [await store.addFile(filePath)];
    try {
      if (PICTURES.has(extension)) {
        await store.readImagePreview(files[0]);
        return { kind: 'picture', files, show: files[0].id };
      }
      if (extension !== '.pdf') {
        const copy = await toPdf(paperFor(await openOfficeFile(filePath)));
        files.push(await store.importBytes(`${path.basename(filePath, path.extname(filePath)).slice(0, 180)} (printout).pdf`, copy));
      }
      const shown = files.at(-1);
      await store.readPdf(shown);
      return { kind: 'printout', files, show: shown.id };
    } catch (error) {
      await Promise.allSettled(files.map(file => store.removeFile(file)));
      throw error;
    }
  }
  return { add };
}

module.exports = { createPrintouts, createPaperMaker, paperFor, FILTERS };
