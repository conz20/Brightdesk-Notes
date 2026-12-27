"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const workflow = fs.readFileSync(
  path.join(__dirname, "..", ".github", "workflows", "onenote-helper-ci.yml"),
  "utf8",
);

test("the shared Cargo lockfiles outlast a long wait for a Mac", () => {
  const upload = workflow
    .split(/\n {6}- name: /)
    .find((step) => step.startsWith("Upload both lockfiles"));
  assert.ok(upload, "the step that shares the lockfiles is missing");
  const days = Number(upload.match(/retention-days: (\d+)/)?.[1]);
  assert.ok(
    days >= 7,
    `kept for ${days} day(s); a Mac can take longer than that`,
  );
});
