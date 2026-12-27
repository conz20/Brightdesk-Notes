"use strict";

// The window side of imported templates in Notes: a Word template becomes a new page, cleaned like pasted content.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("an imported template is drawn in a frame that runs nothing and fetches nothing", () => {
  const gallery = read("frame/template-gallery.js");
  assert.match(gallery, /frame\.setAttribute\('sandbox', ''\)/);
  assert.match(
    gallery,
    /default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:/,
  );
  assert.doesNotMatch(gallery, /allow-scripts|allow-same-origin/);
});

test("the File page passes the imported templates to the gallery and closes before opening one", () => {
  const area = read("frame/file-area.js");
  assert.match(
    area,
    /own: product\.templates\.own && \{ \.\.\.product\.templates\.own, open: id => then\(\(\) => product\.templates\.own\.open\(id\)\)\(\) \}/,
  );
});

test("a Word template becomes a new page in the open notebook, cleaned like pasted content", () => {
  assert.match(
    read("notes-window.js"),
    /open: async id => createNotesPageFromImport\(await window\.brightdesk\.templates\.open\(id\)\)/,
  );
  const app = read("app.js");
  const made = app.slice(
    app.indexOf("function createNotesPageFromImport"),
    app.indexOf("async function moveNotesPage"),
  );
  assert.match(
    made,
    /content: safeHtml\(made\.html\)/,
    "the HTML from the file is cleaned before it is kept",
  );
  assert.match(made, /format: 'html'/);
  assert.match(
    made,
    /window\.BrightdeskNotesLock\.refuse\(\)/,
    "a locked section is not written to",
  );
  const main = read("main.js");
  assert.match(main, /families: \['word'\]/);
  assert.match(main, /kind: 'notes-page'/);
});

test("the window reaches imported templates only by id, never by a file path", () => {
  const preload = read("preload.js");
  const start = preload.indexOf("templates: Object.freeze({");
  const bridge = preload.slice(start, preload.indexOf("}),", start));
  assert.ok(start > 0);
  assert.doesNotMatch(bridge, /path|file/i);
});
