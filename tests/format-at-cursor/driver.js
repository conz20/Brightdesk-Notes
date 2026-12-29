// Runs Brightdesk Notes and chooses a font and size with nothing selected, then types, as Word allows.
// Started by tests/notes-format-at-cursor.e2e.test.js; it writes what it saw to BRIGHTDESK_CURSOR_RESULT.
"use strict";

const { app, dialog } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_CURSOR_PROFILE;
const resultFile = process.env.BRIGHTDESK_CURSOR_RESULT;
app.setPath("userData", profile);
app.setAppPath(root);
const terms = fs.readFileSync(path.join(root, "TERMS_AND_CONDITIONS.txt"), "utf8");
fs.writeFileSync(
  path.join(profile, "terms-acceptance.json"),
  JSON.stringify({ accepted: true, termsSha256: crypto.createHash("sha256").update(terms).digest("hex") }),
);
dialog.showMessageBox = async () => ({ response: 1 });
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

// Notes also has an older, hidden font box: always use the one that can be seen.
const shown = (selector) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find(node => node.checkVisibility())`;

// What the note and the font boxes show, read inside the window.
const LOOK = `(() => {
  const editor = document.getElementById('notes-editor');
  const boxes = [...document.querySelectorAll('.bd-font-menu [role=combobox]')].filter(box => box.checkVisibility()).map(box => box.value);
  return { boxes, saved: editor.innerHTML, reopened: safeHtml(editor.innerHTML, true), text: editor.innerText.replace(/\\s+/g, ' ').trim() };
})()`;
const TO_END = "(() => { const editor = document.getElementById('notes-editor'); editor.focus(); const last = editor.lastElementChild || editor; getSelection().selectAllChildren(last); getSelection().collapseToEnd(); return 1; })()";

async function work(window) {
  const contents = window.webContents;
  const run = (code) => contents.executeJavaScript(code, true);
  contents.debugger.attach("1.3");
  const send = (method, params) => contents.debugger.sendCommand(method, params);
  const centre = (selector) => run(`(() => { const box = ${shown(selector)}.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; })()`);
  const click = async (selector) => {
    const at = await centre(selector);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
    await wait(300);
  };
  const press = async (key, code) => {
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code, ...(key === "Enter" && type === "keyDown" ? { text: "\r" } : {}) });
    await wait(150);
  };
  // Real key presses, so the note sees ordinary typing.
  const typeKeys = async (text) => {
    for (const ch of text) for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: ch, ...(type === "keyDown" ? { text: ch } : {}) });
    await wait(400);
  };
  // Choose from a font box the way a person does: type in it, then pick from the list.
  const choose = async (kind, value) => {
    const box = `.bd-font-menu[data-kind=${kind}] [role=combobox]`;
    await click(box);
    await run(`${shown(box)}.select(); 1`);
    await send("Input.insertText", { text: value });
    await wait(800);
    if (kind === "font") {
      // Click the row with exactly this name: the list also offers fonts whose names start the same way.
      const at = await run(`(() => {
        const row = [...document.querySelectorAll(':popover-open .bd-list-row')].find(r => r.querySelector('.bd-list-name')?.textContent === ${JSON.stringify(value)});
        if (!row) return null;
        const box = row.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      })()`);
      if (!at) throw new Error(`${value} is not in the font list`);
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
    } else await press("Enter", 13);
    await wait(600);
  };

  window.setContentSize(1400, 1000);
  // Notes opens on its Home screen: start a new page, as a person would.
  const home = Date.now() + 20000;
  const NEW_PAGE = "(() => { const card = [...document.querySelectorAll('button, a, [role=button]')].find(b => b.checkVisibility() && /New page/.test(b.textContent) && /Start from nothing/.test(b.textContent)); card?.click(); return Boolean(card); })()";
  while (!(await run(NEW_PAGE)) && Date.now() < home) await wait(300);
  await wait(1200);
  const end = Date.now() + 20000;
  while (!(await run(`Boolean(document.getElementById('notes-editor') && ${shown(".bd-font-menu[data-kind=font] [role=combobox]")})`)) && Date.now() < end) await wait(300);
  await wait(800);
  await run("window.confirm = () => true; 1");
  await run(TO_END);
  const result = {};
  await typeKeys("Plain ");
  result.start = await run(LOOK);
  await choose("font", "Roboto");
  result.chosen = await run(LOOK);
  await typeKeys("Hello");
  result.typed = await run(LOOK);
  await choose("size", "24");
  result.sized = await run(LOOK);
  await typeKeys(" Big");
  result.big = await run(LOOK);
  // At the end of the words with nothing moved, the chosen font is used and the size before is kept.
  await run(TO_END);
  await wait(300);
  await choose("font", "Open Sans");
  await typeKeys("KK");
  result.kept = await run(LOOK);
  // Choose a font, then step away and back to exactly the same spot: nothing is waiting any more.
  await choose("font", "IBM Plex Sans");
  await run("(() => { const sel = getSelection(); window.__spot = [sel.anchorNode, sel.anchorOffset]; const editor = document.getElementById('notes-editor'); sel.collapse(editor.querySelector('*') || editor, 0); return 1; })()");
  await wait(300);
  await run("getSelection().collapse(...window.__spot); 1");
  await wait(300);
  await typeKeys("ZZ");
  result.stepped = await run(LOOK);
  // Words from an input method, as used for Japanese, take the chosen font once they are committed.
  await choose("font", "IBM Plex Sans");
  await send("Input.imeSetComposition", { text: "に", selectionStart: 1, selectionEnd: 1 });
  await wait(200);
  await send("Input.imeSetComposition", { text: "日本", selectionStart: 2, selectionEnd: 2 });
  await wait(200);
  await send("Input.insertText", { text: "日本" });
  await wait(500);
  result.composed = await run(LOOK);
  // Choose a font, then turn on bold before typing: the words are in both, as in Word.
  await choose("font", "Roboto");
  await run("document.execCommand('bold'); 1");
  await typeKeys("QQ");
  result.bolded = await run(LOOK);
  await run("document.execCommand('bold'); 1");
  // Straight after an equation, which cannot be edited, the chosen font is still used for what is typed.
  await run(`(() => { const editor = document.getElementById('notes-editor'); editor.focus();
    document.execCommand('insertHTML', false, '<span class="notes-equation" role="math" aria-label="Equation x" contenteditable="false">x</span>');
    // Put the cursor just after the equation, as a click there would.
    const equation = [...editor.querySelectorAll('.notes-equation')].pop();
    const after = document.createRange(); after.setStartAfter(equation); after.collapse(true);
    getSelection().removeAllRanges(); getSelection().addRange(after); return 1; })()`);
  await wait(400);
  await choose("font", "Open Sans");
  await typeKeys("EE");
  result.equation = await run(LOOK);
  // Undo takes typing back out.
  await run("document.getElementById('notes-editor').focus(); document.execCommand('undo'); document.execCommand('undo'); 1");
  await wait(400);
  result.undone = await run(LOOK);
  contents.debugger.detach();
  fs.writeFileSync(resultFile, JSON.stringify(result));
}

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () =>
    work(window)
      .catch((error) => fs.writeFileSync(resultFile, JSON.stringify({ error: String(error?.stack || error) })))
      .finally(() => app.exit(0)),
  );
});
require(path.join(root, "src", "main.js"));
