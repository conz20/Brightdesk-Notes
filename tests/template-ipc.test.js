"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {
  registerTemplateHandlers,
  TEMPLATE_SITES,
} = require("../src/template-ipc");

function setUp({ chosen = ["/downloads/Report.dotx"], imported } = {}) {
  const handlers = new Map();
  const calls = { opened: [], browser: [], dialog: [] };
  const window = {};
  const info = {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Report",
    family: "word",
    originalFileName: "Report.dotx",
    importedAt: "x",
    checks: { structure: "passed", virusScan: "clean", scanner: "S" },
    notes: [],
    file: "template.docx",
  };
  const library = {
    list: async () => [info],
    find: async (id) => {
      if (id !== info.id) throw new Error("This template could not be found.");
      return { info, file: "/data/Templates/Imported/x/template.docx" };
    },
    importFile: async (file) =>
      imported || {
        ok: true,
        template: { ...info, originalFileName: path.basename(file) },
      },
    rename: async (id, name) => ({ ...info, name }),
    remove: async () => true,
  };
  registerTemplateHandlers({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    dialog: {
      showOpenDialog: async (owner, options) => {
        calls.dialog.push({ owner, options });
        return { canceled: !chosen.length, filePaths: chosen };
      },
    },
    shell: { openExternal: async (url) => calls.browser.push(url) },
    userData: "/data",
    families: ["word"],
    isMainSender: (event) => event.main === true,
    getWindow: () => window,
    open: async (file) => {
      calls.opened.push(file);
      return { kind: "pages", title: "template", html: "<p>Hi</p>" };
    },
    preview: async () => ({ html: "<p>Hi</p>" }),
    library,
  });
  const call = (channel, ...values) =>
    handlers.get(channel)({ main: true }, ...values);
  return { handlers, calls, call, info, window };
}

test("only the main window can use the template handlers", async () => {
  const { handlers } = setUp();
  for (const handler of handlers.values())
    await assert.rejects(handler({ main: false }), /Invalid sender/);
});

test("importing asks for a template file and shows no file paths to the window", async () => {
  const { call, calls, window } = setUp();
  const result = await call("templates:import");
  assert.equal(result.ok, true);
  assert.equal(calls.dialog[0].owner, window);
  assert.deepEqual(calls.dialog[0].options.filters[0].extensions, [
    "docx",
    "dotx",
    "docm",
    "dotm",
  ]);
  assert.ok(
    !JSON.stringify(result).includes("/data"),
    "no stored path reaches the window",
  );
  assert.ok(!("file" in result.template));
});

test("a refused file tells the window why, and whether it was quarantined, without a path", async () => {
  const { call } = setUp({
    imported: {
      ok: false,
      reason: "holds-program",
      message: "The file has a program hidden inside it.",
      quarantined: "some-id",
    },
  });
  assert.deepEqual(await call("templates:import"), {
    ok: false,
    reason: "holds-program",
    message: "The file has a program hidden inside it.",
    quarantined: true,
  });
});

test("choosing nothing imports nothing", async () => {
  const { call } = setUp({ chosen: [] });
  assert.deepEqual(await call("templates:import"), { canceled: true });
});

test("opening a template makes new work named after it from the kept copy", async () => {
  const { call, calls, info } = setUp();
  const opened = await call("templates:open", info.id);
  assert.deepEqual(calls.opened, ["/data/Templates/Imported/x/template.docx"]);
  assert.equal(opened.title, "Report");
  assert.equal(opened.fromTemplate, info.id);
  await assert.rejects(
    call("templates:open", "../../etc/passwd"),
    /could not be found/,
  );
  await assert.rejects(
    call("templates:open", { id: info.id }),
    /could not be found/,
  );
});

test("templates can be listed, renamed and removed by id", async () => {
  const { call, info } = setUp();
  const listed = await call("templates:list");
  assert.equal(listed[0].id, info.id);
  assert.ok(!("file" in listed[0]));
  assert.equal(
    (await call("templates:rename", info.id, "Board report")).name,
    "Board report",
  );
  assert.equal(await call("templates:remove", info.id), true);
});

test("finding templates online opens the person's own web browser on a fixed site", async () => {
  const { call, calls } = setUp();
  await call("templates:find-online");
  assert.deepEqual(calls.browser, [TEMPLATE_SITES.word]);
  assert.ok(calls.browser[0].startsWith("https://"));
});
