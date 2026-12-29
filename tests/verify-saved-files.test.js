"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { savedFiles } = require("../scripts/verify-saved-files");

const WORK = "Offline proof 4821";

function profileWith(t, files) {
  const profile = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-saved-files-"),
  );
  t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
  const folder = path.join(profile, "Local Storage", "leveldb");
  fs.mkdirSync(folder, { recursive: true });
  for (const [name, data] of Object.entries(files))
    fs.writeFileSync(path.join(folder, name), data);
  return profile;
}

test("the saved files report shows which file holds the work, in either text form", (t) => {
  const report = savedFiles(
    profileWith(t, {
      "000003.log": Buffer.from(`\u0001{"title":"${WORK}"}`, "latin1"),
      "000004.log": Buffer.from(`{"title":"${WORK} é"}`, "utf16le"),
      CURRENT: "MANIFEST-000001\n",
    }),
    WORK,
  );
  assert.equal(report.length, 3);
  assert.match(
    report[0],
    /^000003\.log: \d+ bytes, changed \d{4}-.*, work seen$/,
  );
  assert.match(report[1], /^000004\.log: .*, work seen$/);
  assert.match(report[2], /^CURRENT: 16 bytes, .*, work not seen$/);
});

test("the saved files report never hides the real failure when the folder is empty or missing", (t) => {
  assert.match(savedFiles(profileWith(t, {}), WORK)[0], /is empty$/);
  assert.match(
    savedFiles(path.join(os.tmpdir(), "brightdesk-no-such-profile"), WORK)[0],
    /could not be read: ENOENT$/,
  );
});

test("the installed-product check reports the saved files before reopening and at the failure", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "scripts", "verify-offline-work.js"),
    "utf8",
  );
  assert.match(
    source,
    /beforeReopening = savedFiles\(profile, MARKER\);\s+const secondPort/,
  );
  assert.match(source, /Saved files before reopening:/);
  assert.match(source, /Saved files now:/);
});
