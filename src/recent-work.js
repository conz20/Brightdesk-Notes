"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { findFile } = require("./open-from-computer");

// The Brightdesk Suite shows what was worked on last. Each program keeps its own short list for that:
// a title and a time for each piece of work, on this computer only. The work itself is never copied.
const FOLDER = "Brightdesk Recent Work";
const MAX_ENTRIES = 20;
const MAX_TITLE_LENGTH = 200;

function readEntries(file) {
  try {
    const { work } = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(work) ? work : [];
  } catch (error) {
    if (error.code !== "ENOENT")
      console.warn(
        "The recent work list could not be read. Starting a new one.",
        error,
      );
    return [];
  }
}

// "changed" holds the work that was just changed, "ids" all work that still exists.
function updateEntries(entries, { changed, ids }, now) {
  const changedIds = new Set(changed.map(({ id }) => id));
  const existing = new Set(ids);
  return [
    ...changed.map(({ id, title }) => ({
      id,
      title: title.trim().slice(0, MAX_TITLE_LENGTH) || "Untitled",
      changedAt: now,
    })),
    ...entries.filter(({ id }) => existing.has(id) && !changedIds.has(id)),
  ].slice(0, MAX_ENTRIES);
}

function isMessage(message) {
  return (
    Array.isArray(message?.ids) &&
    message.ids.every((id) => typeof id === "string") &&
    Array.isArray(message.changed) &&
    message.changed.every(
      (item) => typeof item?.id === "string" && typeof item.title === "string",
    )
  );
}

function saveRecentWork(file, message, now = Date.now()) {
  const before = readEntries(file);
  const after = updateEntries(before, message, now);
  if (JSON.stringify(after) === JSON.stringify(before)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(
    temporary,
    `${JSON.stringify({ version: 1, work: after }, null, 2)}\n`,
    { mode: 0o600 },
  );
  fs.renameSync(temporary, file);
}

function keepRecentWork(app, ipcMain, productId) {
  if (!/^[a-z]+$/.test(productId || "")) return;
  app.on("session-created", (session) => {
    session.registerPreloadScript({
      type: "frame",
      filePath: path.join(__dirname, "recent-work-preload.js"),
    });
  });
  ipcMain.on("recent-work:changed", (event, message) => {
    const ownPage =
      event.senderFrame === event.sender.mainFrame &&
      event.senderFrame?.url.startsWith("file:");
    if (!ownPage || !isMessage(message)) return;
    const file = path.join(app.getPath("appData"), FOLDER, `${productId}.json`);
    try {
      saveRecentWork(file, message);
    } catch (error) {
      console.warn("The recent work list could not be saved.", error);
    }
  });
}

// Opening a program that is already open shows its window. A second copy could not save its work,
// because both copies use the same storage.
// "waitingFile" keeps a file opened from the computer. The second copy hands it to the one that is open.
function openOnlyOnce(app, BrowserWindow, waitingFile) {
  const startArguments = process.argv.slice(1);
  const sent = waitingFile && { file: findFile(startArguments) };
  if (!app.requestSingleInstanceLock(sent)) {
    app.exit(0);
    return;
  }
  waitingFile?.ask(startArguments);
  const showWindow = () => {
    const windows = BrowserWindow.getAllWindows();
    const target =
      windows.find((window) =>
        /\/(index|terms)\.html/.test(window.webContents.getURL()),
      ) || windows[0];
    if (!target) {
      // On macOS the program can be open without a window. This opens one, as clicking it in the Dock does.
      if (waitingFile?.isWaiting() && app.isReady()) app.emit("activate");
      return;
    }
    if (target.isMinimized()) target.restore();
    target.show();
    target.focus();
    if (waitingFile?.isWaiting()) target.webContents.send("file:waiting");
  };
  app.on("second-instance", (_event, _argv, _folder, given) => {
    waitingFile?.ask([given?.file]);
    showWindow();
  });
  if (!waitingFile) return;
  app.on("open-file", (event, file) => {
    event.preventDefault();
    waitingFile.ask([file]);
    showWindow();
  });
}

module.exports = {
  FOLDER,
  MAX_ENTRIES,
  keepRecentWork,
  openOnlyOnce,
  saveRecentWork,
};
