"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { guardUnsavedClose } = require("../src/frame/unsaved-close-guard");
const { readWords } = require("../src/frame/window-recovery");

const folder = path.join(__dirname, "..", "src", "window-words");

async function ask(words, ...state) {
  const window = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    close: () => assert.fail("The window must stay open."),
  });
  let shown;
  const guard = guardUnsavedClose({
    window,
    productName: "Brightdesk Test",
    showMessageBox: async (options) => {
      shown = options;
      return { response: 2 };
    },
    finish: async () => true,
    words: () => words,
  });
  guard.setUnsaved(...state);
  let stopped = false;
  window.emit("close", { preventDefault: () => (stopped = true) });
  await new Promise(setImmediate);
  assert.equal(stopped, true);
  return shown;
}
const closeWith = async (...state) => (await ask({}, ...state)).detail;

test("closing after a failed save says that saving failed", async () => {
  const detail = await closeWith(true, true);
  assert.match(detail, /could not save your latest changes/);
  assert.doesNotMatch(detail, /AutoSave is off/);
});

test("closing with AutoSave off still says so", async () => {
  assert.match(await closeWith(true, false), /^AutoSave is off\./);
  assert.match(await closeWith(true), /^AutoSave is off\./);
});

test("the question is in every language, with its own words for Save", async () => {
  const english = await ask({}, true, true);
  // The kinds of English are checked in english-variants.test.js.
  for (const file of fs.readdirSync(folder).filter((name) => !name.startsWith("en-"))) {
    const words = readWords(folder, file.replace(".json", ""));
    for (const failed of [true, false]) {
      const shown = await ask(words, true, failed);
      assert.notEqual(shown.message, english.message, file);
      assert.doesNotMatch(shown.detail, /If you don't save|[{}]/, file);
      assert.equal(new Set(shown.buttons).size, 3, file);
      assert.deepEqual([shown.buttons[0], shown.buttons[2]], [words.Save, words.Cancel], file);
      if (failed) assert.ok(shown.detail.includes(words.Save), file);
    }
  }
});
