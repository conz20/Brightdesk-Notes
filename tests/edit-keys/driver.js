"use strict";

// Opens the real window and presses Select All, Copy, Cut and Paste in a text box.
// On a Mac the keys go through macOS itself, because that is where the menu answers them.
// Run by tests/edit-keys.e2e.test.js; it writes what it found to BRIGHTDESK_EDIT_KEYS_RESULT.

const { app, clipboard, dialog } = require("electron");
const { execFile } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_EDIT_KEYS_PROFILE;
const mac = process.platform === "darwin";
const run = promisify(execFile);
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
const result = {};
const finish = (code) => {
  fs.writeFileSync(
    process.env.BRIGHTDESK_EDIT_KEYS_RESULT,
    JSON.stringify(result, null, 1),
  );
  app.exit(code);
};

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
// Nothing in this check should ask a question; answer "no" if anything does.
dialog.showMessageBox = async () => ({ response: 1 });

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () => {
    drive(window).then(
      () => finish(0),
      (error) => {
        result.error = String(error?.stack || error);
        finish(1);
      },
    );
  });
});

async function drive(window) {
  const contents = window.webContents;
  const page = (code) => contents.executeJavaScript(code, true);
  const value = () => page("document.getElementById('edit-keys-check').value");

  async function press(key) {
    if (mac) {
      await run(
        "osascript",
        [
          "-e",
          `tell application "System Events" to keystroke "${key}" using command down`,
        ],
        { timeout: 20000 },
      );
    } else {
      for (const type of ["keyDown", "keyUp"])
        contents.sendInputEvent({
          type,
          keyCode: key.toUpperCase(),
          modifiers: ["control"],
        });
    }
    await wait(500);
  }

  window.show();
  if (mac) app.focus({ steal: true });
  window.focus();
  contents.focus();
  await wait(4000);
  await page(`(() => {
    const box = document.createElement('input');
    box.id = 'edit-keys-check';
    box.value = 'Brightdesk';
    box.style.cssText = 'position:fixed;top:120px;left:120px;z-index:2147483647';
    ([...document.querySelectorAll('dialog:modal')].at(-1) || document.body).append(box);
    box.focus();
  })()`);
  result.focused = await page(
    "document.hasFocus() && document.activeElement?.id === 'edit-keys-check'",
  );

  await clipboard.clear();
  await press("a");
  result.selected = await page(
    "(() => { const box = document.getElementById('edit-keys-check'); return box.value.slice(box.selectionStart, box.selectionEnd); })()",
  );
  // Copy and Cut are checked even when Select All does nothing.
  await page("document.getElementById('edit-keys-check').select()");
  await press("c");
  result.copied = await clipboard.readText();
  await clipboard.writeText(" twice");
  await page(
    "document.getElementById('edit-keys-check').setSelectionRange(10, 10)",
  );
  await press("v");
  result.pasted = await value();
  await page("document.getElementById('edit-keys-check').select()");
  await press("x");
  result.leftAfterCut = await value();
  result.cut = await clipboard.readText();

  if (mac) {
    // A key the product uses itself must reach it, and not hide or shrink the window.
    await page(
      "window.editKeys = {}; window.addEventListener('keydown', event => { setTimeout(() => { window.editKeys[event.key] = event.defaultPrevented; }); }, true)",
    );
    result.system = {};
    for (const key of ["m", "h"]) {
      await press(key);
      await wait(1000);
      result.system[key] = {
        usedByProduct: (await page("window.editKeys"))[key] ?? null,
        minimized: window.isMinimized(),
        hidden: app.isHidden(),
      };
      if (window.isMinimized()) window.restore();
      app.show();
      app.focus({ steal: true });
      await wait(1000);
    }
  }
}

require(path.join(root, "src", "main.js"));
