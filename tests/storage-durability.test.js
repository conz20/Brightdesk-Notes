"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { keepSavedWorkOnDisk } = require("../src/storage-durability");

test("saved work in every session is written to disk again and again, at least every second", () => {
  const app = new EventEmitter();
  const timers = [];
  keepSavedWorkOnDisk(app, (run, delay) => {
    timers.push({ run, delay });
  });
  const writes = [0, 0];
  writes.forEach((_count, index) =>
    app.emit("session-created", {
      flushStorageData: () => {
        writes[index] += 1;
      },
    }),
  );
  assert.equal(timers.length, 2);
  for (const timer of timers) {
    assert.ok(timer.delay <= 1000);
    timer.run();
    timer.run();
  }
  assert.deepEqual(writes, [2, 2]);
});

test("the writes are arranged before the first session can start", () => {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "src", "main.js"),
    "utf8",
  );
  const call = main.indexOf("\nkeepSavedWorkOnDisk(app);");
  assert.ok(call > 0, "src/main.js must call keepSavedWorkOnDisk(app)");
  assert.ok(call < main.indexOf("app.whenReady()"));
});
