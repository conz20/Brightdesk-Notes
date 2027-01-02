"use strict";

// Opens files from the computer with the installed product, the way a double-click does, without internet:
// one file, then a second one while the product is open, then a damaged one. The work that was open must be kept.
//
// usage: node scripts/verify-open-file.js <path to the installed program>

const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { name: productId } = require("../package.json");
const {
  shouldRequireFirstLaunchTerms,
} = require("../src/installer-terms-policy");
const {
  Page,
  until,
  standInInternet,
  freePort,
  start,
  cutPower,
  agreeToTerms,
} = require("./verify-offline-work");

const FIRST = "First file 4821";
const SECOND = "Second file 7364";

const DAMAGED = { ending: "bdesk", reason: "The file is damaged or incomplete." };

async function write(file, words) {
  fs.writeFileSync(file, words);
}
const ENDING = "txt";
// Each text file is a page of its own, beside the pages that were there.
const isKept = (page, words) => page.stored(words);

// A second start of the product hands its file to the window that is open, and leaves. macOS does this by itself.
function openWithProduct(program, profile, file) {
  if (process.platform === "darwin") {
    execFileSync("open", [
      "-a",
      program.slice(0, program.indexOf(".app/") + 4),
      file,
    ]);
    return;
  }
  const result = spawnSync(
    program,
    [
      `--user-data-dir=${profile}`,
      ...(process.platform === "linux" ? ["--no-sandbox"] : []),
      file,
    ],
    {
      env: { ...process.env, APPIMAGE_EXTRACT_AND_RUN: "1" },
      timeout: 60_000,
    },
  );
  if (result.status !== 0)
    throw new Error(
      `A second start did not leave by itself: ${result.status ?? result.signal}.`,
    );
}

async function main() {
  const program = process.argv[2] && path.resolve(process.argv[2]);
  if (!program || !fs.existsSync(program))
    throw new Error("Give the path of the installed program.");

  // Spaces and other letters are ordinary in the names of folders.
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "Brightdesk files é "));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-open-"));
  const fileOf = (name, ending = ENDING) => path.join(folder, `${name}.${ending}`);
  await write(fileOf("First"), FIRST);
  await write(fileOf("Second"), SECOND);
  fs.writeFileSync(fileOf("Damaged", DAMAGED.ending), "This is not a real file.");

  const internet = await standInInternet();
  const debugPort = await freePort();
  const isMac = process.platform === "darwin";
  const child = start(
    program,
    profile,
    debugPort,
    internet.port,
    isMac ? [] : [fileOf("First")],
  );
  try {
    if (
      shouldRequireFirstLaunchTerms({
        platform: process.platform,
        isPackaged: true,
      })
    )
      await agreeToTerms(debugPort);
    const page = await Page.open(debugPort, /index\.html/i);
    if (isMac) {
      await until("the product to finish opening", () =>
        page.run(
          "() => document.readyState === 'complete' && Object.keys(localStorage).length > 2",
        ),
      );
      openWithProduct(program, profile, fileOf("First"));
    }
    await until("the first file to open", () => page.stored(FIRST), 60);

    openWithProduct(program, profile, fileOf("Second"));
    await until("the second file to open", () => page.stored(SECOND), 60);
    await until(
      "the first file to be kept",
      () => isKept(page, FIRST),
      20,
    );

    await page.run(
      "() => { window.brightdeskSaid = []; window.alert = words => window.brightdeskSaid.push(words); }",
    );
    openWithProduct(program, profile, fileOf("Damaged", DAMAGED.ending));
    const said = await until(
      "the reason the damaged file did not open",
      () => page.run("() => window.brightdeskSaid[0] || [...document.querySelectorAll('dialog[open]')].pop()?.textContent"),
      30,
    );
    if (!said.includes(DAMAGED.reason))
      throw new Error(`The damaged file gave an unclear reason: ${said}`);
    if (!(await page.stored(SECOND)))
      throw new Error("A damaged file took the place of the open work.");
    page.close();

    const carried = internet.carried.filter(({ bytes }) =>
      [FIRST, SECOND, "First.", "Second.", "Damaged."].some((words) =>
        bytes.includes(words),
      ),
    );
    if (carried.length)
      throw new Error(
        `Something about the files left the computer: ${carried[0].target}`,
      );
    console.log(
      `[${productId}] Opened a file from the computer, opened a second one with the first kept, and refused a damaged one.`,
    );
  } catch (error) {
    console.error(child.said);
    throw error;
  } finally {
    await cutPower(child);
    internet.close();
    for (const item of [folder, profile])
      fs.rmSync(item, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 300,
      });
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
