// Runs the real program, types a wrong word in a text box and right-clicks it, as a person would.
// Started by tests/spelling.e2e.test.js; it writes what it saw to BRIGHTDESK_SPELLING_RESULT.
"use strict";

const { app, dialog, session } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_SPELLING_PROFILE;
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

async function work(window) {
  const contents = window.webContents;
  const run = (code) =>
    contents.executeJavaScript(code, true).catch((error) => {
      throw new Error(`${error.message} Script: ${code.slice(0, 160)}`);
    });
  const asked = [];
  session.defaultSession.webRequest.onBeforeRequest((details, answer) => {
    if (/^(https?|wss?):/.test(details.url))
      asked.push(new URL(details.url).host);
    answer({});
  });
  contents.debugger.attach("1.3");
  const send = (method, params) =>
    contents.debugger.sendCommand(method, params);
  const type = async (text) => {
    for (const ch of text) {
      await send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key: ch,
        text: ch,
      });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key: ch });
      await wait(30);
    }
  };
  window.setContentSize(1400, 1000);
  await wait(4000);

  // A text box of its own, so the test does not depend on what the window shows first.
  const box = `document.getElementById('spelling-box')`;
  await run(`(() => {
    const box = document.createElement('textarea');
    box.id = 'spelling-box';
    box.style.cssText = 'position:fixed;left:200px;top:300px;width:600px;height:60px;z-index:2147483647;font:30px sans-serif;padding:0;border:0';
    (document.querySelector('dialog[open]') || document.body).append(box);
  })()`);
  const menu = `document.querySelector('.bd-spelling-menu')`;
  const rightClick = async (x) => {
    const at = { x, y: 318, button: "right", clickCount: 1 };
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
    await wait(150);
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
    await wait(350);
    return run(
      `${menu} ? [...${menu}.querySelectorAll('button')].map(button => button.textContent) : []`,
    );
  };
  const pick = async (caption) => {
    const at = await run(`(() => {
      const button = [...${menu}.querySelectorAll('button')].find(item => item.textContent === ${JSON.stringify(caption)});
      const place = button.getBoundingClientRect();
      return { x: place.x + place.width / 2, y: place.y + place.height / 2 };
    })()`);
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", {
        type,
        ...at,
        button: "left",
        clickCount: 1,
      });
    await wait(400);
  };

  const result = {};
  // The word is one that is wrong in every language: a Mac checks all its languages at once, and takes
  // "sentense" for a word of another one.
  // The checker of Windows starts with the first word, so type again until it answers.
  for (let i = 0; i < 12; i += 1) {
    await run(`${box}.value = ''; ${box}.focus(); 1`);
    await type("recieved here ");
    await wait(800);
    result.wrong = await rightClick(240);
    if (result.wrong.length > 3) break;
    await run(`${menu}?.hidePopover(); 1`);
  }
  if (result.wrong.includes("received")) await pick("received");
  result.fixed = await run(`${box}.value`);
  result.closed = await run(`!${menu}`);
  result.right = await rightClick(240);
  await run(`${menu}?.hidePopover(); ${box}.select(); 1`);
  await rightClick(240);
  await pick("Cut");
  result.cut = await run(`${box}.value`);
  await rightClick(240);
  await pick("Paste");
  result.pasted = await run(`${box}.value`);
  // The same in a text area with formatting, in the place of the first one.
  await run(`(() => {
    const rich = document.createElement('div');
    rich.id = 'spelling-rich';
    rich.contentEditable = 'true';
    rich.style.cssText = ${box}.style.cssText + ';background:#fff;color:#000';
    ${box}.replaceWith(rich);
  })()`);
  for (let i = 0; i < 12; i += 1) {
    await run(`(() => { const rich = document.getElementById('spelling-rich'); rich.textContent = ''; rich.focus(); })()`);
    await type('recieved here ');
    await wait(800);
    result.rich = await rightClick(240);
    if (result.rich.length > 3) break;
    await run(`${menu}?.hidePopover(); 1`);
  }
  if (result.rich.includes('received')) await pick('received');
  result.richFixed = await run(`document.getElementById('spelling-rich').textContent`);
  result.languages = session.defaultSession.getSpellCheckerLanguages();
  const choose = (code) =>
    run(
      `window.brightdesk.installLanguagePack('${code}').then(() => window.brightdesk.setProofingLanguage('${code}'))`,
    );
  // A wrong word in every other language that has a list. A Mac uses its own lists, which may not be there.
  result.more = [];
  const cases = [
    ['fr-FR', 'bonjuor', 'bonjour'],
    ['it-IT', 'scuolla', 'scuola'],
    ['ru-RU', 'превет', 'привет'],
    ['nl-NL', 'boeck', 'boek'],
    ['sv-SE', 'dokumment', 'dokument'],
    ['fa-IR', 'کتابب', 'کتاب'],
    ['ro-RO', 'documment', 'document'],
    ['de-DE', 'schreibben', 'schreiben'],
    ['es-ES', 'escrivir', 'escribir'],
    ['tr-TR', 'kitapp', 'kitap'],
    ['el-GR', 'βιβλλίο', 'βιβλίο'],
    ['he-IL', 'מחשבבב', 'מחשב'],
    ['da-DK', 'dokumment', 'dokument'],
    ['cs-CZ', 'dokumment', 'dokument'],
    ['id-ID', 'sekolahh', 'sekolah'],
    ['ko-KR', '학꾜', '학교'],
    ['nb-NO', 'dokumment', 'dokument'],
    ['pl-PL', 'dokumment', 'dokument'],
    ['pt-BR', 'escolla', 'escola'],
    ['sk-SK', 'dokumment', 'dokument'],
    ['uk-UA', 'школла', 'школа'],
    ['vi-VN', 'trườngg', 'trường'],
    // Checked by src/own-spelling.js, and then the built-in checker again in the same window.
    ['ar-SA', 'مدرسسة', 'مدرسة'],
    ['hu-HU', 'dokummentum', 'dokumentum'],
    ['fil-PH', 'paaralann', 'paaralan'],
    ['fi-FI', 'asiakirrja', 'asiakirja'],
    ['ms-MY', 'sekolahh', 'sekolah'],
    ['ur-PK', 'کتابب', 'کتاب'],
    ['am-ET', 'መተግበሪያያ', 'መተግበሪያ'],
    ['bn-BD', 'ভাষাা', 'ভাষা'],
    ['gu-IN', 'ભાષાા', 'ભાષા'],
    ['ha-NG', 'takardaa', 'takarda'],
    ['hi-IN', 'भाषाा', 'भाषा'],
    ['ig-NG', 'akwụkwọọ', 'akwụkwọ'],
    ['km-KH', 'ឯកសាារ', 'ឯកសារ'],
    ['kn-IN', 'ಭಾಷಷೆ', 'ಭಾಷೆ'],
    ['ml-IN', 'ഭാഷഷ', 'ഭാഷ'],
    ['mr-IN', 'पुस्तकक', 'पुस्तक'],
    ['my-MM', 'စာရွက််', 'စာရွက်'],
    ['ne-NP', 'भाषाा', 'भाषा'],
    ['pa-IN', 'ਭਾਸ਼ਾਾ', 'ਭਾਸ਼ਾ'],
    ['si-LK', 'භාෂාවව', 'භාෂාව'],
    ['sw-KE', 'kitabuu', 'kitabu'],
    ['ta-IN', 'மொழழி', 'மொழி'],
    ['te-IN', 'భాషష', 'భాష'],
    ['th-TH', 'สาาร', 'สาร'],
    ['yo-NG', 'ìwéé', 'ìwé'],
    ['zu-ZA', 'incwadii', 'incwadi'],
    // No list can check these three, so their English words are checked.
    ['zh-CN', 'sentense', 'sentence'],
    ['zh-TW', 'sentense', 'sentence'],
    ['ja-JP', 'sentense', 'sentence'],
    ['fr-FR', 'documment', 'document']
  ];
  for (const [code, wrong, want] of process.platform === 'darwin' ? [] : cases) {
    const chosen = await choose(code);
    await run(`(() => {
      const old = document.getElementById('spelling-rich') || document.getElementById('spelling-more');
      const more = document.createElement('textarea');
      more.id = 'spelling-more';
      more.spellcheck = true;
      more.style.cssText = old.style.cssText;
      old.replaceWith(more);
    })()`);
    let choices = [];
    for (let i = 0; i < 12; i += 1) {
      await run(`(() => { const more = document.getElementById('spelling-more'); more.value = ''; more.focus(); })()`);
      await type(`${wrong} `);
      await wait(800);
      choices = await rightClick(225);
      await run(`${menu}?.hidePopover(); 1`);
      if (choices.length > 3) break;
    }
    result.more.push({ code, want, supported: chosen.supported, choices });
  }
  // Chinese characters themselves are left alone.
  if (process.platform !== 'darwin') {
    await choose('zh-CN');
    await run(`(() => { const more = document.getElementById('spelling-more'); more.value = ''; more.focus(); })()`);
    await type('中文文字東京 ');
    await wait(800);
    result.chinese = await rightClick(225);
    await run(`${menu}?.hidePopover(); 1`);
  }
  result.asked = asked;
  contents.debugger.detach();
  return result;
}

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () =>
    work(window)
      .catch((error) => ({ error: String(error?.stack || error) }))
      .then((result) =>
        fs.writeFileSync(
          process.env.BRIGHTDESK_SPELLING_RESULT,
          JSON.stringify(result),
        ),
      )
      .finally(() => app.exit(0)),
  );
});
require(path.join(root, "src", "main.js"));
