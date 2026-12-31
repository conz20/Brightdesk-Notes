"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { guardUnsavedClose } = require("../src/frame/unsaved-close-guard");

async function closeWith(...state) {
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
  });
  guard.setUnsaved(...state);
  let stopped = false;
  window.emit("close", { preventDefault: () => (stopped = true) });
  await new Promise(setImmediate);
  assert.equal(stopped, true);
  return shown.detail;
}

test("closing after a failed save says that saving failed", async () => {
  const detail = await closeWith(true, true);
  assert.match(detail, /could not save your latest changes/);
  assert.doesNotMatch(detail, /AutoSave is off/);
});

test("closing with AutoSave off still says so", async () => {
  assert.match(await closeWith(true, false), /^AutoSave is off\./);
  assert.match(await closeWith(true), /^AutoSave is off\./);
});
