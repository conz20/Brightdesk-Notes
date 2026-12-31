"use strict";

// The reasons Brightdesk gives for refusing or changing an imported template are shown in the
// customer's language: real refusals go through the window's translator for every language.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const JSZip = require("jszip");
const {
  checkAndCleanTemplate,
  TemplateRefused,
} = require("../src/template-import-safety");

const src = path.join(__dirname, "..", "src");
const wordFiles = fs
  .readdirSync(path.join(src, "window-words"))
  .filter((file) => file.endsWith(".json") && !file.startsWith("en-"));
const wordsOf = (file) =>
  JSON.parse(fs.readFileSync(path.join(src, "window-words", file), "utf8"));

function translatorFor(words) {
  const window = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(src, "window-words.js"), "utf8"),
    { window, document: {}, WeakMap, Set, Map },
  );
  return window.BrightdeskWindowWords.makeTranslator(words);
}

async function wordFile(mainType, extra = {}) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${mainType}"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body></w:document>',
  );
  for (const [name, content] of Object.entries(extra)) zip.file(name, content);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

async function refusalOf(bytes, fileName, families) {
  try {
    await checkAndCleanTemplate(bytes, fileName, families);
  } catch (error) {
    assert.ok(error instanceof TemplateRefused, String(error));
    return error.message;
  }
  assert.fail(`${fileName} was accepted`);
}

// Errors only a programmer could cause; the customer never sees them.
const NOT_SHOWN = new Set([
  "The file contents are required.",
  "The accepted formats are required.",
  "The template library needs an absolute folder.",
]);

test("every reason the template check can give is in every language", () => {
  const code = ["template-import-safety.js", "template-library.js"]
    .map((file) => fs.readFileSync(path.join(src, file), "utf8"))
    .join("\n");
  const sentences = [...code.matchAll(/"([A-Z][^"\n]{10,}[.])"/g)]
    .map((match) => match[1])
    .filter((text) => !NOT_SHOWN.has(text));
  assert.ok(sentences.length >= 18, `found ${sentences.length}`);
  for (const file of wordFiles) {
    const words = wordsOf(file);
    for (const english of sentences) {
      assert.ok(words[english], `${file} lacks "${english}"`);
      assert.notEqual(words[english], english, `${file}: "${english}"`);
    }
  }
});

test("real refusals and changes are translated, keeping the file types as written", async () => {
  const sheet =
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml";
  const word =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml";
  const ole = Buffer.concat([
    Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    Buffer.alloc(512),
  ]);
  const cases = [
    [
      await refusalOf(await wordFile(sheet), "Report.dotx", ["word"]),
      [".dotx"],
    ],
    [
      await refusalOf(Buffer.from("MZ a program"), "Report.dotx", ["word"]),
      [".dotx"],
    ],
    [await refusalOf(await wordFile(word), "Report.pdf", ["word"]), [".dotx"]],
    [await refusalOf(ole, "Report.dotx", ["word"]), []],
    [await refusalOf(Buffer.alloc(0), "Report.dotx", ["word"]), []],
    [
      "Microsoft Defender found something harmful in this file, so it was not imported.",
      ["Microsoft Defender"],
    ],
  ];
  const kept = await checkAndCleanTemplate(
    await wordFile(word),
    "Report.dotx",
    ["word"],
  );
  for (const note of kept.notes) cases.push([note.message, []]);
  assert.ok(kept.notes.length >= 1);

  for (const file of wordFiles) {
    const say = translatorFor(wordsOf(file));
    for (const [message, keptAsWritten] of cases) {
      const shown = say(message);
      assert.notEqual(shown, message, `${file} left "${message}" in English`);
      for (const value of keptAsWritten)
        assert.ok(shown.includes(value), `${file}: "${shown}" lost ${value}`);
    }
  }
});
