"use strict";

// Spelling in the real program: a wrong word in a text box is put right from the right-click menu, with no internet.
// It needs a display, so it runs with the offline acceptance checks (BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test(
  "a wrong word gets suggestions on a right click, and one of them puts it right",
  {
    skip:
      process.env.BRIGHTDESK_OFFLINE_E2E !== "1" &&
      "set BRIGHTDESK_OFFLINE_E2E=1 to run it",
  },
  () => {
    const folder = fs.mkdtempSync(
      path.join(os.tmpdir(), "brightdesk-spelling-"),
    );
    const profile = path.join(folder, "profile");
    fs.mkdirSync(profile);
    const resultFile = path.join(folder, "result.json");
    const args = [
      "--disable-gpu",
      path.join(__dirname, "spelling", "driver.js"),
    ];
    if (process.platform === "linux" && process.getuid?.() === 0)
      args.unshift("--no-sandbox");
    const run = spawnSync(require("electron"), args, {
      encoding: "utf8",
      timeout: 120000,
      env: {
        ...process.env,
        BRIGHTDESK_SPELLING_PROFILE: profile,
        BRIGHTDESK_SPELLING_RESULT: resultFile,
      },
    });
    assert.ok(
      fs.existsSync(resultFile),
      `The program did not finish (exit ${run.status}): ${String(run.stderr).slice(-800)}`,
    );
    const seen = JSON.parse(fs.readFileSync(resultFile, "utf8"));
    fs.rmSync(folder, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 300,
    });
    assert.equal(seen.error, undefined, seen.error);

    assert.ok(seen.wrong.includes("sentence"), `suggestions: ${seen.wrong}`);
    assert.equal(seen.fixed, "sentence here ");
    assert.equal(seen.closed, true, "the menu closes after a choice");
    assert.deepEqual(
      seen.right,
      ["Cut", "Copy", "Paste"],
      "a word that is right has no suggestions",
    );
    assert.equal(seen.cut, "");
    assert.equal(seen.pasted, "sentence here ");
    assert.ok(seen.rich.includes('sentence'), `suggestions in formatted text: ${seen.rich}`);
    assert.match(seen.richFixed, /^sentence here\s$/);
    if (process.platform !== "darwin") {
      assert.equal(seen.languages.length, 1);
      assert.match(seen.languages[0], /^en-(AU|GB|US|CA)$/);
    }
    if (process.platform === "linux")
      assert.equal(
        seen.french.supported,
        false,
        "French has no word list on Linux yet",
      );
    assert.deepEqual(seen.asked, [], "nothing is asked for on the internet");
  },
);
