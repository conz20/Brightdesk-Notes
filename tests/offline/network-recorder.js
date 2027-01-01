"use strict";

// Loaded into the Brightdesk Notes main process only by tests/offline-acceptance.e2e.test.js,
// with Electron's --require option. It is never part of the product or its installers.
//
// It turns the network off for the whole run and writes down every attempt to use it:
//   - Node.js connections and name lookups in the main process,
//   - every Chromium request for a web address (http, https, ws, wss, ftp) from every window.
// Nothing is sent anywhere. Brightdesk's own local addresses (file:, brightdesk-font: and the
// like) are left alone because they never leave the device.
// Then it carries out one phase of the offline acceptance scenario in the real Notes windows and
// writes what it found to BRIGHTDESK_OFFLINE_RESULT.

if (process.type !== "browser")
  throw new Error(
    "The offline recorder runs only in the Electron main process.",
  );

const fs = require("node:fs");
const net = require("node:net");
const dns = require("node:dns");
const { app, BrowserWindow } = require("electron");

const LOG = process.env.BRIGHTDESK_OFFLINE_LOG;
const RESULT = process.env.BRIGHTDESK_OFFLINE_RESULT;
const PHASE = process.env.BRIGHTDESK_OFFLINE_PHASE;
const MARKER = process.env.BRIGHTDESK_OFFLINE_MARKER;
if (!LOG || !RESULT || !PHASE || !MARKER)
  throw new Error(
    "The offline recorder needs its log, result, phase and marker.",
  );

const record = (layer, target, extra = {}) => {
  fs.appendFileSync(
    LOG,
    `${JSON.stringify({ layer, target, phase: PHASE, at: new Date().toISOString(), ...extra })}\n`,
  );
};
const offline = () =>
  Object.assign(
    new Error("Networking is turned off for the offline acceptance test."),
    { code: "ENETUNREACH" },
  );

// Node.js: every TCP connection (a host and a port) is written down and refused. Local pipes keep working.
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function connect(...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const options =
    typeof first === "object" && first !== null
      ? first
      : {
          port: first,
          host: typeof args[1] === "string" ? args[1] : undefined,
        };
  if (options.path) return originalConnect.apply(this, args);
  record("node-socket", `${options.host || "localhost"}:${options.port}`);
  process.nextTick(() => this.destroy(offline()));
  return this;
};
for (const name of [
  "lookup",
  "resolve",
  "resolve4",
  "resolve6",
  "resolveAny",
]) {
  dns[name] = function blockedLookup(host, ...rest) {
    record("node-dns", String(host));
    const callback = rest.find((item) => typeof item === "function");
    if (callback) process.nextTick(() => callback(offline()));
  };
}

