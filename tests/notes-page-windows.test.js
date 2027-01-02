"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const {
  connectPageWindows,
  MOST_WINDOWS,
} = require("../src/notes-page-windows");

function desk() {
  const handlers = new Map();
  const listeners = new Map();
  const made = [];
  class FakeWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.sent = [];
      this.gone = false;
      this.webContents = Object.assign(new EventEmitter(), {
        send: (...message) => this.sent.push(message),
        setWindowOpenHandler: (answer) => (this.opensLinks = answer()),
        mainFrame: {},
      });
      made.push(this);
    }
    getPosition = () => [0, 0];
    setTitle = (title) => (this.title = title);
    isMinimized = () => false;
    focus = () => (this.focused = true);
    loadFile = async (file) => (this.file = file);
    setAlwaysOnTop = (on) => (this.onTop = on);
    isDestroyed = () => this.gone;
    destroy() {
      if (this.gone) return;
      this.gone = true;
      this.emit("closed");
    }
  }
  const main = new FakeWindow({});
  made.length = 0;
  const electron = {
    BrowserWindow: FakeWindow,
    Menu: {},
    ipcMain: {
      handle: (channel, action) => handlers.set(channel, action),
      on: (channel, action) => listeners.set(channel, action),
    },
  };
  const windows = connectPageWindows({
    electron,
    isMain: (event) => event.sender === main.webContents,
    getWindow: () => main,
  });
  const ask = (channel, ...values) =>
    handlers.get(`notes:page-window:${channel}`)(
      { sender: main.webContents },
      ...values,
    );
  const fromPage = (window, channel, value) =>
    listeners.get(`note-page:${channel}`)(
      { sender: window.webContents, senderFrame: window.webContents.mainFrame },
      value,
    );
  return { main, made, windows, handlers, listeners, ask, fromPage };
}
const state = (pageId, more = {}) => ({
  pageId,
  edition: 1,
  title: "Plan",
  html: "<p>One</p>",
  words: {},
  ...more,
});

test("a page window gets its page when it is ready, and hands changes to the main window", () => {
  const { main, made, ask, fromPage } = desk();
  assert.equal(ask("open", state("page-0001")), true);
  const [window] = made;
  assert.equal(window.title, "Plan - Brightdesk Notes");
  assert.deepEqual(window.sent, [], "nothing is sent before it can be shown");
  fromPage(window, "ready");
  assert.equal(window.sent[0][1].html, "<p>One</p>");
  fromPage(window, "change", { edition: 1, title: "New", html: "<p>Two</p>" });
  assert.deepEqual(main.sent, [
    [
      "notes:page-window:message",
      {
        kind: "change",
        pageId: "page-0001",
        edition: 1,
        title: "New",
        html: "<p>Two</p>",
      },
    ],
  ]);
  assert.equal(window.title, "New - Brightdesk Notes");
});

test("the window is closed in: no preload of the main window, no links, no other pages", () => {
  const { made, ask } = desk();
  ask("open", state("page-0001"));
  const { webPreferences } = made[0].options;
  assert.match(webPreferences.preload, /notes-page-preload\.js$/);
  assert.deepEqual(
    [
      webPreferences.sandbox,
      webPreferences.contextIsolation,
      webPreferences.nodeIntegration,
    ],
    [true, true, false],
  );
  assert.deepEqual(made[0].opensLinks, { action: "deny" });
  let stopped = false;
  made[0].webContents.emit("will-navigate", {
    preventDefault: () => (stopped = true),
  });
  assert.equal(stopped, true);
});

test("only the main window can open pages, and only a page window can change its page", () => {
  const { main, made, handlers, listeners, ask, fromPage } = desk();
  ask("open", state("page-0001", { locked: true }));
  const stranger = { sender: made[0].webContents, senderFrame: {} };
  for (const channel of ["open", "update", "close"])
    assert.throws(
      () =>
        handlers.get(`notes:page-window:${channel}`)(
          stranger,
          state("page-0002"),
        ),
      /Invalid sender/,
    );
  fromPage(made[0], "change", { edition: 1, title: "x", html: "x" });
  listeners.get("note-page:change")(
    { sender: {}, senderFrame: {} },
    { edition: 1, title: "x", html: "x" },
  );
  listeners.get("note-page:change")(stranger, {
    edition: 1,
    title: "x",
    html: "x",
  });
  assert.deepEqual(
    main.sent,
    [],
    "a locked page, a stranger and a frame inside the page are ignored",
  );
  for (const wrong of [null, state("../x"), state("page-0003", { html: 5 })])
    assert.throws(() => ask("open", wrong), /cannot be shown/);
});

test("the same page is not opened twice, there is a most, and all close with the main window", () => {
  const { main, made, ask } = desk();
  ask("open", state("page-0001"));
  ask("open", state("page-0001", { title: "Again" }));
  assert.equal(made.length, 1);
  assert.equal(made[0].focused, true);
  for (let number = 2; number <= MOST_WINDOWS; number += 1)
    assert.equal(ask("open", state(`page-000${number}`)), true);
  assert.equal(ask("open", state("page-0099")), false);
  made[0].destroy();
  assert.equal(ask("open", state("page-0099")), true, "closing one makes room");
  main.emit("closed");
  assert.ok(made.every((window) => window.gone));
});
