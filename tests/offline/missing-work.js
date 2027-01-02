"use strict";

// Loaded into the real Notes before it starts (electron -r). One step for each time it is opened.
const fs = require("node:fs");
const { app, dialog, BrowserWindow } = require("electron");
// How a person starts a page and types on it in Notes.
const steps = {
  storageKey: "brightdesk-docs-v3",
  editorId: "notes-editor",
  startNewWork:
    "document.getElementById('notes-add-page').click(); await wait(600);",
  typeWords: (words) => `
    const editor = document.getElementById('notes-editor');
    editor.focus();
    editor.insertAdjacentHTML('beforeend', '<p>${words}</p>');
    editor.dispatchEvent(new Event('input', { bubbles: true }));`,
};

const WORDS = "Kept while it could not be opened";
const step = process.env.BRIGHTDESK_MISSING_STEP;
const result = {};
app.commandLine.appendSwitch("proxy-server", "127.0.0.1:9");
// Left unanswered, so the window stays as it is while it is looked at.
dialog.showMessageBox = (...values) => {
  result.message = values.at(-1).message;
  return new Promise(() => {});
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what) {
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${what}.`);
}
const showing = (file) =>
  BrowserWindow.getAllWindows().find(
    (w) =>
      !w.isDestroyed() &&
      !w.webContents.isLoading() &&
      w.webContents.getURL().endsWith(file),
  );
const run = (win, code) =>
  win.webContents.executeJavaScript(
    `(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); ${code} })()`,
    true,
  );
const saved = `return (localStorage.getItem('${steps.storageKey}') || '').includes('${WORDS}');`;

async function open() {
  if (step === "missing") {
    await until(() => result.message, "the message");
    await sleep(1500);
    const [win] = BrowserWindow.getAllWindows();
    result.keys = await run(win, "return Object.keys(localStorage);");
    return;
  }
  if (step === "write") {
    const terms = await until(() => showing("terms.html"), "the agreement");
    await run(
      terms,
      `
    for (const e of document.querySelectorAll('*')) if (e.scrollHeight > e.clientHeight) { e.scrollTop = e.scrollHeight; e.dispatchEvent(new Event('scroll')); }
    const tick = document.querySelector('input[type=checkbox]'); if (tick && !tick.checked) tick.click();
    await wait(300); setTimeout(() => document.getElementById('accept').click(), 100);`,
    );
  }
  const win = await until(() => showing("index.html"), "the Notes window");
  await run(
    win,
    `for (let i = 0; i < 100 && !document.getElementById('${steps.editorId}'); i += 1) await wait(200);`,
  );
  if (step === "write") {
    await run(win, `${steps.startNewWork} ${steps.typeWords(WORDS)}`);
    await run(
      win,
      `await window.brightdesk.installLanguagePack('de-DE'); localStorage.setItem('brightdesk-display-language', 'de-DE');`,
    );
    win.webContents.reload();
    await sleep(1000);
    await until(() => showing("index.html"), "the window to open in German");
    // Long enough for the product to note that there is saved work, and for it to reach the disk.
    await sleep(8000);
  }
  result.saved = await run(win, saved);
}

app.whenReady().then(async () => {
  try {
    await open();
  } catch (error) {
    result.error = String(error?.stack || error);
  }
  fs.writeFileSync(
    process.env.BRIGHTDESK_MISSING_RESULT,
    JSON.stringify(result, null, 2),
  );
  app.exit(0);
});
