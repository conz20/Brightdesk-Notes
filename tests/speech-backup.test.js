"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { startBackupDictation } = require("../src/frame/speech-backup");
const { DICTATION_IPC } = require("@brightdesk/voice/channels");

const read = (name) =>
  fs.readFileSync(path.join(__dirname, "..", name), "utf8");

function fakeBridge({ available = true, startError = null } = {}) {
  const calls = [];
  let listener = null;
  return {
    calls,
    emit: (event) => listener?.(event),
    get listening() {
      return listener !== null;
    },
    async available() {
      calls.push("available");
      return available;
    },
    onEvent(next) {
      listener = next;
      return () => {
        listener = null;
      };
    },
    async start() {
      calls.push("start");
      if (startError) throw startError;
      return { sessionId: "s1" };
    },
    async stop(sessionId) {
      calls.push("stop " + sessionId);
    },
  };
}

const missingFiles = new Error("The speech files are missing from this copy.");

test("Voice takes over in English and types each finished phrase", async () => {
  const bridge = fakeBridge();
  const typed = [];
  let released = false;
  const backup = await startBackupDictation({
    bridge,
    language: "en",
    error: missingFiles,
    beforeStart: () => {
      released = true;
    },
    onText: (words) => typed.push(words),
    onEnded: () => assert.fail("should not end"),
  });
  assert.ok(backup);
  assert.equal(released, true);
  bridge.emit({ sessionId: "s1", type: "started" });
  bridge.emit({ sessionId: "s1", type: "partial", text: "the quick" });
  bridge.emit({ sessionId: "s1", type: "final", text: "The quick brown fox." });
  bridge.emit({ sessionId: "other", type: "final", text: "not mine" });
  assert.deepEqual(typed, ["The quick brown fox."]);
  await backup.stop();
  assert.deepEqual(bridge.calls, ["available", "start", "stop s1"]);
  assert.equal(bridge.listening, false);
  await backup.stop();
  assert.deepEqual(bridge.calls, ["available", "start", "stop s1"]);
});

test("Voice does not take over for another language, a microphone problem or a copy without Voice", async () => {
  const cases = [
    { language: "fr", error: missingFiles, available: true },
    {
      language: "en",
      error: Object.assign(new Error("no"), { name: "NotAllowedError" }),
      available: true,
    },
    {
      language: "en",
      error: Object.assign(new Error("none"), { name: "NotFoundError" }),
      available: true,
    },
    { language: "en", error: missingFiles, available: false },
  ];
  for (const { language, error, available } of cases) {
    const bridge = fakeBridge({ available });
    let released = false;
    const backup = await startBackupDictation({
      bridge,
      language,
      error,
      beforeStart: () => {
        released = true;
      },
      onText: () => {},
      onEnded: () => {},
    });
    assert.equal(backup, null, language + " " + error.name);
    assert.equal(released, false);
    assert.equal(bridge.calls.includes("start"), false);
  }
  assert.equal(
    await startBackupDictation({
      bridge: undefined,
      language: "en",
      error: missingFiles,
    }),
    null,
  );
});

test("a Voice failure after starting ends dictation once, and a failed start stops listening", async () => {
  const bridge = fakeBridge();
  const ended = [];
  await startBackupDictation({
    bridge,
    language: "en",
    error: missingFiles,
    onText: () => {},
    onEnded: (code) => ended.push(code),
  });
  bridge.emit({ sessionId: "s1", type: "failed", code: "device-disappeared" });
  bridge.emit({ sessionId: "s1", type: "failed", code: "device-disappeared" });
  assert.deepEqual(ended, ["device-disappeared"]);
  assert.equal(bridge.listening, false);

  const refusing = fakeBridge({ startError: new Error("model-unavailable") });
  await assert.rejects(
    startBackupDictation({
      bridge: refusing,
      language: "en",
      error: missingFiles,
      onText: () => {},
      onEnded: () => {},
    }),
    /model-unavailable/,
  );
  assert.equal(refusing.listening, false);
});

test("the window reaches Voice only through its fixed dictation channels", () => {
  const preload = read("src/preload.js");
  for (const channel of [
    DICTATION_IPC.start,
    DICTATION_IPC.stop,
    DICTATION_IPC.event,
  ])
    assert.ok(preload.includes(`'${channel}'`), channel);
  assert.match(
    preload,
    /languageTag: 'en', device: \{ kind: 'system-default' \}/,
  );
  const frame = read("src/frame/desktop-frame.js");
  assert.match(frame, /registerBackupDictation\(/);
  assert.match(
    frame,
    /isTrustedSender: event => Boolean\(window\) && event\.sender === window\.webContents && event\.senderFrame === window\.webContents\.mainFrame/,
  );
  const page = read("src/index.html");
  assert.ok(
    page.indexOf("frame/speech-backup.js") <
      page.indexOf("frame/frame-dictation.js"),
  );
  assert.doesNotMatch(
    read("src/frame/speech-backup.js"),
    /https?:|fetch\(|XMLHttpRequest|WebSocket|writeFile|MediaRecorder|localStorage/,
  );
});
