"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { blockSpellCheckDownloads } = require("../src/spellcheck-network");

function downloadAddress(platform) {
  const app = new EventEmitter();
  let address = null;
  blockSpellCheckDownloads(app, platform);
  app.emit("session-created", {
    setSpellCheckerDictionaryDownloadURL: (url) => {
      address = url;
    },
  });
  return address;
}

test("every new session on Windows and Linux looks for dictionaries on this computer only", () => {
  for (const platform of ["win32", "linux"])
    assert.equal(new URL(downloadAddress(platform)).protocol, "file:");
});

test("macOS keeps its own spell checker unchanged", () => {
  assert.equal(downloadAddress("darwin"), null);
});

test("the guard is in place before the first session can start", () => {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "src", "main.js"),
    "utf8",
  );
  const guard = main.indexOf("\nblockSpellCheckDownloads(app);");
  assert.ok(guard > 0, "src/main.js must call blockSpellCheckDownloads(app)");
  assert.ok(guard < main.indexOf("app.whenReady()"));
});
