"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const {
  checkAndCleanTemplate,
  TemplateRefused,
  acceptedExtensions,
} = require("../src/template-import-safety");

const WORD_TEMPLATE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml";
const WORD_DOCUMENT =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
const WORD_MACRO_TEMPLATE =
  "application/vnd.ms-word.template.macroEnabledTemplate.main+xml";
const SHEET_DOCUMENT =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml";

// A small Word file built in memory: [Content_Types].xml, the root links, the document and its links.
async function wordFile({
  mainType = WORD_TEMPLATE,
  extraParts = {},
  extraTypes = "",
  documentRels = "",
  rootRels,
} = {}) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/><Override PartName="/word/document.xml" ContentType="${mainType}"/>${extraTypes}</Types>`,
  );
  zip.file(
    "_rels/.rels",
    rootRels ||
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body></w:document>',
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${documentRels}</Relationships>`,
  );
  for (const [name, content] of Object.entries(extraParts))
    zip.file(name, content);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

async function refusedFor(promise) {
  try {
    await promise;
  } catch (error) {
    assert.ok(
      error instanceof TemplateRefused,
      `expected a refusal, got ${error}`,
    );
    return error.reason;
  }
  assert.fail("the file was accepted");
}

test("a Word template is kept as an ordinary Word file Brightdesk can open", async () => {
  const result = await checkAndCleanTemplate(await wordFile(), "Report.dotx", [
    "word",
  ]);
  assert.equal(result.extension, "docx");
  assert.equal(result.kind, "template");
  const kept = await JSZip.loadAsync(result.bytes);
  const types = await kept.file("[Content_Types].xml").async("string");
  assert.ok(types.includes(WORD_DOCUMENT));
  assert.ok(!types.includes(WORD_TEMPLATE));
  assert.ok(result.notes.some((item) => item.code === "made-from-template"));
});

test("macros are removed from a macro-enabled template, with what pointed at them", async () => {
  const bytes = await wordFile({
    mainType: WORD_MACRO_TEMPLATE,
    extraParts: {
      "word/vbaProject.bin": Buffer.from("macro code"),
      "word/vbaData.xml": "<wne:vbaSuppData/>",
    },
    extraTypes:
      '<Override PartName="/word/vbaData.xml" ContentType="application/vnd.ms-word.vbaData+xml"/>',
    documentRels:
      '<Relationship Id="rId9" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/>',
  });
  const result = await checkAndCleanTemplate(bytes, "Letter.dotm", ["word"]);
  const kept = await JSZip.loadAsync(result.bytes);
  assert.equal(kept.file("word/vbaProject.bin"), null);
  assert.equal(kept.file("word/vbaData.xml"), null);
  const rels = await kept.file("word/_rels/document.xml.rels").async("string");
  assert.ok(!rels.includes("vbaProject"));
  const types = await kept.file("[Content_Types].xml").async("string");
  assert.ok(!/macroEnabled|vbaData|Extension="bin"/.test(types));
  assert.ok(result.notes.some((item) => item.code === "macros"));
});

test("ActiveX controls and objects from other programs are removed", async () => {
  const bytes = await wordFile({
    extraParts: {
      "word/activeX/activeX1.xml": "<ax/>",
      "word/embeddings/oleObject1.bin": Buffer.from("ole"),
    },
  });
  const result = await checkAndCleanTemplate(bytes, "Form.dotx", ["word"]);
  const kept = await JSZip.loadAsync(result.bytes);
  assert.equal(kept.file("word/activeX/activeX1.xml"), null);
  assert.equal(kept.file("word/embeddings/oleObject1.bin"), null);
  assert.deepEqual(
    result.notes
      .map((item) => item.code)
      .filter((code) => code !== "made-from-template")
      .sort(),
    ["activex", "ole-objects"],
  );
});

