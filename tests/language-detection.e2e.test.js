"use strict";

// The first start follows the computer's language and region, checked in the real Notes window:
// menus, spelling, dictation and the typing font are set, a language without menus falls back to
// English and says so, the person's own choice is kept, and nothing leaves the computer.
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
const skip = !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it";
// German dictation is offered only where this copy has offline speech files for it.
const dictationList = path.join(__dirname, "..", "src", "frame", "dictation-languages.js");
const offersGermanDictation = fs.existsSync(dictationList) && require(dictationList).LANGUAGES.some(language => language.code === "de");

function runNotes(computer) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-notes-language-"));
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = ["--disable-gpu", path.join(__dirname, "language-detection", "driver.js")];
  if (process.platform === "linux" && process.getuid?.() === 0) args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 180000,
    env: {
      ...process.env,
      HOME: profile,
      BRIGHTDESK_LANGUAGE_PROFILE: profile,
      BRIGHTDESK_LANGUAGE_RESULT: resultFile,
      BRIGHTDESK_LANGUAGE_COMPUTER: JSON.stringify(computer),
    },
  });
  assert.ok(fs.existsSync(resultFile), `Notes did not finish (exit ${run.status}): ${String(run.stderr || "").split("\n").slice(-10).join("\n")}`);
  const result = JSON.parse(fs.readFileSync(resultFile, "utf8"));
  fs.rmSync(folder, { recursive: true, force: true });
  assert.equal(result.error, undefined, result.error);
  assert.deepEqual(result.outside, [], "nothing is asked for outside the computer");
  return result;
}

test("a German computer opens Notes in German, and the person's own choice is kept", { skip }, () => {
  const { first, chose, again, followed } = runNotes({ languages: ["de-DE", "en-US"], region: "DE", personChooses: true });
  assert.equal(first.menu, "de-DE");
  assert.equal(first.display, "de-DE");
  assert.equal(first.proofing, "de-DE");
  if (offersGermanDictation) {
    assert.equal(first.dictation, "de", "German dictation is on this computer, so it is used");
    assert.doesNotMatch(first.status, /Diktieren/);
  } else {
    assert.equal(first.dictation, null, "Dictate in this copy types English only, so no dictation language is set");
    assert.match(first.status, /Diktieren auf .+ ist offline noch nicht verfügbar/);
  }
  assert.deepEqual(first.chosen, {}, "nothing is marked as chosen by the person");
  assert.equal(first.typingFont, null, "German keeps the usual font");

  assert.equal(chose.menu, "fr-FR");
  assert.equal(chose.chosen.menu, true);
  assert.equal(again.menu, "fr-FR", "detection never changes a choice the person made");
  assert.equal(again.proofing, "de-DE");

  assert.equal(followed.menu, "de-DE", "the person can ask to follow the computer again");
  assert.notEqual(followed.chosen.menu, true);
});

test("a Thai computer gets Thai menus and a Thai typing font that is already on the computer", { skip }, () => {
  const { first } = runNotes({ languages: ["th-TH"], region: "TH" });
  assert.equal(first.menu, "th-TH");
  assert.equal(first.typingFont, "Noto Sans Thai");
  assert.match(first.editorFont, /^"?Noto Sans Thai"?,/);
  assert.ok(first.fontChoices.includes("Noto Sans Thai"));
});

test("a Welsh computer gets English menus and says why, without breaking anything", { skip }, () => {
  const { first } = runNotes({ languages: ["cy-GB"], region: "GB" });
  assert.equal(first.menu, "en-AU");
  assert.equal(first.dir, "ltr");
  assert.match(first.status, /Menus are shown in English because there is no translation for Welsh yet\./);
  assert.match(first.status, /Dictation in Welsh is not available offline yet\./);
});

test("an Arabic computer opens right to left", { skip }, () => {
  const { first } = runNotes({ languages: ["ar-EG"], region: "EG" });
  assert.equal(first.menu, "ar-SA");
  assert.equal(first.dir, "rtl");
  assert.equal(first.typingFont, "Noto Sans Arabic");
});
