"use strict";

// In Notes, the small formatting bar over selected text offers the Home ribbon's own commands, as OneNote does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const windowCode = fs
  .readFileSync(path.join(__dirname, "..", "src", "notes-window.js"), "utf8")
  .replace(/"/g, "'");
const barCode = windowCode.slice(
  windowCode.indexOf("function startNotesMiniToolbar"),
  windowCode.indexOf("window.BrightdeskProductWindow = Object.freeze"),
);

test("the bar starts on the page editor when the Notes window opens", () => {
  assert.match(
    windowCode,
    /const editor = \$\('notes-editor'\);\s*startNotesMiniToolbar\(editor\);/,
  );
  assert.ok(barCode.includes("window.BrightdeskMiniToolbar"));
});

test("its buttons are the Home ribbon commands, in OneNote order", () => {
  const captions = [...barCode.matchAll(/caption: '([^']+)'/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(captions, [
    "Bold",
    "Italic",
    "Underline",
    "Highlight",
    "Text colour",
    "Bullets",
    "Numbering",
    "Decrease indent",
    "Increase indent",
  ]);
  for (const call of [
    "formatNote('bold')",
    "formatNote('italic')",
    "formatNote('underline')",
    "formatNote('insertUnorderedList')",
    "formatNote('insertOrderedList')",
    "formatNotesParagraph('outdent')",
    "formatNotesParagraph('indent')",
    "paint('Highlight', MARKERS, 'hiliteColor')",
    "paint('Text colour', TEXT_COLOURS, 'foreColor')",
    "applyNotesTextStyle(command, value)",
  ])
    assert.ok(barCode.includes(call), call);
});

test("the colour buttons keep the selection the way the ribbon colour buttons do", () => {
  assert.match(barCode, /\]\.forEach\(preserveNotesSelectionOnControl\)/);
});
