"use strict";

// The window is built from a page that must never be seen itself, not even for a moment while it opens.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = path.join(__dirname, "..", "src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8");

test("nothing is drawn until the Notes window has started", () => {
  const head = read("index.html").split("</head>")[0];
  assert.ok(
    head.includes('<link rel="stylesheet" href="first-drawing.css" />'),
    "the style must be in the head, so that it counts before the first drawing",
  );
  assert.ok(read("first-drawing.css").includes("html:not(.bd-window) body { visibility: hidden; }"));
});

test("starting the Notes window is what shows it", () => {
  assert.match(
    read("frame/frame-window.js"),
    /document\.documentElement\.classList\.add\(["']bd-window["']/,
  );
});
