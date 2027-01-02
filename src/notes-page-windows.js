"use strict";

// Extra windows that each show one page. They never save anything themselves: every change goes to the main window,
// which cleans it and is the only one that writes the notebooks. So two windows can never overwrite each other's work.
const path = require("node:path");

const MOST_WINDOWS = 6;
const MOST_TEXT = 12 * 1024 * 1024;
const PAGE_ID = /^[0-9a-z-]{8,64}$/i;

const textOf = (value, most = 400) =>
  typeof value === "string" ? value.slice(0, most) : "";

function connectPageWindows({ electron, isMain, getWindow }) {
  const { BrowserWindow, ipcMain, Menu } = electron;
  const open = new Map();
  const tellMain = (message) => {
    const main = getWindow();
    if (main && !main.isDestroyed())
      main.webContents.send("notes:page-window:message", message);
  };
  const handle = (channel, action) =>
    ipcMain.handle(channel, (event, ...values) => {
      if (!isMain(event)) throw new Error("Invalid sender.");
      return action(...values);
    });
  const ownerOf = (event) =>
    [...open.values()].find(
      (item) =>
        !item.window.isDestroyed() &&
        item.window.webContents === event.sender &&
        event.senderFrame === event.sender.mainFrame,
    );

  function checked(state) {
    if (
      !PAGE_ID.test(state?.pageId || "") ||
      typeof state.html !== "string" ||
      state.html.length > MOST_TEXT
    )
      throw new Error("This page cannot be shown in a new window.");
    return state;
  }

  function show(item) {
    item.window.setTitle(
      `${textOf(item.state.title, 200) || "Untitled page"} - Brightdesk Notes`,
    );
    if (item.ready) item.window.webContents.send("note-page:state", item.state);
  }

  // Corrections for a wrong word, then cut, copy and paste, in the words of the window.
  function addMenu(item) {
    const { webContents } = item.window;
    webContents.on(
      "context-menu",
      (
        _event,
        { isEditable, selectionText, misspelledWord, dictionarySuggestions },
      ) => {
        const name = (word) => textOf(item.state.words?.[word], 60) || word;
        const fixes =
          isEditable && misspelledWord
            ? (dictionarySuggestions || []).slice(0, 5)
            : [];
        const choices = [
          ...fixes.map((word) => ({
            label: word,
            click: () => webContents.replaceMisspelling(word),
          })),
          ...(fixes.length ? [{ type: "separator" }] : []),
          ...(isEditable ? [{ label: name("Cut"), role: "cut" }] : []),
          ...(isEditable || selectionText
            ? [{ label: name("Copy"), role: "copy" }]
            : []),
          ...(isEditable ? [{ label: name("Paste"), role: "paste" }] : []),
        ];
        if (choices.length)
          Menu.buildFromTemplate(choices).popup({ window: item.window });
      },
    );
  }

  function start(state) {
    const main = getWindow();
    const [x, y] = main.getPosition();
    const step = 32 * (open.size + 1);
    const window = new BrowserWindow({
      width: 560,
      height: 640,
      minWidth: 340,
      minHeight: 300,
      x: x + 120 + step,
      y: y + 60 + step,
      title: "Brightdesk Notes",
      backgroundColor: state.isDark === true ? "#222226" : "#ffffff",
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "notes-page-preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    const item = { window, state, ready: false };
    open.set(state.pageId, item);
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", (event) => event.preventDefault());
    // The title is the title of the page, not of the file it is drawn with.
    window.on("page-title-updated", (event) => event.preventDefault());
    window.on("closed", () => {
      open.delete(state.pageId);
      tellMain({ kind: "closed", pageId: state.pageId });
    });
    addMenu(item);
    show(item);
    void window.loadFile(path.join(__dirname, "note-page.html"));
  }

  const closeAll = () =>
    [...open.values()].forEach(({ window }) => window.destroy());

  handle("notes:page-window:open", (wanted) => {
    const state = checked(wanted);
    const there = open.get(state.pageId);
    if (there) {
      there.state = state;
      show(there);
      if (there.window.isMinimized()) there.window.restore();
      there.window.focus();
      return true;
    }
    if (open.size >= MOST_WINDOWS) return false;
    if (!open.size) getWindow().once("closed", closeAll);
    start(state);
    return true;
  });
  handle("notes:page-window:update", (wanted) => {
    const state = checked(wanted);
    const there = open.get(state.pageId);
    if (!there) return;
    there.state = state;
    show(there);
  });
  handle("notes:page-window:close", (pageId) =>
    open.get(pageId)?.window.destroy(),
  );

  ipcMain.on("note-page:ready", (event) => {
    const item = ownerOf(event);
    if (!item) return;
    item.ready = true;
    show(item);
  });
  ipcMain.on("note-page:change", (event, change) => {
    const item = ownerOf(event);
    if (
      !item ||
      item.state.locked === true ||
      typeof change?.html !== "string" ||
      change.html.length > MOST_TEXT
    )
      return;
    const title = textOf(change.title, 200);
    item.window.setTitle(
      `${title.trim() || "Untitled page"} - Brightdesk Notes`,
    );
    tellMain({
      kind: "change",
      pageId: item.state.pageId,
      edition: change.edition,
      title,
      html: change.html,
    });
  });
  ipcMain.on("note-page:link", (event, address) => {
    const item = ownerOf(event);
    if (item && typeof address === "string" && address.length <= 2048)
      tellMain({ kind: "link", pageId: item.state.pageId, address });
  });
  ipcMain.on("note-page:on-top", (event, on) =>
    ownerOf(event)?.window.setAlwaysOnTop(on === true),
  );

  return { closeAll };
}

module.exports = { connectPageWindows, MOST_WINDOWS };
