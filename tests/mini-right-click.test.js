"use strict";

// A right-click shows the formatting bar above the menu, as Word, PowerPoint and OneNote do.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mini = require("../src/frame/mini-toolbar");

const read = (file) =>
  fs
    .readFileSync(path.join(__dirname, "..", "src", file), "utf8")
    .replace(/"/g, "'");

test("the right-click menu asks the bar to show above it, except inside a dialog", () => {
  assert.match(
    read("spelling-menu.js"),
    /if \(!menu\.closest\('dialog'\)\) window\.BrightdeskMiniToolbar\?\.showAt\(\{ x, y \}\);/,
  );
});

test("a right-click outside every editing area shows no bar", () => {
  assert.equal(
    mini.showAt(
      { x: 500, y: 10 },
      { elementFromPoint: () => ({ nodeType: 1 }) },
    ),
    false,
  );
  assert.equal(
    mini.showAt({ x: 500, y: 10 }, { elementFromPoint: () => null }),
    false,
  );
});

test("each started bar is kept and can be shown above a point", () => {
  const source = read("frame/mini-toolbar.js");
  assert.match(
    source,
    /showAt: \(at\) => show\(\{ left: at\.x, top: at\.y, width: 0, height: 0 \}\)/,
  );
  assert.match(source, /started\.push\(handle\);/);
  assert.match(
    source,
    /const handle = place && started\.find\(\(one\) => one\.editor\.contains\(place\)\);/,
  );
});
