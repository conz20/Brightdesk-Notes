"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  MAX_ENTRIES,
  openOnlyOnce,
  saveRecentWork,
} = require("../src/recent-work");
const { createWorkWatcher, readWork } = require("../src/recent-work-preload");

const titles = (appId, value) =>
  readWork(appId, JSON.stringify(value)).map(
    ({ id, title }) => `${id}: ${title}`,
  );

test("every program's saved work is found with its title", () => {
  for (const id of ["pages", "sheets", "slides", "todo"]) {
    assert.deepEqual(titles(id, { [id]: { title: "Budget" } }), [
      `${id}: Budget`,
    ]);
  }
  const page = { id: "p1", title: "Ideas" };
  const notebooks = [{ sections: [{ pages: [page] }, { pages: [] }] }];
  assert.deepEqual(titles("notes", { notes: { notebooks } }), ["p1: Ideas"]);
  assert.deepEqual(titles("notes", { notes: { workspace: { notebooks } } }), [
    "p1: Ideas",
  ]);
  assert.deepEqual(
    titles("lists", { lists: { lists: [{ id: "l1", name: "Books" }] } }),
    ["l1: Books"],
  );
  assert.deepEqual(titles("forms", [{ id: "f1", title: "Survey" }]), [
    "f1: Survey",
  ]);
  assert.deepEqual(titles("planner", [{ id: "g1", title: "Move" }]), [
    "g1: Move",
  ]);
  assert.deepEqual(titles("database", { name: "Stock", tables: [] }), [
    "database: Stock",
  ]);
  assert.deepEqual(titles("loop", [{ id: "w1", pages: [page] }]), [
    "p1: Ideas",
  ]);
  assert.equal(readWork("pages", null), null);
});

test("only work that a person changes is reported", () => {
  let saved = JSON.stringify([
    { id: "a", title: "Old" },
    { id: "b", title: "Other" },
  ]);
  const reports = [];
  const watcher = createWorkWatcher({
    appId: "planner",
    readSaved: () => saved,
    report: (message) => reports.push(message),
  });
  watcher.check();
  assert.deepEqual(
    reports,
    [],
    "nothing is reported before the person does anything",
  );
  watcher.begin();
  watcher.check();
  assert.deepEqual(reports.splice(0), [{ changed: [], ids: ["a", "b"] }]);
  saved = JSON.stringify([
    { id: "a", title: "New" },
    { id: "b", title: "Other" },
  ]);
  watcher.check();
  watcher.check();
  assert.deepEqual(reports.splice(0), [
    { changed: [{ id: "a", title: "New" }], ids: ["a", "b"] },
  ]);
  saved = JSON.stringify([{ id: "a", title: "New" }]);
  watcher.check();
  assert.deepEqual(
    reports.splice(0),
    [{ changed: [], ids: ["a"] }],
    "deleted work is taken off the list",
  );
});

test("choosing another slide is not a change", () => {
  const deck = (current) =>
    JSON.stringify({ slides: { title: "Talk", slides: [], current } });
  assert.deepEqual(readWork("slides", deck(0)), readWork("slides", deck(3)));
});

test("the list keeps the newest work first, without deleted work and without growing", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-recent-"));
  const file = path.join(folder, "deeper", "pages.json");
  const read = () => JSON.parse(fs.readFileSync(file, "utf8")).work;
  try {
    saveRecentWork(
      file,
      { changed: [{ id: "a", title: " First " }], ids: ["a"] },
      1,
    );
    saveRecentWork(
      file,
      { changed: [{ id: "b", title: "" }], ids: ["a", "b"] },
      2,
    );
    assert.deepEqual(read(), [
      { id: "b", title: "Untitled", changedAt: 2 },
      { id: "a", title: "First", changedAt: 1 },
    ]);
    saveRecentWork(
      file,
      { changed: [{ id: "a", title: "First" }], ids: ["a"] },
      3,
    );
    assert.deepEqual(read(), [{ id: "a", title: "First", changedAt: 3 }]);
    const ids = Array.from(
      { length: MAX_ENTRIES + 5 },
      (_, index) => `n${index}`,
    );
    saveRecentWork(
      file,
      { changed: ids.map((id) => ({ id, title: id })), ids },
      4,
    );
    assert.equal(read().length, MAX_ENTRIES);
    fs.writeFileSync(file, "not a list");
    saveRecentWork(
      file,
      { changed: [{ id: "a", title: "Again" }], ids: ["a"] },
      5,
    );
    assert.deepEqual(
      read(),
      [{ id: "a", title: "Again", changedAt: 5 }],
      "a damaged list is replaced",
    );
    assert.deepEqual(fs.readdirSync(path.dirname(file)), ["pages.json"]);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test("opening the program again shows the window that is already open", () => {
  const calls = [];
  const start = (hasLock, windows) => {
    const listeners = {};
    openOnlyOnce(
      {
        requestSingleInstanceLock: () => hasLock,
        exit: () => calls.push("exit"),
        on: (name, run) => {
          listeners[name] = run;
        },
      },
      { getAllWindows: () => windows },
    );
    return listeners;
  };
  assert.deepEqual(Object.keys(start(false, [])), []);
  assert.deepEqual(calls.splice(0), ["exit"], "the second copy stops");
  const window = (page) => ({
    webContents: { getURL: () => `file:///app/src/${page}.html` },
    isMinimized: () => true,
    restore: () => calls.push(`restore ${page}`),
    show: () => calls.push(`show ${page}`),
    focus: () => calls.push(`focus ${page}`),
  });
  start(true, [window("audience"), window("index")])["second-instance"]();
  assert.deepEqual(calls, ["restore index", "show index", "focus index"]);
});

test("the program starts with both, before anything else is set up", () => {
  const main = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
  assert.match(main, /\nopenOnlyOnce\(app, BrowserWindow, waitingFile\);\n/);
  assert.match(
    main,
    /\nkeepRecentWork\(app, ipcMain, packageConfig\.brightdeskAppId\);\n/,
  );
});
