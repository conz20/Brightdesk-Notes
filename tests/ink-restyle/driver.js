// Runs Brightdesk Notes, draws two strokes with the mouse, lasso-selects them and changes their colour and thickness
// with the drawing controls. Started by tests/notes-ink-restyle.e2e.test.js; it writes what it saw to BRIGHTDESK_INK_RESULT.
"use strict";

const { app, dialog } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_INK_PROFILE;
const resultFile = process.env.BRIGHTDESK_INK_RESULT;
app.setPath("userData", profile);
app.setAppPath(root);
const terms = fs.readFileSync(
  path.join(root, "TERMS_AND_CONDITIONS.txt"),
  "utf8",
);
fs.writeFileSync(
  path.join(profile, "terms-acceptance.json"),
  JSON.stringify({
    accepted: true,
    termsSha256: crypto.createHash("sha256").update(terms).digest("hex"),
  }),
);
dialog.showMessageBox = async () => ({ response: 1 });
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

// What the page's ink and the drawing controls show, read inside the window.
const LOOK = `(() => {
  const page = activeNotesPage();
  return {
    strokes: (page?.inkStrokes || []).map(stroke => ({ color: stroke.color, width: stroke.width, points: stroke.points.length })),
    selected: [...state.notesInkSelectedStrokeIndices],
    colourLabel: document.getElementById('notes-ink-color-label').textContent,
    widthLabel: document.getElementById('notes-ink-width-label').textContent,
    colourBox: document.getElementById('notes-ink-color').value,
    widthBox: document.getElementById('notes-ink-width').value,
    pen: [state.notesInkColor, state.notesInkWidth],
    status: (document.getElementById('status') || document.querySelector('[role=status]'))?.textContent || ''
  };
})()`;

async function work(window) {
  const contents = window.webContents;
  const run = (code) => contents.executeJavaScript(code, true);
  contents.debugger.attach("1.3");
  const send = (method, params) =>
    contents.debugger.sendCommand(method, params);
  const mouse = (type, x, y) =>
    send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
    });
  // A real mouse drag through the given points, in window coordinates.
  const drag = async (points) => {
    await mouse("mousePressed", ...points[0]);
    for (const point of points.slice(1)) {
      await send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: point[0],
        y: point[1],
        button: "left",
        buttons: 1,
      });
      await wait(15);
    }
    await mouse("mouseReleased", ...points.at(-1));
    await wait(300);
  };
  window.setContentSize(1400, 1000);
  await wait(2500);
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await wait(800);
  const result = {};
  await run(
    "state.notesInkOpen = true; state.notesInkSelectionMode = false; renderNotesInk(); 1",
  );
  await wait(400);
  const box = await run(
    "(() => { const r = document.getElementById('notes-ink-canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()",
  );
  result.canvas = box;
  const at = (fx, fy) => [
    Math.round(box.x + box.w * fx),
    Math.round(box.y + box.h * fy),
  ];
  // Two pen strokes.
  await drag(
    [0.2, 0.25, 0.3, 0.35, 0.4].map((fx, i) => at(fx, 0.3 + i * 0.02)),
  );
  await drag(
    [0.2, 0.25, 0.3, 0.35, 0.4].map((fx, i) => at(fx, 0.5 - i * 0.02)),
  );
  result.drawn = await run(LOOK);
  // Lasso round both of them.
  await run("state.notesInkSelectionMode = true; renderNotesInk(); 1");
  await drag([
    at(0.1, 0.15),
    at(0.5, 0.15),
    at(0.5, 0.65),
    at(0.1, 0.65),
    at(0.1, 0.16),
  ]);
  result.selected = await run(LOOK);
  // The colour picker sends 'change' when a colour is chosen; the slider sends 'input' while it moves and 'change' when let go.
  await run(
    "(() => { const box = document.getElementById('notes-ink-color'); box.value = '#c0392b'; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()",
  );
  await wait(300);
  result.coloured = await run(LOOK);
  await run(
    "(() => { const box = document.getElementById('notes-ink-width'); box.value = '9'; box.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()",
  );
  result.sliding = await run(LOOK);
  await run(
    "(() => { const box = document.getElementById('notes-ink-width'); box.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()",
  );
  await wait(300);
  result.thick = await run(LOOK);
  if (process.env.BRIGHTDESK_INK_SHOT) fs.writeFileSync(process.env.BRIGHTDESK_INK_SHOT, (await contents.capturePage()).toPNG());
  // Esc clears the selection: the controls are the pen's again.
  await run("document.getElementById('notes-ink-canvas').focus(); 1");
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await wait(300);
  result.cleared = await run(LOOK);
  // The changed strokes are still there after the window loads again.
  contents.reload();
  await new Promise((resolve) => contents.once("did-finish-load", resolve));
  await wait(3000);
  result.reloaded = await run(
    "(() => (activeNotesPage()?.inkStrokes || []).map(stroke => ({ color: stroke.color, width: stroke.width })))()",
  );
  fs.writeFileSync(resultFile, JSON.stringify(result));
}

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () =>
    work(window)
      .catch((error) =>
        fs.writeFileSync(
          resultFile,
          JSON.stringify({ error: String(error?.stack || error) }),
        ),
      )
      .finally(() => app.exit(0)),
  );
});
require(path.join(root, "src", "main.js"));
