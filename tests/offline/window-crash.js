"use strict";

// Loaded into the real Notes before it starts (electron -r). It adds some words, stops the window's
// process by force, answers the restart message as a person would, and looks for the words.
const fs = require("node:fs");
const { app, dialog, BrowserWindow } = require("electron");
// How a person starts a page and finds it again in Notes.
const steps = {
  storageKey: 'brightdesk-docs-v3',
  editorId: 'notes-editor',
  startNewWork: "document.getElementById('notes-add-page').click(); await wait(600);",
  search: words => `
    const search = document.getElementById('notes-search');
    search.value = ${JSON.stringify(words)};
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(1200);
    return document.querySelectorAll('.notes-search-result').length;`
};

const WORDS = "Kept after the window stopped";
const result = { messages: [] };
app.commandLine.appendSwitch("proxy-server", "127.0.0.1:9");
dialog.showMessageBox = async (...values) => {
  const options = values.at(-1);
  result.messages.push({
    message: options.message,
    detail: options.detail,
    buttons: options.buttons,
  });
  return { response: 0 };
};

const COPY = `${process.env.BRIGHTDESK_CRASH_RESULT}.copy.txt`;
dialog.showSaveDialog = async () => ({ canceled: false, filePath: COPY });

// What the system said about each stop, for the report when something is missing.
const stops = [];
app.on("web-contents-created", (_event, contents) =>
  contents.on("render-process-gone", (_stop, details) =>
    stops.push(`${details.reason} (${details.exitCode})`),
  ),
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what) {
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await sleep(200);
  }
  const states = BrowserWindow.getAllWindows().map((w) =>
    w.webContents.isCrashed() ? "stopped" : "running",
  );
  throw new Error(
    `Timed out waiting for ${what}. Stops: ${stops.join(", ") || "none"}. Windows: ${states.join(", ") || "none"}.`,
  );
}
const showing = (file) =>
  BrowserWindow.getAllWindows().find(
    (w) =>
      !w.isDestroyed() &&
      !w.webContents.isCrashed() &&
      !w.webContents.isLoading() &&
      w.webContents.getURL().endsWith(file),
  );
const run = (win, code) =>
  win.webContents.executeJavaScript(
    `(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); ${code} })()`,
    true,
  );
const ready = `for (let i = 0; i < 100 && !document.getElementById('${steps.editorId}'); i += 1) await wait(200);`;

// On GitHub's Linux machines forcefullyCrashRenderer leaves the window running, so its process is ended directly.
function stopWindow(win) {
  if (process.platform === "linux")
    process.kill(win.webContents.getOSProcessId(), "SIGKILL");
  else win.webContents.forcefullyCrashRenderer();
}

async function crashAndReturn() {
  const terms = await until(() => showing("terms.html"), "the agreement");
  await run(
    terms,
    `
    for (const e of document.querySelectorAll('*')) if (e.scrollHeight > e.clientHeight) { e.scrollTop = e.scrollHeight; e.dispatchEvent(new Event('scroll')); }
    const tick = document.querySelector('input[type=checkbox]'); if (tick && !tick.checked) tick.click();
    await wait(300); setTimeout(() => document.getElementById('accept').click(), 100);`,
  );
  const product = await until(
    () => showing("index.html"),
    "the Notes window",
  );
  await run(
    product,
    `${ready} ${steps.startNewWork} 
    const editor = document.getElementById('${steps.editorId}');
    editor.focus();
    editor.insertAdjacentHTML('beforeend', '<p>${WORDS}</p>');
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(1500);`,
  );
  result.foundBefore = await run(product, steps.search(WORDS));
  stopWindow(product);
  await until(() => result.messages.length, "the restart message");
  await until(() => showing("index.html"), "the window to start again");
  result.savedAfter = await run(
    product,
    `return (localStorage.getItem('${steps.storageKey}') || '').includes('${WORDS}');`,
  );
  await run(product, ready);
  for (let i = 0; i < 10 && !result.foundAfter; i += 1) {
    result.foundAfter = await run(product, steps.search(WORDS));
    if (!result.foundAfter) await sleep(1000);
  }
  // The same again after choosing German, as a person does in the language settings.
  await run(
    product,
    `await window.brightdesk.installLanguagePack('de-DE'); localStorage.setItem('brightdesk-display-language', 'de-DE');`,
  );
  product.webContents.reload();
  await sleep(1000);
  await until(() => showing("index.html"), "the window to open in German");
  await until(
    () => run(product, "return document.body.innerText.includes('Automatisch speichern');"),
    "German words in the window",
  );
  stopWindow(product);
  await until(() => result.messages.length > 1, "the restart message in German");
  await until(() => showing("index.html"), "the window to start once more");
  result.savedAtEnd = await run(
    product,
    `return (localStorage.getItem('${steps.storageKey}') || '').includes('${WORDS}');`,
  );
  // The end of the saved work is missing, as after a fault on the disk.
  result.damaged = await run(
    product,
    `const text = localStorage.getItem('${steps.storageKey}').slice(0, -20); localStorage.setItem('${steps.storageKey}', text); return text;`,
  );
  product.webContents.reload();
  await until(() => result.messages.length > 2, "the damaged work message");
  await until(
    () => fs.existsSync(COPY) && fs.readFileSync(COPY, "utf8"),
    "the saved copy",
  );
  result.copy = fs.readFileSync(COPY, "utf8");
  result.kept = await run(
    product,
    `return localStorage.getItem('${steps.storageKey}-damaged');`,
  );
}

app.whenReady().then(async () => {
  try {
    await crashAndReturn();
  } catch (error) {
    result.error = String(error?.stack || error);
  }
  fs.writeFileSync(
    process.env.BRIGHTDESK_CRASH_RESULT,
    JSON.stringify(result, null, 2),
  );
  app.exit(0);
});
