"use strict";

// Changing drawn ink, checked in the real product with real mouse strokes: two strokes are drawn and lasso-selected,
// the drawing controls then show and change the selection (colour, then thickness when the slider is let go), the pen
// keeps its own colour and thickness, Esc gives the controls back to the pen, and the change is kept after a reload.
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
    path.join(os.tmpdir(), "brightdesk-notes-ink-"),
  );
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = [
    "--disable-gpu",
    path.join(__dirname, "ink-restyle", "driver.js"),
  ];
  if (process.platform === "linux" && process.getuid?.() === 0)
    args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 180000,
    env: {
      ...process.env,
      HOME: profile,
      BRIGHTDESK_INK_PROFILE: profile,
      BRIGHTDESK_INK_RESULT: resultFile,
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

const looks = (strokes) =>
  strokes.map((stroke) => [stroke.color, stroke.width]);

test(
  "selected ink takes a new colour and thickness from the drawing controls, and keeps it",
  { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
  () => {
    const seen = runNotes();
    assert.deepEqual(
      looks(seen.drawn.strokes),
      [
        ["#287fa5", 2],
        ["#287fa5", 2],
      ],
      "two pen strokes were drawn",
    );
    assert.match(seen.drawn.colourLabel, /^Pen colou?r$/);

    assert.deepEqual(
      seen.selected.selected,
      [0, 1],
      "the lasso selects both strokes",
    );
    assert.match(seen.selected.colourLabel, /^Colou?r of the selected ink$/);
    assert.equal(seen.selected.widthLabel, "Thickness of the selected ink");

    assert.deepEqual(looks(seen.coloured.strokes), [
      ["#c0392b", 2],
      ["#c0392b", 2],
    ]);
    assert.deepEqual(
      looks(seen.sliding.strokes),
      [
        ["#c0392b", 2],
        ["#c0392b", 2],
      ],
      "nothing changes while the slider moves",
    );
    assert.equal(seen.sliding.widthBox, "9");
    assert.deepEqual(
      looks(seen.thick.strokes),
      [
        ["#c0392b", 9],
        ["#c0392b", 9],
      ],
      "the thickness changes when the slider is let go",
    );
    for (const step of ["selected", "coloured", "thick"]) {
      assert.deepEqual(
        seen[step].pen,
        ["#287fa5", 2],
        `the pen keeps its own colour and thickness (${step})`,
      );
      assert.deepEqual(
        seen[step].strokes.map((stroke) => stroke.points),
        [5, 5],
        `the strokes keep their shape (${step})`,
      );
    }

    assert.deepEqual(seen.cleared.selected, []);
    assert.match(seen.cleared.colourLabel, /^Pen colou?r$/);
    assert.equal(
      seen.cleared.colourBox,
      "#287fa5",
      "after Esc the controls show the pen again",
    );
    assert.deepEqual(
      looks(seen.reloaded),
      [
        ["#c0392b", 9],
        ["#c0392b", 9],
      ],
      "the change is kept after the window loads again",
    );
  },
);
