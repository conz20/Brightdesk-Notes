"use strict";

// Opening a file must never lose notebooks, checked in the real product: a text file becomes a new page, and a
// project replaces the notebooks only after they are backed up. A file that cannot be used changes nothing.
//
// It needs a display, so it runs with the offline acceptance checks:
//   BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline        (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline   (Linux)

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === "1";

function runNotes() {
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-notes-open-"),
  );
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  fs.writeFileSync(path.join(folder, "shopping.txt"), "\uFEFFMilk and bread");
  fs.writeFileSync(path.join(folder, "plans.md"), "# Plans\n\n- Paint");
  const project = (docs) => JSON.stringify({ title: "Project", docs });
  fs.writeFileSync(
    path.join(folder, "project.bdesk"),
    project({ notes: { title: "Page from the project", text: "Hello" } }),
  );
  fs.writeFileSync(
    path.join(folder, "plan.bdesk"),
    project({ planner: { title: "A plan" } }),
  );
  fs.writeFileSync(
    path.join(folder, "broken.bdesk"),
    project({ notes: { notebooks: [{ title: "Half a notebook" }] } }),
  );
  const resultFile = path.join(folder, "result.json");
  const args = [
    "--disable-gpu",
    path.join(__dirname, "open-keeps-notebooks", "driver.js"),
  ];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 180000,
    env: {
      ...process.env,
      HOME: profile,
      BRIGHTDESK_OPEN_PROFILE: profile,
      BRIGHTDESK_OPEN_FILES: folder,
      BRIGHTDESK_OPEN_RESULT: resultFile,
    },
  });
  assert.ok(
    fs.existsSync(resultFile),
    `Notes did not finish (exit ${run.status}): ${String(run.stderr || "")
      .split("\n")
      .slice(-10)
      .join("\n")}`,
  );
  const result = JSON.parse(fs.readFileSync(resultFile, "utf8"));
  fs.rmSync(folder, { recursive: true, force: true });
  assert.equal(result.error, undefined, result.error);
  return result;
}

test(
  "opening a file never loses the notebooks",
  { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
  () => {
    const { before, text, markdown, otherProduct, broken, noBackup, project } =
      runNotes();
    assert.deepEqual(before.books, ["My notebook 7731"]);
    assert.equal(
      before.rescued,
      0,
      "the backup of the day was made before the newest words",
    );

    // A text file is a new page beside the pages already there.
    assert.deepEqual(text.said, []);
    assert.deepEqual(text.books, before.books);
    assert.deepEqual(
      [...text.pages].sort(),
      [...before.pages, "shopping"].sort(),
    );
    assert.ok(text.kept);
    assert.deepEqual(markdown.said, []);
    assert.deepEqual(
      [...markdown.pages].sort(),
      [...text.pages, "plans"].sort(),
    );

    // A file of another product, a broken project, and a project when no backup can be made: a reason, and no change.
    for (const [name, seen] of Object.entries({
      otherProduct,
      broken,
      noBackup,
    })) {
      assert.equal(seen.said.length, 1, `${name} should give one reason`);
      assert.deepEqual(seen.books, markdown.books, name);
      assert.deepEqual(seen.pages, markdown.pages, name);
      assert.ok(seen.kept, name);
    }

    // A project takes the place of the notebooks, and the words written a minute before are in a backup on screen.
    assert.deepEqual(project.said, []);
    assert.deepEqual(project.pages, ["Page from the project"]);
    assert.equal(project.rescued, 1);
    assert.ok(project.backups >= 2, "the list of backups is shown");
  },
);
