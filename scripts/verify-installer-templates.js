"use strict";

// Part of the installer check: imported templates are the customer's own work, so they must survive the program being
// installed again over the top, uninstalled, and installed fresh. This imports a small real template into the
// customer's data folder with the product's own template store, then checks it is still there and still readable.
//
// usage: node scripts/verify-installer-templates.js add <data folder>
//        node scripts/verify-installer-templates.js check <data folder> <moment, for the message>

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const JSZip = require("jszip");
const { createTemplateLibrary } = require("../src/template-library");

const NAME = "Installer check template";
const KINDS = {
  word: {
    ending: "dotx",
    part: "word/document.xml",
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml",
    body: '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Kept</w:t></w:r></w:p></w:body></w:document>',
  },
  sheet: {
    ending: "xltx",
    part: "xl/workbook.xml",
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml",
    body: '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets/></workbook>',
  },
  slides: {
    ending: "potx",
    part: "ppt/presentation.xml",
    type: "application/vnd.openxmlformats-officedocument.presentationml.template.main+xml",
    body: '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>',
  },
};

// The product's own kind of template, read from where its main process sets up the template store.
function family() {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "src", "main.js"),
    "utf8",
  );
  const found = /families: \[['"](word|sheet|slides)['"]\]/.exec(main);
  if (!found)
    throw new Error("The template store is not set up in src/main.js.");
  return found[1];
}

function library(profile, families) {
  // The scanner is left out here: this checks where templates are kept, not the virus scan.
  return createTemplateLibrary({
    root: path.join(profile, "Templates"),
    families,
    scan: async () => ({ status: "not-scanned", scanner: null }),
  });
}

async function add(profile) {
  const kind = family();
  const shape = KINDS[kind];
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/${shape.part}" ContentType="${shape.type}"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${shape.part}"/></Relationships>`,
  );
  zip.file(shape.part, `<?xml version="1.0" encoding="UTF-8"?>${shape.body}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-template-"));
  const file = path.join(dir, `${NAME}.${shape.ending}`);
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
  try {
    const made = await library(profile, [kind]).importFile(file);
    if (!made.ok)
      throw new Error(
        `The check template was not imported: ${made.message || made.reason}`,
      );
    console.log(
      `Imported "${made.template.name}" into the customer's templates.`,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function check(profile, moment) {
  const found = (await library(profile, [family()]).list()).filter(
    (item) => item.name === NAME,
  );
  if (found.length !== 1)
    throw new Error(`The customer's imported template was lost ${moment}.`);
  const kept = path.join(
    profile,
    "Templates",
    "Imported",
    found[0].id,
    found[0].file,
  );
  const zip = await JSZip.loadAsync(fs.readFileSync(kept));
  if (!zip.file("[Content_Types].xml"))
    throw new Error(`The customer's imported template was damaged ${moment}.`);
  console.log(
    `The customer's imported template is still there and readable ${moment}.`,
  );
}

module.exports = { add, check, family };

if (require.main === module) {
  const [action, profile, ...moment] = process.argv.slice(2);
  if (!profile || !fs.existsSync(profile))
    throw new Error("Give the data folder of the installed program.");
  const job =
    action === "add"
      ? add(profile)
      : action === "check"
        ? check(profile, moment.join(" ") || "after installing")
        : null;
  if (!job) throw new Error("Say add or check.");
  job.catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
