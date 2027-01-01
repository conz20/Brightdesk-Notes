"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Notes = require("../src/notes-service");

// Changing the colour and thickness of ink strokes that are already on a page.
let idSequence = 0;
const fixedNow = () => "2026-12-30T00:00:00.000Z";
function pageWithInk() {
  const document = Notes.createNotesWorkspace({
    ownerId: "owner-1",
    now: fixedNow,
    createId: () => `ink-${++idSequence}`,
  });
  const notebook = document.notebooks[0];
  const page = notebook.sections[0].pages[0];
  Notes.addInkStroke(
    notebook,
    page.id,
    {
      color: "#287fa5",
      width: 2,
      points: [
        [0.1, 0.1],
        [0.2, 0.2],
      ],
    },
    "owner-1",
  );
  Notes.addInkStroke(
    notebook,
    page.id,
    {
      color: "#111111",
      width: 4,
      points: [
        [0.4, 0.4],
        [0.5, 0.5],
      ],
    },
    "owner-1",
  );
  Notes.addInkStroke(
    notebook,
    page.id,
    {
      color: "#fff2a8",
      width: 12,
      tool: "highlighter",
      points: [
        [0.6, 0.6],
        [0.7, 0.7],
      ],
    },
    "owner-1",
  );
  return { document, notebook, page };
}

test("chosen strokes take a new colour and keep everything else", () => {
  const { notebook, page } = pageWithInk();
  const before = JSON.parse(JSON.stringify(page.inkStrokes));
  assert.equal(
    Notes.restyleInkStrokes(
      notebook,
      page.id,
      [0, 2],
      { color: "#C0392B" },
      "owner-1",
    ),
    2,
  );
  assert.equal(page.inkStrokes[0].color, "#c0392b");
  assert.equal(page.inkStrokes[2].color, "#c0392b");
  assert.equal(
    page.inkStrokes[1].color,
    "#111111",
    "a stroke that was not chosen is left alone",
  );
  for (const index of [0, 2]) {
    assert.deepEqual(page.inkStrokes[index].points, before[index].points);
    assert.equal(page.inkStrokes[index].width, before[index].width);
    assert.equal(page.inkStrokes[index].tool, before[index].tool);
  }
});

test("chosen strokes take a new thickness, or a new colour and thickness together", () => {
  const { notebook, page } = pageWithInk();
  assert.equal(
    Notes.restyleInkStrokes(notebook, page.id, [1], { width: 9 }, "owner-1"),
    1,
  );
  assert.equal(page.inkStrokes[1].width, 9);
  assert.equal(
    Notes.restyleInkStrokes(
      notebook,
      page.id,
      [0, 1],
      { color: "#2e7d32", width: 6 },
      "owner-1",
    ),
    2,
  );
  assert.deepEqual(
    page.inkStrokes.slice(0, 2).map((stroke) => [stroke.color, stroke.width]),
    [
      ["#2e7d32", 6],
      ["#2e7d32", 6],
    ],
  );
});

test("strokes that already look that way are not counted, and the page is only touched when something changed", () => {
  const { notebook, page } = pageWithInk();
  page.updatedAt = "untouched";
  assert.equal(
    Notes.restyleInkStrokes(
      notebook,
      page.id,
      [0],
      { color: "#287FA5", width: 2 },
      "owner-1",
    ),
    0,
  );
  assert.equal(page.updatedAt, "untouched");
  assert.equal(
    Notes.restyleInkStrokes(notebook, page.id, [0, 1], { width: 4 }, "owner-1"),
    1,
  );
  assert.notEqual(page.updatedAt, "untouched");
});

test("nothing changes when any part of the change is wrong", () => {
  const { notebook, page } = pageWithInk();
  const before = JSON.stringify(page.inkStrokes);
  const wrong = [
    [[0, 9], { color: "#000000" }, /invalid stroke index/],
    [[0, 0], { color: "#000000" }, /invalid stroke index/],
    [[1.5], { color: "#000000" }, /invalid stroke index/],
    [[], { color: "#000000" }, /between 1 and 500/],
    [[0], { color: "red" }, /six-digit HEX/],
    [[0], { width: 0 }, /between 1 and 20/],
    [[0], { width: 21 }, /between 1 and 20/],
    [[0], { color: "#000000", width: Number.NaN }, /between 1 and 20/],
    [[0], {}, /colour or a thickness/],
    [[0], null, /colour or a thickness/],
  ];
  for (const [indexes, style, message] of wrong) {
    assert.throws(
      () =>
        Notes.restyleInkStrokes(notebook, page.id, indexes, style, "owner-1"),
      message,
    );
  }
  assert.equal(JSON.stringify(page.inkStrokes), before);
});

test("only someone who may edit the page can change its ink", () => {
  const { notebook, page } = pageWithInk();
  assert.throws(
    () =>
      Notes.restyleInkStrokes(
        notebook,
        page.id,
        [0],
        { color: "#000000" },
        "someone-else",
      ),
    /permission/,
  );
  assert.equal(page.inkStrokes[0].color, "#287fa5");
});

test("restyled strokes still pass the checks that every saved notebook goes through", () => {
  const { document, notebook, page } = pageWithInk();
  Notes.restyleInkStrokes(
    notebook,
    page.id,
    [0, 1, 2],
    { color: "#6a1b9a", width: 20 },
    "owner-1",
  );
  assert.doesNotThrow(() => Notes.validateNotesDocument(document));
  assert.deepEqual(
    page.inkStrokes.map((stroke) => [stroke.color, stroke.width]),
    [["#6a1b9a", 20], ["#6a1b9a", 20], ["#6a1b9a", 20]],
  );
});

test("the pen controls change the selected ink, and every new word is in every language", () => {
  const app = fs.readFileSync(
    path.join(__dirname, "..", "src", "app.js"),
    "utf8",
  );
  assert.match(app, /restyleSelectedNotesInk\(\{ color: colour \}\)/);
  assert.match(app, /restyleSelectedNotesInk\(\{ width:/);
  assert.match(app, /notes\.selectedInkColour/);
  const words = [
    "Colour of the selected ink",
    "Thickness of the selected ink",
    "Changed {count} ink strokes.",
  ];
  const english = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "..", "src", "languages", "en-AU.json"),
      "utf8",
    ),
  );
  const flat = JSON.stringify(english);
  for (const phrase of words)
    assert.ok(flat.includes(JSON.stringify(phrase)), `en-AU has no ${phrase}`);
  const folder = path.join(__dirname, "..", "src", "window-words");
  for (const file of fs
    .readdirSync(folder)
    .filter((name) => name.endsWith(".json"))) {
    const shown = JSON.parse(fs.readFileSync(path.join(folder, file), "utf8"));
    for (const phrase of words)
      assert.ok(shown[phrase], `${file} has no words for ${phrase}`);
    assert.ok(
      shown["Changed {count} ink strokes."].includes("{count}"),
      `${file} lost the count`,
    );
  }
});
