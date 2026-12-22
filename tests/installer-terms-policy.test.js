"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const TERMS = "TERMS_AND_CONDITIONS.txt";
const {
  shouldRequireFirstLaunchTerms,
} = require("../src/installer-terms-policy");

function appConfig() {
  const before = process.env.BRIGHTDESK_APP_ID;
  process.env.BRIGHTDESK_APP_ID = require("../package.json")
    .build.appId.split(".")
    .pop();
  try {
    return require("../electron-builder.app.config.js");
  } finally {
    if (before === undefined) delete process.env.BRIGHTDESK_APP_ID;
    else process.env.BRIGHTDESK_APP_ID = before;
  }
}

test("an installed Windows or Mac copy does not ask for the terms a second time", () => {
  assert.equal(
    shouldRequireFirstLaunchTerms({ platform: "win32", isPackaged: true }),
    false,
  );
  assert.equal(
    shouldRequireFirstLaunchTerms({ platform: "darwin", isPackaged: true }),
    false,
  );
});

test("Linux and development copies still ask, because no installer page has shown the terms", () => {
  assert.equal(
    shouldRequireFirstLaunchTerms({ platform: "linux", isPackaged: true }),
    true,
  );
  assert.equal(
    shouldRequireFirstLaunchTerms({ platform: "win32", isPackaged: false }),
    true,
  );
  assert.equal(
    shouldRequireFirstLaunchTerms({ platform: "darwin", isPackaged: false }),
    true,
  );
});

test("every Windows and Mac installer shows the terms, so skipping them in the app is safe", () => {
  for (const [name, config] of [
    ["package.json", require("../package.json").build],
    ["electron-builder.app.config.js", appConfig()],
  ]) {
    assert.equal(config.nsis?.license, TERMS, `${name}: Windows installer`);
    assert.equal(config.dmg?.license, TERMS, `${name}: Mac disk image`);
    assert.equal(config.pkg?.license, TERMS, `${name}: Mac package`);
  }
});

test("start-up uses the installer rule before opening the terms window", () => {
  const main = fs.readFileSync(path.join(root, "src", "main.js"), "utf8");
  assert.match(
    main,
    /termsAccepted = !shouldRequireFirstLaunchTerms\(\{ platform: process\.platform, isPackaged: app\.isPackaged \}\) \|\| await hasCurrentTermsAcceptance\(\);/,
  );
});
test("the installed-product check expects the terms window only where the product shows it", () => {
  const read = (name) =>
    fs.readFileSync(path.join(root, "scripts", name), "utf8");
  assert.match(
    read("verify-offline-work.js"),
    /if \(shouldRequireFirstLaunchTerms\(\{ platform: process\.platform, isPackaged: true \}\)\) await agreeToTerms\(debugPort\);/,
  );
  // The Mac disk image shows the terms through a pager, which would otherwise wait for a key.
  assert.match(
    read("verify-installer.js"),
    /installer\('\.dmg'\)\], \{ input: 'Y\\n', env: \{ \.\.\.process\.env, PAGER: 'cat' \}/,
  );
});
