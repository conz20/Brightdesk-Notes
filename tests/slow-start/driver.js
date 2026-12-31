// Runs the product with a computer that is slow to list its fonts, and types before that list is ready.
// Started by tests/slow-start.e2e.test.js; it writes what it saw to BRIGHTDESK_SLOW_START_RESULT.
"use strict";

const { app, dialog, ipcMain } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_SLOW_START_PROFILE;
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

// Where a person first types in this product, and the button that gets there, if there is one.
const FIELD = "#notes-page-title";
const BUTTON = "";

// The list of fonts is held back until the test lets it go.
let letFontsGo;
const fontsMayGo = new Promise((resolve) => {
  letFontsGo = resolve;
});
let fontListsWaiting = 0;
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (channel, answer) =>
  handle(channel, async (event, ...values) => {
    if (channel === "brightdesk-fonts:getLibrary") {
      fontListsWaiting += 1;
      await fontsMayGo;
    }
    return answer(event, ...values);
  });

async function work(window) {
  const contents = window.webContents;
  const run = (code) => contents.executeJavaScript(code, true);
  contents.debugger.attach("1.3");
  const send = (method, values) =>
    contents.debugger.sendCommand(method, values);
  const until = async (check, what, seconds = 30) => {
    const end = Date.now() + seconds * 1000;
    while (!(await check())) {
      if (Date.now() > end)
        throw new Error(`${what} did not happen in ${seconds} seconds`);
      await wait(100);
    }
  };
  const press = async (key, more = {}) => {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", {
        type,
        key,
        ...(type === "keyDown" ? more : {}),
      });
  };
  const typeKeys = async (text) => {
    for (const key of text) await press(key, { text: key });
  };
  // The words in the field that has the cursor.
  const words = () =>
    run(
      "(document.activeElement.value ?? document.activeElement.innerText ?? '').trim()",
    );

  await until(() => fontListsWaiting > 0, "Asking for the fonts");
  await wait(1500);
  // The window can open on Home. Esc goes straight to the work.
  const home = `[...document.querySelectorAll('[data-page="home"][aria-current="page"]')].some(item => item.getClientRects().length > 0)`;
  await until(async () => {
    if (!(await run(home))) return true;
    await press("Escape", { code: "Escape", windowsVirtualKeyCode: 27 });
    return false;
  }, "Closing Home");

  if (BUTTON)
    await until(
      () =>
        run(`(() => {
          const words = item => (item.getAttribute('aria-label') || item.textContent).trim();
          const button = [...document.querySelectorAll('button')].find(item => item.getClientRects().length && !item.disabled && words(item) === ${JSON.stringify(BUTTON)});
          button?.click();
          return Boolean(button);
        })()`),
      `The button "${BUTTON}"`,
      8,
    );
  await until(
    () =>
      run(`(() => {
        const field = [...document.querySelectorAll(${JSON.stringify(FIELD)})].find(item => item.getClientRects().length);
        field?.focus();
        field?.select?.();
        return Boolean(field) && document.activeElement === field;
      })()`),
    "Showing something to type in before the fonts are listed",
    8,
  );
  const result = {};
  await typeKeys("Early wor");
  await wait(300);
  result.whileFontsWait = await words();

  letFontsGo();
  await until(() => run("state.fontFamilies.length > 0"), "Reading the fonts");
  await wait(1500);
  await typeKeys("ds");
  await wait(300);
  result.afterFonts = await words();
  contents.debugger.detach();
  return result;
}

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () =>
    work(window)
      .catch((error) => ({ error: String(error?.message || error) }))
      .then((result) =>
        fs.writeFileSync(
          process.env.BRIGHTDESK_SLOW_START_RESULT,
          JSON.stringify(result),
        ),
      )
      .finally(() => app.exit(0)),
  );
});
require(path.join(root, "src", "main.js"));
