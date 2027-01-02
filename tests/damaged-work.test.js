"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { setAside } = require("../src/frame/damaged-work");
const { tellDamagedWork } = require("../src/frame/damaged-work-message");
const { readWords } = require("../src/frame/window-recovery");

const src = path.join(__dirname, "..", "src");
const DAMAGED = '[{"title":"Budget for';

function storageWith(values, limit = Infinity) {
  const kept = new Map(Object.entries(values));
  return {
    kept,
    getItem: (key) => kept.get(key) ?? null,
    removeItem: (key) => kept.delete(key),
    setItem: (key, value) => {
      if (key.length + value.length > limit) throw new Error("No room.");
      kept.set(key, value);
    },
  };
}

function person(answers, places = []) {
  const shown = [];
  return {
    shown,
    productName: "Brightdesk Test",
    showMessageBox: async (options) => {
      shown.push(options);
      return { response: answers.shift() };
    },
    showSaveDialog: async () => places.shift() ?? { canceled: true },
  };
}

test("damaged work is kept, and its place is free for new work", () => {
  const storage = storageWith({ "brightdesk-planner-v1": DAMAGED });
  assert.deepEqual(setAside(storage), [DAMAGED]);
  assert.deepEqual(
    [...storage.kept],
    [["brightdesk-planner-v1-damaged", DAMAGED]],
  );
  assert.deepEqual(setAside(storage), [], "It is only said once.");
});

test("work that can be read is left alone", () => {
  const values = {
    "brightdesk-docs-v3": '{"pages":[]}',
    "brightdesk-forms-v1": "[]",
    "brightdesk-theme": "dark",
  };
  const storage = storageWith(values);
  assert.deepEqual(setAside(storage), []);
  assert.deepEqual(Object.fromEntries(storage.kept), values);
});

test("damaged work stays where it was when the copy does not fit", () => {
  const key = "brightdesk-forms-v1";
  const storage = storageWith({ [key]: DAMAGED }, key.length + DAMAGED.length);
  assert.deepEqual(setAside(storage), [DAMAGED]);
  assert.deepEqual([...storage.kept], [[key, DAMAGED]]);
});

test("the check runs before every other script in the window", () => {
  const page = fs.readFileSync(path.join(src, "index.html"), "utf8");
  const first = /<script[^>]*src="([^"]+)"/.exec(page)[1];
  assert.equal(path.basename(first), "damaged-work.js");
});

test("the person can save the damaged copy as a file", async () => {
  const written = [];
  const asked = person([0], [{ canceled: false, filePath: "copy.txt" }]);
  await tellDamagedWork({
    ...asked,
    texts: [DAMAGED],
    writeFile: async (...values) => written.push(values),
  });
  assert.deepEqual(written, [["copy.txt", DAMAGED, "utf8"]]);
  assert.equal(asked.shown.length, 1);
  assert.equal(
    asked.shown[0].message,
    "Some saved work in Brightdesk Test was damaged",
  );
});

test("a copy that cannot be saved is asked about again with the reason", async () => {
  const place = { canceled: false, filePath: "full.txt" };
  const asked = person([0, 1], [place]);
  await tellDamagedWork({
    ...asked,
    texts: [DAMAGED],
    writeFile: async () => {
      throw new Error("The disk is full.");
    },
  });
  assert.equal(asked.shown.length, 2);
  assert.match(asked.shown[1].detail, /The disk is full\.$/);
});

test("every language has the whole message", async () => {
  const folder = path.join(src, "window-words");
  const english = person([1]);
  await tellDamagedWork({ ...english, texts: [DAMAGED] });
  // The kinds of English are checked in english-variants.test.js.
  for (const file of fs.readdirSync(folder).filter((name) => !name.startsWith("en-"))) {
    const asked = person([1]);
    const words = readWords(folder, file.replace(".json", ""));
    await tellDamagedWork({ ...asked, texts: [DAMAGED], words });
    const { message, detail, buttons } = asked.shown[0];
    assert.ok(message.includes("Brightdesk Test"), file);
    assert.ok(detail.includes("Brightdesk Test"), file);
    assert.notEqual(message, english.shown[0].message, file);
    assert.notEqual(detail, english.shown[0].detail, file);
    assert.notDeepEqual(buttons, english.shown[0].buttons, file);
  }
});

test("only text is accepted", async () => {
  await assert.rejects(tellDamagedWork({ texts: [{}] }), /must be text/);
});
