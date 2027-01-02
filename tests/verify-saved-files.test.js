"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { savedFiles } = require("../scripts/verify-saved-files");

const WORK = "Offline proof 4821";

// A real file made by Chromium. It is compressed, and the work cannot be seen in it until it is unpacked.
const COMPRESSED = Buffer.from("pxdEABQMTUVUQTpmaWxlOi8vAQUABQFQCLP/pfKs1fAXELMWBBYJQUNDRVNTFSUABAUkGSUsAA8BVkVSU0lPTgEBCRsUMQAkiRZfDVVUAAFicmlnaHRkZXNrLWRvY3MtdjMBAgkpgAFbeyJ0aXRsZSI6Ik9mZmxpbmUgcHJvb2YgNDgwMCJ9LGYfAPBPMjEiLCJibG9ja3MiOlt7ImlkIjowLCJraW5kIjoicGFyYWdyYXBoIiwidGV4dCI6IlRoZSBzYW1lIHdvcmRzIGFnYWluIGFuZCBhZ2FpbiIBbAFEADHuRAANRAAy7kQADUQAM+5EAA1EADTuRAANRAA17kQADUQANu5EAA1EADfuRAANRAA47kQADUQAOe5EAA1EADH+qQJFqf6qAkGqADH+qwJBqwAx/qwCQawAMf6tAkGtADH+rgJBrgAx/q8CQa8AMf6wAkGwADH+sQJBsQAx/rICQbIAMv6yAkGyADL+sgJBsgAy/rICQbIAMv6yAkGyADL+sgJBsgAy/rICQbIAMv6yAkGyADL+sgJBsgAy/rICQbIAMv6yAkGyADP+sgJBsgAz/rICQbIAM/6yAkGyADP+sgJBsgAz/rICQbIAM/6yAkGyADP+sgJBsgAz/rICQbIAM/6yAkGyADPysgIwXX1dFQ0GdGhlbWUBAxoZCzBsaWdodAAAAAABAAAAAYmCMoYAAAAAAQAAAADA8qGwAAkDYAH/////////AI0EAAAAAAEAAAAAVfIFXZIECJ8EFwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABX+4CLJHVH2w==", "base64");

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

// One piece of a .log file: a header of seven bytes, then the text.
function piece(text, kind) {
  const header = Buffer.alloc(7);
  header.writeUInt16LE(text.length, 4);
  header[6] = kind;
  return Buffer.concat([header, Buffer.from(text, "latin1")]);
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

test("work in a compressed file is found, and other work is not", (t) => {
  assert.equal(COMPRESSED.includes(WORK), false);
  const profile = profileWith(t, { "000005.ldb": COMPRESSED });
  assert.match(savedFiles(profile, WORK)[0], /, work seen$/);
  assert.match(
    savedFiles(profile, "Offline proof 4822")[0],
    /, work not seen$/,
  );
});

test("work split over two parts of a log is found", (t) => {
  const first = `${"x".repeat(32768 - 7 - 9)}${WORK.slice(0, 9)}`;
  const log = Buffer.concat([piece(first, 2), piece(WORK.slice(9), 4)]);
  assert.equal(log.includes(WORK), false);
  assert.match(
    savedFiles(profileWith(t, { "000006.log": log }), WORK)[0],
    /, work seen$/,
  );
});

test("a damaged file is reported as damaged, not as work that is gone", (t) => {
  const damaged = Buffer.from(COMPRESSED);
  damaged.fill(255, 0, 60);
  const report = savedFiles(
    profileWith(t, {
      "000005.ldb": damaged,
      "000007.ldb": COMPRESSED.subarray(0, 200),
    }),
    WORK,
  );
  assert.match(report[0], /, its entries could not be read \(.+\)$/);
  assert.match(
    report[1],
    /, its entries could not be read \(it is not a whole table\)$/,
  );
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
