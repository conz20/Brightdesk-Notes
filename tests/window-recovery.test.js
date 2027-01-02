"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { recoverStoppedWindow, readWords } = require("../src/frame/window-recovery");

const RESTART = 0;
const CLOSE = 1;
const settle = () => new Promise((resolve) => setImmediate(resolve));

function openWindow({ answer = RESTART, unsaved = false, words, closing } = {}) {
  const calls = { shown: [], reloads: 0, closes: 0 };
  const webContents = Object.assign(new EventEmitter(), {
    reload: () => {
      calls.reloads += 1;
    },
  });
  const window = {
    webContents,
    destroyed: false,
    isDestroyed: () => window.destroyed,
    close: () => {
      calls.closes += 1;
    },
  };
  const clock = { time: 1_000_000 };
  recoverStoppedWindow({
    window,
    productName: "Brightdesk Notes",
    showMessageBox: async (options) => {
      calls.shown.push(options);
      if (answer instanceof Error) throw answer;
      return {
        response: typeof answer === "function" ? await answer(window) : answer,
      };
    },
    hadUnsavedChanges: () => unsaved,
    words,
    now: () => clock.time,
    waitForClosing: async () => closing?.(window),
  });
  const stop = async (reason = "crashed") => {
    webContents.emit("render-process-gone", {}, { reason, exitCode: 1 });
    await settle();
  };
  return { calls, window, clock, stop };
}

test.beforeEach((t) => t.mock.method(console, "error", () => {}));

test("a window that stops says so and starts again when asked", async () => {
  const { calls, stop } = openWindow();
  await stop();
  assert.equal(calls.shown.length, 1);
  assert.equal(
    calls.shown[0].message,
    "Brightdesk Notes stopped and needs to restart",
  );
  assert.equal(calls.shown[0].detail, "Work you have saved is safe.");
  assert.deepEqual(calls.shown[0].buttons, ["Restart", "Close"]);
  assert.equal(calls.reloads, 1);
  assert.equal(calls.closes, 0);
});

test("running out of memory is reported too", async () => {
  const { calls, stop } = openWindow();
  await stop("oom");
  assert.equal(calls.shown.length, 1);
});

test("changes that were not saved are never called safe", async () => {
  const { calls, stop } = openWindow({ unsaved: true });
  await stop();
  assert.equal(
    calls.shown[0].detail,
    "Work you have saved is safe. Changes you had not saved may be lost.",
  );
});

test("Close closes the window and does not start it again", async () => {
  const { calls, stop } = openWindow({ answer: CLOSE });
  await stop();
  assert.equal(calls.closes, 1);
  assert.equal(calls.reloads, 0);
});

test("an ordinary close shows nothing", async () => {
  const { calls, stop } = openWindow({
    closing: (window) => {
      window.destroyed = true;
    },
  });
  await stop("clean-exit");
  assert.equal(calls.shown.length, 0);
  assert.equal(calls.reloads, 0);
});

test("a window that stays after a clean exit has stopped, and says so", async () => {
  const { calls, stop } = openWindow({ unsaved: true });
  await stop("clean-exit");
  assert.equal(calls.shown.length, 1);
  assert.match(calls.shown[0].detail, /may be lost/);
  assert.equal(calls.reloads, 1);
});

test("a third stop within two minutes says what else to try", async () => {
  const { calls, clock, stop } = openWindow();
  await stop();
  clock.time += 30_000;
  await stop();
  assert.equal(
    calls.shown[1].message,
    "Brightdesk Notes stopped and needs to restart",
  );
  clock.time += 30_000;
  await stop();
  assert.equal(calls.shown[2].message, "Brightdesk Notes keeps stopping");
  assert.match(calls.shown[2].detail, /restart your computer/);
});

test("stops that are far apart are not counted together", async () => {
  const { calls, clock, stop } = openWindow();
  for (let i = 0; i < 3; i += 1) {
    await stop();
    clock.time += 3 * 60 * 1000;
  }
  assert.equal(
    calls.shown[2].message,
    "Brightdesk Notes stopped and needs to restart",
  );
});

test("the window starts again even when the message cannot be shown", async () => {
  const { calls, stop } = openWindow({ answer: new Error("no screen") });
  await stop();
  assert.equal(calls.reloads, 1);
});

test("a window closed while the message is open is left alone", async () => {
  const { calls, stop } = openWindow({
    answer: (window) => {
      window.destroyed = true;
      return RESTART;
    },
  });
  await stop();
  assert.equal(calls.reloads, 0);
  assert.equal(calls.closes, 0);
});

const folder = path.join(__dirname, "..", "src", "window-words");

test("the message is in the chosen language", async () => {
  const words = readWords(folder, "de-DE");
  const { calls, stop } = openWindow({ unsaved: true, words: () => words });
  await stop();
  assert.equal(
    calls.shown[0].message,
    "Brightdesk Notes funktioniert nicht mehr und muss neu gestartet werden",
  );
  assert.equal(
    calls.shown[0].detail,
    "Ihre gespeicherte Arbeit ist sicher. Nicht gespeicherte Änderungen können verloren gehen.",
  );
  assert.deepEqual(calls.shown[0].buttons, ["Neu starten", "Schließen"]);
});

test("every language has the whole message", async () => {
  const english = new Set(["Restart", "Close", "Work you have saved is safe."]);
  // The kinds of English are checked in english-variants.test.js.
  for (const file of fs.readdirSync(folder).filter((name) => !name.startsWith("en-"))) {
    const words = readWords(folder, file.replace(".json", ""));
    const { calls, stop } = openWindow({ unsaved: true, words: () => words });
    for (let i = 0; i < 3; i += 1) await stop();
    const { message, detail, buttons } = calls.shown[2];
    assert.ok(message.includes("Brightdesk Notes"), `${file}: ${message}`);
    assert.ok(detail.includes("Brightdesk Notes"), `${file}: ${detail}`);
    assert.doesNotMatch(`${message} ${detail}`, /\{|keeps stopping|you had not saved|If it stops/, file);
    for (const button of buttons) assert.ok(button && !english.has(button), `${file}: ${button}`);
  }
});

test("words that cannot be read leave the message in English", async () => {
  for (const code of ["en-AU", "xx-XX", "../../package", undefined]) assert.deepEqual(readWords(folder, code), {});
  const { calls, stop } = openWindow({
    words: () => {
      throw new Error("damaged");
    },
  });
  await stop();
  assert.equal(calls.shown[0].message, "Brightdesk Notes stopped and needs to restart");
});
