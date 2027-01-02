"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { hasWork } = require("../src/frame/missing-work");
const { createWorkMemory } = require("../src/frame/missing-work-message");
const { readWords } = require("../src/frame/window-recovery");

const src = path.join(__dirname, "..", "src");
const [RESTART, OPEN_WITHOUT, CLOSE] = [0, 1, 2];

function product(t, answers = [], folder) {
  const place =
    folder || fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-missing-"));
  if (!folder)
    t.after(() => fs.rmSync(place, { recursive: true, force: true }));
  const did = [];
  const shown = [];
  const memory = createWorkMemory({
    folder: place,
    productName: "Brightdesk Test",
    showMessageBox: async (options) => {
      shown.push(options);
      return { response: answers.shift() };
    },
    words: (code) => readWords(path.join(src, "window-words"), code),
    reload: () => did.push("reload"),
    restart: () => did.push("restart"),
    close: () => did.push("close"),
  });
  return { ...memory, did, shown, folder: place };
}

const storageWith = (values) => ({ getItem: (key) => values[key] ?? null });

test("saved, empty and damaged work all count as found", () => {
  assert.equal(hasWork(storageWith({})), false);
  assert.equal(hasWork(storageWith({ "brightdesk-theme": "dark" })), false);
  assert.equal(hasWork(storageWith({ "brightdesk-forms-v1": "[]" })), true);
  assert.equal(
    hasWork(storageWith({ "brightdesk-forms-v1-damaged": "[{" })),
    true,
  );
});

test("a new customer is never asked about missing work", (t) => {
  assert.equal(product(t).expected(), false);
});

test("work found once is expected the next time the product opens", (t) => {
  const first = product(t);
  first.found("de-DE");
  assert.equal(product(t, [], first.folder).expected(), true);
});

test("a note that cannot be read still means there was work", (t) => {
  const first = product(t);
  fs.writeFileSync(path.join(first.folder, "saved-work.json"), "{");
  assert.equal(first.expected(), true);
});

test("the window is loaded again before the person is told", async (t) => {
  const open = product(t, [RESTART]);
  open.found("en-AU");
  await open.missing();
  assert.deepEqual([open.did, open.shown.length], [["reload"], 0]);
  await open.missing();
  assert.deepEqual(open.did, ["reload", "restart"]);
  assert.equal(
    open.shown[0].message,
    "Brightdesk Test could not open your saved work",
  );
  assert.equal(open.expected(), true);
});

test("closing keeps the work expected for next time", async (t) => {
  const open = product(t, [CLOSE]);
  open.found("en-AU");
  await open.missing();
  await open.missing();
  assert.deepEqual(open.did, ["reload", "close"]);
  assert.equal(open.expected(), true);
});

test("opening without the work keeps a copy of what is on the disk", async (t) => {
  const open = product(t, [OPEN_WITHOUT]);
  fs.mkdirSync(path.join(open.folder, "Local Storage"));
  fs.writeFileSync(path.join(open.folder, "Local Storage", "a.ldb"), "work");
  open.found("en-AU");
  await open.missing();
  await open.missing();
  assert.deepEqual(open.did, ["reload", "reload"]);
  assert.equal(open.expected(), false);
  assert.equal(
    fs.readFileSync(
      path.join(open.folder, "Local Storage kept", "a.ldb"),
      "utf8",
    ),
    "work",
  );
});

test("a second copy does not replace the first", async (t) => {
  const open = product(t, [OPEN_WITHOUT, OPEN_WITHOUT]);
  fs.mkdirSync(path.join(open.folder, "Local Storage"));
  for (const work of ["first", "second"]) {
    fs.writeFileSync(path.join(open.folder, "Local Storage", "a.ldb"), work);
    fs.writeFileSync(path.join(open.folder, "Local Storage", "LOCK"), "");
    open.found("en-AU");
    await open.missing();
    await open.missing();
  }
  const kept = (name) =>
    fs.readFileSync(path.join(open.folder, name, "a.ldb"), "utf8");
  assert.equal(kept("Local Storage kept"), "first");
  assert.equal(kept("Local Storage kept 2"), "second");
  assert.equal(
    fs.existsSync(path.join(open.folder, "Local Storage kept", "LOCK")),
    false,
  );
});

test("when no copy can be made, it says why and keeps expecting the work", async (t) => {
  const open = product(t, [OPEN_WITHOUT, CLOSE]);
  fs.mkdirSync(path.join(open.folder, "Local Storage"));
  open.found("en-AU");
  t.mock.method(fs, "cpSync", () => {
    throw new Error("The disk is full.");
  });
  await open.missing();
  await open.missing();
  assert.deepEqual(open.did, ["reload", "close"]);
  assert.match(open.shown[1].detail, /The disk is full\.$/);
  assert.equal(open.expected(), true);
});

test("every language has the whole message", async (t) => {
  const ask = async (code) => {
    const open = product(t, [CLOSE]);
    open.found(code);
    await open.missing();
    await open.missing();
    return open.shown[0];
  };
  const english = await ask("en-AU");
  // The kinds of English are checked in english-variants.test.js.
  const files = fs
    .readdirSync(path.join(src, "window-words"))
    .filter((name) => !name.startsWith("en-"));
  for (const file of files) {
    const { message, detail, buttons } = await ask(file.replace(".json", ""));
    assert.ok(message.includes("Brightdesk Test"), file);
    assert.ok(detail.includes("Brightdesk Test"), file);
    assert.notEqual(message, english.message, file);
    assert.notEqual(detail, english.detail, file);
    assert.notEqual(buttons[OPEN_WITHOUT], english.buttons[OPEN_WITHOUT], file);
  }
});

test("the check runs before every script that can write work", () => {
  const page = fs.readFileSync(path.join(src, "index.html"), "utf8");
  const scripts = [...page.matchAll(/<script[^>]*src="([^"]+)"/g)].map(
    ([, name]) => path.basename(name),
  );
  const others = scripts.filter((name) => name !== "damaged-work.js");
  assert.equal(others[0], "missing-work.js");
});
