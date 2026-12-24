"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const JSZip = require("jszip");
const { createTemplateLibrary } = require("../src/template-library");
const { scannerFor, scanFile } = require("../src/template-virus-scan");

const WORD_TEMPLATE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml";

async function wordTemplate(extra = {}) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WORD_TEMPLATE}"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hi</w:t></w:r></w:p></w:body></w:document>',
  );
  for (const [name, content] of Object.entries(extra)) zip.file(name, content);
  return zip.generateAsync({ type: "nodebuffer" });
}

async function setUp(
  scanResult = { status: "clean", scanner: "Test scanner" },
) {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "bd-templates-"));
  const scanned = [];
  const library = createTemplateLibrary({
    root: path.join(home, "Templates"),
    families: ["word"],
    scan: async (file) => {
      scanned.push(file);
      return scanResult;
    },
    now: () => new Date("2026-12-24T00:00:00Z"),
  });
  return { home, library, scanned };
}

test("an imported template is listed, found, renamed and removed", async () => {
  const { home, library, scanned } = await setUp();
  const source = path.join(home, "Quarterly_report.dotx");
  await fs.writeFile(source, await wordTemplate());

  const result = await library.importFile(source);
  assert.equal(result.ok, true);
  assert.equal(result.template.name, "Quarterly report");
  assert.equal(result.template.checks.virusScan, "clean");
  assert.equal(
    scanned.length,
    1,
    "the original file was given to the virus scanner",
  );

  const listed = await library.list();
  assert.equal(listed.length, 1);
  const { file } = await library.find(listed[0].id);
  assert.equal(path.basename(file), "template.docx");
  assert.ok(
    file.startsWith(path.join(home, "Templates", "Imported")),
    "kept in the user-data template folder",
  );

  assert.equal(
    (await library.rename(listed[0].id, "Board report")).name,
    "Board report",
  );
  assert.equal((await library.list())[0].name, "Board report");

  await library.remove(listed[0].id);
  assert.deepEqual(await library.list(), []);
  await assert.rejects(library.find(listed[0].id));
});

test("a refused file goes to quarantine and never into the template list", async () => {
  const { home, library } = await setUp();
  const source = path.join(home, "Invoice.dotx");
  await fs.writeFile(
    source,
    await wordTemplate({ "word/media/run.exe": Buffer.from("MZ") }),
  );

  const result = await library.importFile(source);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "holds-program");
  assert.ok(result.quarantined);
  assert.deepEqual(await library.list(), []);
  const kept = await fs.readdir(
    path.join(library.folders.quarantine, result.quarantined),
  );
  assert.deepEqual(
    kept.sort(),
    ["refused-file", "why.json"],
    "kept without an extension, beside the reason",
  );
});

test("a file the virus scanner flags is quarantined", async () => {
  const { home, library } = await setUp({
    status: "found",
    scanner: "Test scanner",
  });
  const source = path.join(home, "Letter.dotx");
  await fs.writeFile(source, await wordTemplate());
  const result = await library.importFile(source);
  assert.equal(result.reason, "virus-found");
  assert.ok(result.quarantined);
  assert.deepEqual(await library.list(), []);
});

test("a file of the wrong kind is turned away without being kept anywhere", async () => {
  const { home, library } = await setUp();
  const source = path.join(home, "notes.txt");
  await fs.writeFile(source, "plain words");
  const result = await library.importFile(source);
  assert.deepEqual(
    { ok: result.ok, reason: result.reason, quarantined: result.quarantined },
    { ok: false, reason: "wrong-type", quarantined: undefined },
  );
  await assert.rejects(fs.readdir(path.join(library.folders.quarantine)));
});

test("a new library on the same folder still lists earlier imports, as after an update or reinstall", async () => {
  const { home, library } = await setUp();
  const source = path.join(home, "Plan.dotx");
  await fs.writeFile(source, await wordTemplate());
  await library.importFile(source);
  const again = createTemplateLibrary({
    root: library.root,
    families: ["word"],
    scan: async () => ({ status: "not-scanned", scanner: null }),
  });
  assert.equal((await again.list()).length, 1);
});

test("a damaged entry is skipped rather than shown half-read", async () => {
  const { home, library } = await setUp();
  const source = path.join(home, "Plan.dotx");
  await fs.writeFile(source, await wordTemplate());
  const { template } = await library.importFile(source);
  await fs.writeFile(
    path.join(library.folders.imported, template.id, "template.json"),
    "{ broken",
  );
  assert.deepEqual(await library.list(), []);
});

test("the virus scanner used depends on the computer, and macOS reports not scanned", async () => {
  assert.equal(scannerFor("darwin"), null);
  assert.equal(
    scannerFor("linux", {}, () => false),
    null,
  );
  assert.equal(
    scannerFor("linux", {}, (file) => file === "/usr/bin/clamscan").name,
    "ClamAV",
  );
  assert.equal(
    scannerFor(
      "win32",
      { ProgramFiles: "C:\\Program Files", ProgramData: "C:\\NoSuchFolder" },
      () => true,
    ).name,
    "Microsoft Defender",
  );
  assert.deepEqual(await scanFile("/tmp/x", { platform: "darwin" }), {
    status: "not-scanned",
    scanner: null,
  });
  const fake = (code) => (command, args, options, done) =>
    done(
      code === 0 ? null : Object.assign(new Error("x"), { code }),
      "Eicar-Signature FOUND",
    );
  const exists = (file) => file === "/usr/bin/clamscan";
  assert.equal(
    (await scanFile("/tmp/x", { platform: "linux", exists, execFile: fake(0) }))
      .status,
    "clean",
  );
  assert.equal(
    (await scanFile("/tmp/x", { platform: "linux", exists, execFile: fake(1) }))
      .status,
    "found",
  );
  assert.equal(
    (await scanFile("/tmp/x", { platform: "linux", exists, execFile: fake(2) }))
      .status,
    "failed",
  );
});
