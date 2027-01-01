"use strict";

// Typing in the real product while the computer is still listing its fonts, which can take many seconds on a Mac.
// There must be something to type in, and the words and the cursor must stay when the fonts arrive.
// It needs a display, so it runs with the offline acceptance checks (BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const options = {
  skip:
    process.env.BRIGHTDESK_OFFLINE_E2E !== "1" &&
    "set BRIGHTDESK_OFFLINE_E2E=1 to run it",
};

test(
  "words typed before the fonts are listed stay, and typing goes on when they arrive",
  options,
  () => {
    const folder = fs.mkdtempSync(
      path.join(os.tmpdir(), "brightdesk-slow-start-"),
    );
    const profile = path.join(folder, "profile");
    fs.mkdirSync(profile);
    const resultFile = path.join(folder, "result.json");
    const args = [
      "--disable-gpu",
      path.join(__dirname, "slow-start", "driver.js"),
    ];
    if (process.platform === "linux" && process.getuid?.() === 0)
      args.unshift("--no-sandbox");
    const run = spawnSync(require("electron"), args, {
      encoding: "utf8",
      timeout: 180000,
      env: {
        ...process.env,
        BRIGHTDESK_SLOW_START_PROFILE: profile,
        BRIGHTDESK_SLOW_START_RESULT: resultFile,
      },
    });
    assert.ok(
      fs.existsSync(resultFile),
      `The product did not finish (exit ${run.status}): ${String(run.stderr).slice(-800)}`,
    );
    const { error, whileFontsWait, afterFonts } = JSON.parse(
      fs.readFileSync(resultFile, "utf8"),
    );
    fs.rmSync(folder, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 300,
    });
    assert.equal(error, undefined, error);
    assert.equal(whileFontsWait, "Early wor");
    assert.equal(afterFonts, "Early words");
  },
);