// Chromium: every session, including ones a window makes for itself. The unused proxy is a second
// lock: anything that slipped past the recorder would still have nowhere to go.
app.commandLine.appendSwitch("proxy-server", "127.0.0.1:9");
const NETWORK_ADDRESS = /^(?:https?|wss?|ftp):/i;
app.on("session-created", (session) => {
  session.webRequest.onBeforeRequest(
    { urls: ["<all_urls>"] },
    (details, answer) => {
      if (!NETWORK_ADDRESS.test(details.url)) return answer({});
      let body = "";
      try {
        body = (details.uploadData || [])
          .map((part) =>
            part.bytes ? Buffer.from(part.bytes).toString("utf8") : "",
          )
          .join("");
      } catch {
        body = "";
      }
      record("chromium", details.url, {
        method: details.method,
        carriesMarker: details.url.includes(MARKER) || body.includes(MARKER),
      });
      answer({ cancel: true });
    },
  );
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${what}.`);
}
const windowShowing = (file) =>
  BrowserWindow.getAllWindows().find(
    (w) =>
      !w.isDestroyed() &&
      w.webContents.getURL().endsWith(file) &&
      !w.webContents.isLoading(),
  );
const run = (win, code) =>
  win.webContents.executeJavaScript(
    `(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); ${code} })()`,
    true,
  );
const text = (value) => JSON.stringify(value);

// Small pieces of work done inside the Notes window, written as page code.
const savedHas = (word) =>
  `(localStorage.getItem('brightdesk-docs-v3') || '').includes(${text(word)})`;
const editorReady = `
  const end = Date.now() + 20000;
  while (!document.getElementById('notes-editor') && Date.now() < end) await wait(200);
  if (!document.getElementById('notes-editor')) throw new Error('The Notes editor did not appear.');`;
const typeInto = (words) => `
  const editor = document.getElementById('notes-editor');
  editor.focus();
  editor.insertAdjacentHTML('beforeend', '<p>' + ${text(words)} + '</p>');
  editor.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(800);`;

async function firstLaunch(result) {
  const terms = await until(
    () => windowShowing("terms.html"),
    "the first-start agreement window",
  );
  result.agreementShown = true;
  await run(
    terms,
    `
    for (const e of document.querySelectorAll('*')) { if (e.scrollHeight > e.clientHeight) { e.scrollTop = e.scrollHeight; e.dispatchEvent(new Event('scroll')); } }
    const tick = document.querySelector('input[type=checkbox]'); if (tick && !tick.checked) tick.click();
    await wait(300);
    const accept = document.getElementById('accept');
    if (accept.disabled) throw new Error('The agreement could not be accepted.');
    // Accept closes this window, so answer first and press it a moment later.
    setTimeout(() => accept.click(), 100);`,
  );
  const notes = await until(
    () => windowShowing("index.html"),
    "the Notes window",
  );
  result.created = await run(
    notes,
    `${editorReady}
    document.getElementById('notes-add-page').click();
    await wait(500);
    ${typeInto(`Offline acceptance ${MARKER}`)}
    return ${savedHas(MARKER)};`,
  );
  result.languagePack = await run(
    notes,
    `
    const packs = await window.brightdesk.listLanguagePacks();
    const codes = (packs?.available || []).map(pack => pack.code);
    const pick = codes.find(code => !/^en/i.test(code)) || codes[0];
    if (!pick) return { installed: false, reason: 'no bundled language packs listed' };
    try { await window.brightdesk.installLanguagePack(pick); }
    catch (error) { return { installed: false, code: pick, reason: String(error?.message || error) }; }
    const after = await window.brightdesk.listLanguagePacks();
    return { installed: (after?.installed || []).some(pack => pack.code === pick), code: pick, offered: codes.length };`,
  );
}

async function connectionLoss(result) {
  result.agreementShown = !!BrowserWindow.getAllWindows().find((w) =>
    w.webContents.getURL().endsWith("terms.html"),
  );
  const notes = await until(
    () => windowShowing("index.html"),
    "the Notes window",
  );
  result.firstWorkKept = await run(
    notes,
    `${editorReady} return ${savedHas(MARKER)};`,
  );
  // An optional online action starts while the connection is gone, and work carries on while it fails.
  result.whileFailing = await run(
    notes,
    `
    const pending = Promise.resolve(window.brightdesk.checkForUpdates()).then(r => ({ settled: true, answer: r }), e => ({ settled: true, error: String(e?.message || e) }));
    ${typeInto(`Typed while offline ${MARKER}-2`)}
    const savedDuringCheck = ${savedHas(`${MARKER}-2`)};
    const check = await Promise.race([pending, wait(15000).then(() => ({ settled: false }))]);
    return { savedDuringCheck, check };`,
  );
  // When it is tried again (the connection is back as far as Notes can tell), it answers again
  // without a restart and without repeating anything the customer did not ask for.
  result.tryAgain = await run(
    notes,
    `
    const again = await Promise.race([Promise.resolve(window.brightdesk.checkForUpdates()).then(r => ({ settled: true, answer: r }), e => ({ settled: true, error: String(e?.message || e) })), wait(15000).then(() => ({ settled: false }))]);
    return { again, workStillSaved: ${savedHas(MARKER)} && ${savedHas(`${MARKER}-2`)} };`,
  );
}

async function reopen(result) {
  result.agreementShown = !!BrowserWindow.getAllWindows().find((w) =>
    w.webContents.getURL().endsWith("terms.html"),
  );
  const notes = await until(
    () => windowShowing("index.html"),
    "the Notes window",
  );
  result.allWorkKept = await run(
    notes,
    `${editorReady} return ${savedHas(MARKER)} && ${savedHas(`${MARKER}-2`)};`,
  );
  result.searchFinds = await run(
    notes,
    `
    const search = document.getElementById('notes-search');
    search.value = ${text(`${MARKER}-2`)};
    search.dispatchEvent(new Event('input', { bubbles: true }));
    // A slow computer can take longer than a moment to answer, so wait for the page rather than for a set time.
    const found = () => document.querySelectorAll('.notes-search-result').length;
    for (let i = 0; i < 150 && !found(); i += 1) await wait(100);
    return found();`,
  );
}

const PHASES = {
  "first-launch": firstLaunch,
  "connection-loss": connectionLoss,
  reopen,
};

app.whenReady().then(async () => {
  const result = {
    phase: PHASE,
    platform: process.platform,
    arch: process.arch,
    electron: process.versions.electron,
  };
  try {
    if (!PHASES[PHASE]) throw new Error(`Unknown phase ${PHASE}.`);
    await PHASES[PHASE](result);
    // Stay open a while so requests that start later (an update check soon after start, say) are seen too.
    await sleep(Number(process.env.BRIGHTDESK_OFFLINE_DWELL || 15000));
  } catch (error) {
    result.error = String(error?.message || error);
  }
  fs.writeFileSync(RESULT, JSON.stringify(result, null, 2));
  app.exit(0);
});