test("links that fetch something are removed but ordinary web links stay", async () => {
  const bytes = await wordFile({
    documentRels:
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.org/" TargetMode="External"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/attachedTemplate" Target="file:///C:/evil.dotm" TargetMode="External"/>' +
      '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="https://tracker.example/pixel.png" TargetMode="External"/>',
  });
  const result = await checkAndCleanTemplate(bytes, "Memo.dotx", ["word"]);
  const rels = await (await JSZip.loadAsync(result.bytes))
    .file("word/_rels/document.xml.rels")
    .async("string");
  assert.ok(rels.includes("https://example.org/"));
  assert.ok(!rels.includes("evil.dotm"));
  assert.ok(!rels.includes("tracker.example"));
  assert.ok(result.notes.some((item) => item.code === "external-links"));
});

test("a file holding a program is refused", async () => {
  const bytes = await wordFile({
    extraParts: { "word/media/setup.exe": Buffer.from("MZ") },
  });
  assert.equal(
    await refusedFor(checkAndCleanTemplate(bytes, "Report.dotx", ["word"])),
    "holds-program",
  );
});

test("a part that tries to reach outside the file is refused", async () => {
  const zip = await JSZip.loadAsync(await wordFile());
  zip.file("../../outside.xml", "<x/>");
  const bytes = await zip.generateAsync({ type: "nodebuffer" });
  assert.equal(
    await refusedFor(checkAndCleanTemplate(bytes, "Report.dotx", ["word"])),
    "unsafe-path",
  );
});

test("a part that swells far beyond its packed size is refused", async () => {
  const bytes = await wordFile({
    extraParts: { "word/media/big.xml": Buffer.alloc(8 * 1024 * 1024, 0x41) },
  });
  assert.equal(
    await refusedFor(checkAndCleanTemplate(bytes, "Report.dotx", ["word"])),
    "zip-bomb",
  );
});

test("XML declarations that Office files never need are refused", async () => {
  const bytes = await wordFile({
    rootRels:
      '<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "aaaa">]><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  });
  assert.equal(
    await refusedFor(checkAndCleanTemplate(bytes, "Report.dotx", ["word"])),
    "xml-declarations",
  );
});

test("a file whose name does not match what is inside is refused", async () => {
  const bytes = await wordFile({ mainType: SHEET_DOCUMENT });
  assert.equal(
    await refusedFor(checkAndCleanTemplate(bytes, "Report.dotx", ["word"])),
    "not-what-it-says",
  );
  assert.equal(
    await refusedFor(
      checkAndCleanTemplate(
        Buffer.from("MZ this is a program"),
        "Report.dotx",
        ["word"],
      ),
    ),
    "not-what-it-says",
  );
});

test("locked or old-format files, empty files and other kinds of file are refused", async () => {
  const ole = Buffer.concat([
    Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    Buffer.alloc(512),
  ]);
  assert.equal(
    await refusedFor(checkAndCleanTemplate(ole, "Report.dotx", ["word"])),
    "locked-or-old",
  );
  assert.equal(
    await refusedFor(
      checkAndCleanTemplate(Buffer.alloc(0), "Report.dotx", ["word"]),
    ),
    "empty",
  );
  assert.equal(
    await refusedFor(
      checkAndCleanTemplate(await wordFile(), "Report.pdf", ["word"]),
    ),
    "wrong-type",
  );
  assert.equal(
    await refusedFor(
      checkAndCleanTemplate(await wordFile(), "Report.dotx", ["sheet"]),
    ),
    "wrong-type",
  );
});

test("each product lists the file types it accepts", () => {
  assert.deepEqual(acceptedExtensions(["word"]), [
    "docx",
    "dotx",
    "docm",
    "dotm",
  ]);
  assert.deepEqual(acceptedExtensions(["sheet", "slides"]), [
    "xlsx",
    "xltx",
    "xlsm",
    "xltm",
    "pptx",
    "potx",
    "pptm",
    "potm",
  ]);
});
