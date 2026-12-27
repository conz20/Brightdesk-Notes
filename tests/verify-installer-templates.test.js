"use strict";

// The installer check imports a template into the customer's data folder and later proves it is still there.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { add, check, family } = require("../scripts/verify-installer-templates");

const script = path.join(
  __dirname,
  "..",
  "scripts",
  "verify-installer-templates.js",
);

test("the check template is a real template of this product’s own kind, imported by its own template store", async () => {
  const profile = fs.mkdtempSync(
    path.join(os.tmpdir(), "installer-templates-"),
  );
  try {
    await add(profile);
    const kept = fs.readdirSync(path.join(profile, "Templates", "Imported"));
    assert.equal(kept.length, 1);
    const info = JSON.parse(
      fs.readFileSync(
        path.join(profile, "Templates", "Imported", kept[0], "template.json"),
        "utf8",
      ),
    );
    assert.equal(info.family, family());
    assert.equal(info.checks.structure, "passed");
    await check(profile, "right after importing");
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
});

test("the check fails loudly when the templates are gone, so a lost template can never pass unseen", async () => {
  const profile = fs.mkdtempSync(
    path.join(os.tmpdir(), "installer-templates-"),
  );
  try {
    await add(profile);
    fs.rmSync(path.join(profile, "Templates"), {
      recursive: true,
      force: true,
    });
    await assert.rejects(
      check(profile, "after uninstalling"),
      /imported template was lost after uninstalling/,
    );
    const run = spawnSync(
      process.execPath,
      [script, "check", profile, "after", "uninstalling"],
      { encoding: "utf8" },
    );
    assert.equal(
      run.status,
      1,
      "the installer check stops when the template is lost",
    );
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
});

test("the installer check uses the template checks around installing again and uninstalling", () => {
  const text = fs.readFileSync(
    path.join(__dirname, "..", "scripts", "verify-installer.js"),
    "utf8",
  );
  for (const moment of [
    "templates('add', profile)",
    "'after installing again over the top'",
    "'after uninstalling'",
    "'after installing again after an uninstall'",
  ]) {
    assert.ok(text.includes(moment), `verify-installer.js runs: ${moment}`);
  }
  assert.ok(
    text.indexOf("templates('add'") < text.indexOf("'after uninstalling'"),
    "the template is added before the uninstall",
  );
});
