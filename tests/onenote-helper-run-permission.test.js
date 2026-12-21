"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const workflow = fs.readFileSync(
  path.join(__dirname, "..", ".github", "workflows", "product-installers.yml"),
  "utf8",
);

test("the installer build gives the downloaded OneNote helper its permission to run before checking it", () => {
  const download = workflow.indexOf(
    "name: Download the matching native OneNote helper",
  );
  const restore = workflow.indexOf(
    "name: Restore the OneNote helper's permission to run",
  );
  const verify = workflow.indexOf(
    "name: Verify the packaged OneNote helper resource",
  );
  assert.ok(download >= 0, "the helper download step is present");
  assert.ok(
    restore > download,
    "the permission is restored after the download",
  );
  assert.ok(verify > restore, "the permission is restored before the check");

  const step = workflow.slice(restore, verify);
  assert.match(step, /if: runner\.os != 'Windows'/);
  assert.match(
    step,
    /chmod 755 vendor-onenote\/target\/release\/brightdesk-onenote-helper\n/,
  );
});
