"use strict";

// Opens the real Notes, adds words, then opens it again without its saved work, as happened on a
// test Mac. It must say so in the chosen language (German here) and write nothing, and the words must be there once the work is back.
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
  "work that does not load is not written over, and comes back",
  { skip: !enabled && "Needs a display. Set BRIGHTDESK_OFFLINE_E2E=1." },
  (t) => {
    const folder = fs.mkdtempSync(
      path.join(os.tmpdir(), "brightdesk-missing-work-"),
    );
    t.after(() =>
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }),
    );
    const profile = path.join(folder, "profile");
    const open = (step) => {
      const file = path.join(folder, `${step}.json`);
      const args = [
        "--disable-gpu",
        `--user-data-dir=${profile}`,
        "-r",
        path.join(__dirname, "offline", "missing-work.js"),
        root,
      ];
      if (process.platform === "linux" && process.getuid?.() === 0)
        args.unshift("--no-sandbox");
      const run = spawnSync(require("electron"), args, {
        encoding: "utf8",
        timeout: 120000,
        env: {
          ...process.env,
          HOME: profile,
          BRIGHTDESK_MISSING_STEP: step,
          BRIGHTDESK_MISSING_RESULT: file,
        },
      });
      assert.ok(
        fs.existsSync(file),
        `Notes did not finish (exit ${run.status}, signal ${run.signal}).\n${run.stderr}`,
      );
      const result = JSON.parse(fs.readFileSync(file, "utf8"));
      assert.equal(result.error, undefined);
      return result;
    };

    assert.equal(open("write").saved, true);
    const storage = path.join(profile, "Local Storage");
    fs.renameSync(storage, `${storage} away`);
    const missing = open("missing");
    assert.equal(
      missing.message,
      "Brightdesk Notes konnte Ihre gespeicherte Arbeit nicht öffnen",
    );
    assert.deepEqual(missing.keys, [], "Nothing may be written.");
    fs.rmSync(storage, { recursive: true, force: true, maxRetries: 5 });
    fs.renameSync(`${storage} away`, storage);
    const back = open("back");
    assert.equal(back.saved, true);
    assert.equal(back.message, undefined);
  },
);
