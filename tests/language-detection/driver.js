// Runs Brightdesk Notes as if this computer were set to another language and region, then reads what
// the first start chose. Started by tests/language-detection.e2e.test.js; it writes what it saw to
// BRIGHTDESK_LANGUAGE_RESULT. The computer's answers are set here so the check is the same on every system.
"use strict";

const { app, dialog, session } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_LANGUAGE_PROFILE;
const resultFile = process.env.BRIGHTDESK_LANGUAGE_RESULT;
const computer = JSON.parse(process.env.BRIGHTDESK_LANGUAGE_COMPUTER);
app.setPath("userData", profile);
app.setAppPath(root);
app.getPreferredSystemLanguages = () => computer.languages;
app.getSystemLocale = () => computer.languages[0] || "";
app.getLocale = () => computer.languages[0] || "en-US";
app.getLocaleCountryCode = () => computer.region;
const terms = fs.readFileSync(path.join(root, "TERMS_AND_CONDITIONS.txt"), "utf8");
fs.writeFileSync(
  path.join(profile, "terms-acceptance.json"),
  JSON.stringify({ accepted: true, termsSha256: crypto.createHash("sha256").update(terms).digest("hex") }),
);
dialog.showMessageBox = async () => ({ response: 1 });
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

// Everything the window asks for that is not inside Brightdesk itself.
const outside = [];
app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    if (!/^(file|brightdesk-font|devtools|data|blob|chrome|brightdesk[\w-]*):/.test(details.url)) outside.push(details.url);
    callback({});
  });
});

const LOOK = `(() => {
  const editor = document.getElementById('notes-editor');
  const keep = name => localStorage.getItem(name);
  return {
    menu: window.BrightdeskI18n.activeCode,
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    display: keep('brightdesk-display-language'),
    proofing: keep('brightdesk-proofing-language'),
    dictionary: keep('brightdesk-selected-dictionary'),
    dictation: keep('brightdesk-dictation-language'),
    typingFont: keep('brightdesk-typing-font'),
    editorFont: editor ? getComputedStyle(editor).fontFamily : '',
    chosen: JSON.parse(keep('brightdesk-language-chosen') || '{}'),
    detected: keep('brightdesk-language-detected'),
    status: document.getElementById('computer-language-status')?.textContent || '',
    fontStatus: document.getElementById('typing-font-status')?.textContent || '',
    fontChoices: [...document.querySelectorAll('#typing-font option')].map(option => option.value)
  };
})()`;

async function settled(run) {
  const until = Date.now() + 30000;
  while (Date.now() < until) {
    if (await run("Boolean(localStorage.getItem('brightdesk-language-detected'))")) break;
    await wait(250);
  }
  await wait(800);
  // Draw the language page so its words and choices can be read.
  await run("(() => { renderLanguageManager(); return 1; })()");
  return run(LOOK);
}

async function work(window) {
  const contents = window.webContents;
  const run = (code) => contents.executeJavaScript(code, true);
  const result = { first: await settled(run) };
  if (computer.personChooses) {
    // The person picks French menus and the usual font themselves.
    await run("(async () => { const box = document.getElementById('display-language'); box.value = 'fr-FR'; box.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 1500)); return 1; })()");
    result.chose = await run(LOOK);
    // Opening again keeps the person's choice.
    contents.reload();
    await new Promise((resolve) => contents.once("did-finish-load", resolve));
    result.again = await settled(run);
    // "Use this computer's language" follows the computer again.
    await run("(async () => { document.getElementById('follow-computer-language').click(); await new Promise(r => setTimeout(r, 2500)); return 1; })()");
    result.followed = await run(LOOK);
  }
  result.outside = outside;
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
