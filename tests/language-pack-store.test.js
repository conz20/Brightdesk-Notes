"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { keepOfficialLanguageCopy } = require("../src/language-pack-store");

test("an updated program replaces the language file of the previous version, also when it is read-only", async () => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-language-"),
  );
  try {
    const target = path.join(directory, "en-AU.json");
    assert.equal(
      await keepOfficialLanguageCopy(target, Buffer.from("version 1")),
      "created",
    );
    fs.chmodSync(target, 0o444);
    assert.equal(
      await keepOfficialLanguageCopy(target, Buffer.from("version 1")),
      "unchanged",
    );
    assert.equal(
      await keepOfficialLanguageCopy(target, Buffer.from("version 2")),
      "replaced",
    );
    assert.equal(fs.readFileSync(target, "utf8"), "version 2");
    assert.deepEqual(fs.readdirSync(directory), ["en-AU.json"]);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("a changed language file can neither stop the program nor switch a language off", () => {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "src", "main.js"),
    "utf8",
  );
  assert.equal(main.split("await keepOfficialLanguageCopy(").length - 1, 2);
  assert.doesNotMatch(
    main,
    /language pack has been changed|Ignoring modified language pack/,
  );
});
