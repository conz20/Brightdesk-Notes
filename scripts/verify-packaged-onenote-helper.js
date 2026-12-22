#!/usr/bin/env node
"use strict";

// Starts the packaged Brightdesk Notes program without a window, exports a made-up notebook with the packaged Rust
// OneNote helper, and reads that notebook back with the same helper. Nothing uses the network.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const NAME = "Brightdesk Notes";
const FIXTURE = path.join(
  root,
  "tests",
  "fixtures",
  "onenote-export-manifest-v1.json",
);

function packagedProgram(
  platform,
  output = path.join(root, "release", "apps", "notes"),
) {
  if (platform === "mac") {
    const contents = path.join(
      output,
      "mac-universal",
      `${NAME}.app`,
      "Contents",
    );
    return {
      program: path.join(contents, "MacOS", NAME),
      resources: path.join(contents, "Resources"),
    };
  }
  if (platform === "win") {
    return {
      program: path.join(output, "win-unpacked", `${NAME}.exe`),
      resources: path.join(output, "win-unpacked", "resources"),
    };
  }
  if (platform === "linux") {
    const directory = path.join(output, "linux-unpacked");
    // Electron's own program is by far the largest file that can be started.
    const found = fs.readdirSync(directory).filter((name) => {
      const stat = fs.statSync(path.join(directory, name));
      return (
        stat.isFile() &&
        !name.includes(".") &&
        (stat.mode & 0o111) !== 0 &&
        stat.size > 50 * 1024 * 1024
      );
    });
    if (found.length !== 1)
      throw new Error(
        `Expected one Linux program in ${directory}, found ${found.length}.`,
      );
    return {
      program: path.join(directory, found[0]),
      resources: path.join(directory, "resources"),
    };
  }
  throw new Error("Choose win, mac or linux.");
}

// Runs inside the packaged program.
async function checkInside(resources, folder, report) {
  const source = path.join(resources, "app.asar", "src");
  const { resolveOneNoteHelperPath, runOneNoteHelper } = require(
    path.join(source, "notes-onenote-helper.js"),
  );
  const { writeOneNoteExportNotebook } = require(
    path.join(source, "notes-onenote-export-runtime.js"),
  );
  const helperPath = resolveOneNoteHelperPath({
    isPackaged: true,
    resourcesPath: resources,
  });
  const [destination, stagingParent] = ["saved", "staging"].map((name) =>
    path.join(folder, name),
  );
  fs.mkdirSync(destination);
  fs.mkdirSync(stagingParent);
  const exported = await writeOneNoteExportNotebook({
    helperPath,
    selectedParentDirectory: destination,
    stagingParent,
    manifest: JSON.parse(fs.readFileSync(FIXTURE, "utf8")),
    readAttachmentBase64: async () => "",
  });
  assert.deepEqual([exported.summary.sections, exported.summary.pages], [1, 2]);
  const reply = await runOneNoteHelper({
    helperPath,
    operation: "inspect-notebook",
    stagingRoot: destination,
    inputPath: `${exported.folderName}/Open Notebook.onetoc2`,
  });
  const read = JSON.stringify(reply);
  for (const words of [
    "Projects",
    "Planning",
    "Overview",
    "Design",
    "Hello OneNote!",
    "Second-level page.",
  ]) {
    assert.ok(read.includes(words), `The saved notebook lost "${words}".`);
  }
  fs.writeFileSync(
    report,
    JSON.stringify({
      exported: exported.summary,
      electron: process.versions.electron,
      arch: process.arch,
      platform: process.platform,
    }),
  );
}

function verifyPackagedOneNoteHelper(platform) {
  const { program, resources } = packagedProgram(platform);
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-packaged-notes-"),
  );
  const report = path.join(folder, "report.json");
  try {
    const run = spawnSync(
      program,
      [__filename, "--inside", resources, folder, report],
      {
        cwd: folder,
        encoding: "utf8",
        timeout: 180_000,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      },
    );
    if (run.error) throw run.error;
    if (run.status !== 0 || !fs.existsSync(report)) {
      throw new Error(
        `The packaged ${NAME} could not use its Rust helper (exit ${run.status}).\n${run.stdout}\n${run.stderr}`,
      );
    }
    const result = JSON.parse(fs.readFileSync(report, "utf8"));
    assert.ok(
      result.electron,
      "The check must run inside the packaged Electron program.",
    );
    console.log(
      `Exported and read back a notebook inside the packaged ${NAME} on ${platform}: ${JSON.stringify(result)}`,
    );
    return result;
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

if (require.main === module) {
  (async () => {
    if (process.argv[2] === "--inside")
      await checkInside(...process.argv.slice(3, 6));
    else verifyPackagedOneNoteHelper(process.argv[2]);
  })().catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  });
}

module.exports = { packagedProgram, verifyPackagedOneNoteHelper };
