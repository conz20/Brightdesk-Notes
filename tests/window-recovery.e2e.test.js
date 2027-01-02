"use strict";

// Stops the real Notes window by force and checks that the person is told and the saved work comes back.
// It needs a display, so it only runs when asked, with the offline acceptance tests (see README.md).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === "1";

test(
  "a stopped window tells the person, starts again and still has the saved work",
  { skip: !enabled && "Needs a display. Set BRIGHTDESK_OFFLINE_E2E=1." },
  (t) => {
    const folder = fs.mkdtempSync(
      path.join(os.tmpdir(), "brightdesk-window-crash-"),
    );
    t.after(() =>
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }),
    );
    const file = path.join(folder, "result.json");
    const args = [
      "--disable-gpu",
      `--user-data-dir=${path.join(folder, "profile")}`,
      "-r",
      path.join(__dirname, "offline", "window-crash.js"),
      root,
    ];
    if (process.platform === "linux" && process.getuid?.() === 0)
      args.unshift("--no-sandbox");
    const run = spawnSync(require("electron"), args, {
      encoding: "utf8",
      timeout: 180000,
      env: {
        ...process.env,
        HOME: path.join(folder, "profile"),
        BRIGHTDESK_CRASH_RESULT: file,
      },
    });
    assert.ok(
      fs.existsSync(file),
      `Notes did not finish (exit ${run.status}, signal ${run.signal}).\n${run.stderr}`,
    );
    const result = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(result.error, undefined);
    assert.ok(result.foundBefore > 0, `The words were not found before the stop: ${result.foundBefore}`);
    assert.equal(result.messages.length, 3);
    assert.equal(
      result.messages[0].message,
      "Brightdesk Notes stopped and needs to restart",
    );
    assert.match(result.messages[0].detail, /^Work you have saved is safe\./);
  assert.equal(result.savedAfter, true);
  assert.equal(result.savedAtEnd, true);
  assert.equal(
    result.messages[2].message,
    "In Brightdesk Notes war gespeicherte Arbeit beschädigt",
  );
  assert.ok(result.damaged.length > 20);
  assert.equal(result.kept, result.damaged);
  assert.equal(result.copy, result.damaged);
  assert.equal(
    result.messages[1].message,
    "Brightdesk Notes funktioniert nicht mehr und muss neu gestartet werden",
  );
  assert.equal(result.foundAfter, result.foundBefore);
  },
);
