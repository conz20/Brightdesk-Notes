"use strict";

// Select All, Copy, Cut and Paste from the keyboard, checked in the real window (tests/edit-keys/driver.js presses
// the keys). On a Mac they only work when the product has an Edit menu, so nothing but a real window shows it.
//
// It needs a display, so it only runs when asked, with the offline acceptance:
//   BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline        (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline   (Linux)

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === "1";

test(
  "Select All, Copy, Cut and Paste work from the keyboard",
  {
    skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it in a real window",
  },
  () => {
    const folder = fs.mkdtempSync(
      path.join(os.tmpdir(), "brightdesk-edit-keys-"),
    );
    try {
      const profile = path.join(folder, "profile");
      fs.mkdirSync(profile);
      const resultFile = path.join(folder, "result.json");
      const args = [
        "--disable-gpu",
        path.join(__dirname, "edit-keys", "driver.js"),
      ];
      if (process.platform === "linux" && process.getuid?.() === 0)
        args.unshift("--no-sandbox");
      const run = spawnSync(require("electron"), args, {
        encoding: "utf8",
        timeout: 180000,
        env: {
          ...process.env,
          BRIGHTDESK_EDIT_KEYS_PROFILE: profile,
          BRIGHTDESK_EDIT_KEYS_RESULT: resultFile,
        },
      });
      assert.ok(
        fs.existsSync(resultFile),
        `The window did not finish (exit ${run.status}, signal ${run.signal}).\n${(run.stderr || "").split("\n").slice(-15).join("\n")}`,
      );
      const { system = {}, ...result } = JSON.parse(
        fs.readFileSync(resultFile, "utf8"),
      );
      console.log(JSON.stringify({ ...result, system }));
      assert.deepEqual(result, {
        focused: true,
        selected: "Brightdesk",
        copied: "Brightdesk",
        pasted: "Brightdesk twice",
        leftAfterCut: "",
        cut: "Brightdesk twice",
      });
      for (const [key, { usedByProduct, minimized, hidden }] of Object.entries(
        system,
      )) {
        if (usedByProduct)
          assert.deepEqual(
            { minimized, hidden },
            { minimized: false, hidden: false },
            `Cmd+${key.toUpperCase()} belongs to the product`,
          );
      }
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  },
);
