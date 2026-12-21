"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) =>
  JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));

// GHSA-rwwr-mcmf-whxp: plist before 5.0.1 has uncontrolled recursion in its binary parser.
// It comes in through electron-builder's macOS signing tools.
test("every plist in the lockfile is the fixed release", () => {
  assert.equal(read("package.json").overrides?.plist, "^5.2.2");
  const found = Object.entries(read("package-lock.json").packages).filter(
    ([place]) =>
      place === "node_modules/plist" || place.endsWith("/node_modules/plist"),
  );
  assert.ok(found.length > 0);
  for (const [place, entry] of found) {
    const [major, minor, patch] = entry.version.split(".").map(Number);
    assert.ok(
      major > 5 || (major === 5 && (minor > 0 || patch >= 1)),
      `${place} is ${entry.version}`,
    );
  }
});

test("the macOS signing tools can still read and write property lists with plist 5", () => {
  // plist 5 is an ES module. The signing tools load it with require(), some through __importDefault.
  const plist = require("plist");
  const imported = plist && plist.__esModule ? plist : { default: plist };
  const text = plist.build({
    CFBundleName: "Brightdesk",
    NSHighResolutionCapable: true,
  });
  assert.equal(imported.default.parse(text).CFBundleName, "Brightdesk");
  assert.equal(plist.parse(text).NSHighResolutionCapable, true);
});
