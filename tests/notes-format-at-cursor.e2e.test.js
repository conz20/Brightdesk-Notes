"use strict";

// Choosing a font or size with nothing selected, checked in the real product: as in Word, the next
// text typed at the cursor uses it, the font boxes show it until the cursor moves, the saved note keeps
// it after reopening, moving the cursor away leaves nothing waiting, and Undo takes the typing out.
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
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-notes-cursor-"));
  const profile = path.join(folder, "profile");
  fs.mkdirSync(profile);
  const resultFile = path.join(folder, "result.json");
  const args = ["--disable-gpu", path.join(__dirname, "format-at-cursor", "driver.js")];
  if (process.platform === "linux" && process.getuid?.() === 0) args.unshift("--no-sandbox");
  const run = spawnSync(require("electron"), args, {
    encoding: "utf8",
    timeout: 180000,
    env: { ...process.env, HOME: profile, BRIGHTDESK_CURSOR_PROFILE: profile, BRIGHTDESK_CURSOR_RESULT: resultFile },
  });
  assert.ok(
    fs.existsSync(resultFile),
    `Notes did not finish (exit ${run.status}): ${String(run.stderr || "").split("\n").slice(-10).join("\n")}`,
  );
  const result = JSON.parse(fs.readFileSync(resultFile, "utf8"));
  fs.rmSync(folder, { recursive: true, force: true });
  assert.equal(result.error, undefined, result.error);
  return result;
}

// The styles of the spans still open around these words, in the saved note.
function stylesAround(html, words) {
  const at = html.indexOf(words);
  assert.ok(at >= 0, `"${words}" is not in ${html.slice(0, 400)}`);
  const open = [];
  for (const [tag, style] of html.slice(0, at).matchAll(/<span style="([^"]*)">|<\/span>/g)) {
    if (tag === "</span>") open.pop();
    else open.push(style.replace(/&quot;/g, '"'));
  }
  return open.join(" ");
}

test(
  "a font and size chosen with nothing selected are used for the next text typed",
  { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
  () => {
    const { start, chosen, typed, sized, big, kept, stepped, composed, bolded, equation, undone } = runNotes();

    // The font box shows the chosen font straight away, before anything is typed.
    assert.notEqual(start.boxes[0], "Roboto");
    assert.equal(chosen.boxes[0], "Roboto");
    assert.equal(chosen.saved, start.saved, "choosing alone changes nothing in the note");

    // The words typed next are in that font, and stay so after reopening.
    for (const html of [typed.saved, typed.reopened]) assert.match(stylesAround(html, "Hello"), /font-family: "?Roboto/);
    assert.doesNotMatch(stylesAround(typed.saved, "Plain"), /Roboto/, "earlier words keep their font");

    // A size chosen next adds to the font already there, as Word does.
    assert.equal(sized.boxes[1], "24");
    for (const html of [big.saved, big.reopened]) {
      const around = stylesAround(html, "Big");
      assert.match(around, /font-family: "?Roboto/);
      assert.match(around, /font-size: 24pt/);
    }
    assert.match(big.text, /Hello Big$/, "the space typed first is kept");

    // At the end of the words, the font chosen there is used and the size before is kept.
    assert.match(stylesAround(kept.saved, "KK"), /font-family: "?Open Sans/);
    assert.match(stylesAround(kept.saved, "KK"), /font-size: 24pt/);

    // Stepping away and back again leaves nothing waiting.
    assert.match(stepped.text, /ZZ$/);
    assert.doesNotMatch(stylesAround(stepped.saved, "ZZ"), /IBM Plex Sans/);

    // Words committed from an input method take the chosen font too, with no composing text left behind.
    assert.match(composed.text, /ZZ日本$/);
    assert.match(stylesAround(composed.saved, "日本"), /font-family: "?IBM Plex Sans/);
    assert.match(stylesAround(composed.reopened, "日本"), /font-family: "?IBM Plex Sans/);

    // Bold turned on after choosing a font adds to it.
    assert.match(stylesAround(bolded.saved, "QQ"), /font-family: "?Roboto/);
    assert.match(bolded.saved, /<(b|strong)>(<span[^>]*>)*QQ/, "QQ should be bold");

    // Typed straight after an equation, the words land in the note, outside the equation, in the chosen font.
    assert.match(equation.text, /EE$/);
    assert.match(stylesAround(equation.saved, "EE"), /font-family: "?Open Sans/);
    assert.doesNotMatch(equation.saved, /notes-equation[^>]*>[^<]*EE/, "EE must not be inside the equation");

    // Undo takes typing back out.
    assert.ok(undone.text.length < equation.text.length, `Undo should remove typing: ${undone.text}`);
  },
);
