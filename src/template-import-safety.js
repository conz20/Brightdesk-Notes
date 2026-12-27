"use strict";

/*
 * Checks a template file someone downloaded and makes a cleaned copy that Brightdesk can keep.
 * The same file is used by all ten Brightdesk products; each product names the formats it accepts.
 *
 * Every check runs on the bytes alone. Nothing in the file is run: macros, ActiveX controls and
 * programs stored inside are removed, and links that would fetch something are dropped. A file that
 * cannot be checked fully is refused, never kept. Passing these checks does not prove a file is free
 * of viruses; it means none of the known dangerous parts are left in the copy Brightdesk keeps.
 */

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_ENTRIES = 5000;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 200 * 1024 * 1024;
const MAX_ENTRY_RATIO = 100;
const RATIO_CHECK_FROM_BYTES = 1024 * 1024;
const MAX_XML_CHECK_BYTES = 16 * 1024 * 1024;

const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const OLE_SIGNATURE = Buffer.from([
  0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
]);

// The three Microsoft Office families. "document" is what Brightdesk keeps; the others are accepted and turned into it.
const FAMILIES = Object.freeze({
  word: {
    label: "Word",
    folder: "word",
    keepAs: "docx",
    extensions: {
      docx: "document",
      dotx: "template",
      docm: "macro-document",
      dotm: "macro-template",
    },
    contentTypes: {
      document:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
      template:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml",
      "macro-document":
        "application/vnd.ms-word.document.macroEnabled.main+xml",
      "macro-template":
        "application/vnd.ms-word.template.macroEnabledTemplate.main+xml",
    },
  },
  sheet: {
    label: "Excel",
    folder: "xl",
    keepAs: "xlsx",
    extensions: {
      xlsx: "document",
      xltx: "template",
      xlsm: "macro-document",
      xltm: "macro-template",
    },
    contentTypes: {
      document:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
      template:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml",
      "macro-document": "application/vnd.ms-excel.sheet.macroEnabled.main+xml",
      "macro-template":
        "application/vnd.ms-excel.template.macroEnabled.main+xml",
    },
  },
  slides: {
    label: "PowerPoint",
    folder: "ppt",
    keepAs: "pptx",
    extensions: {
      pptx: "document",
      potx: "template",
      pptm: "macro-document",
      potm: "macro-template",
    },
    contentTypes: {
      document:
        "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml",
      template:
        "application/vnd.openxmlformats-officedocument.presentationml.template.main+xml",
      "macro-document":
        "application/vnd.ms-powerpoint.presentation.macroEnabled.main+xml",
      "macro-template":
        "application/vnd.ms-powerpoint.template.macroEnabled.main+xml",
    },
  },
});

// Files that can run as programs. None belongs inside an Office file, so a file holding one is refused.
const PROGRAM_EXTENSIONS = new Set([
  "exe",
  "dll",
  "com",
  "scr",
  "pif",
  "cpl",
  "msi",
  "msp",
  "bat",
  "cmd",
  "ps1",
  "psm1",
  "vbs",
  "vbe",
  "js",
  "jse",
  "wsf",
  "wsh",
  "hta",
  "jar",
  "lnk",
  "sh",
  "command",
  "app",
  "dmg",
  "pkg",
  "apk",
  "reg",
  "scf",
  "sys",
  "ocx",
]);

// Parts that hold macros or controls. They are removed, together with what points at them.
const ACTIVE_PART =
  /(?:^|\/)(?:vbaProject\.bin|vbaProjectSignature\.bin|vbaProjectSignatureAgile\.bin|vbaProjectSignatureV3\.bin|vbaData\.xml|keyMapCustomizations\.xml|attachedToolbars\.bin)$|(?:^|\/)activeX\//i;
// Objects from other programs (OLE). They can carry programs, so they are removed.
const OLE_OBJECT_PART = /(?:^|\/)embeddings\/[^/]*\.(?:bin|ole|exe|dll)$/i;
const HYPERLINK_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink";
const OFFICE_DOCUMENT_TYPE = /\/relationships\/officeDocument$/;

const NOTES = Object.freeze({
  macros: "Macros were removed. Brightdesk never runs macros.",
  activex: "ActiveX controls were removed. Brightdesk never runs them.",
  "ole-objects":
    "Objects from other programs were removed, because they can carry programs.",
  "external-links":
    "Links that would fetch something from the internet or another computer were removed. Ordinary web links stay.",
  "made-from-template":
    "Template file turned into an ordinary file Brightdesk can open as a starting point.",
});

class TemplateRefused extends Error {
  constructor(reason, message) {
    super(message);
    this.name = "TemplateRefused";
    this.reason = reason;
  }
}

function refuse(reason, message) {
  throw new TemplateRefused(reason, message);
}

function extensionOf(fileName) {
  const match = /\.([A-Za-z0-9]{1,8})$/.exec(String(fileName || ""));
  return match ? match[1].toLowerCase() : "";
}

function familyFor(extension, allowedFamilies) {
  for (const name of allowedFamilies) {
    const family = FAMILIES[name];
    if (family && family.extensions[extension])
      return { name, family, kind: family.extensions[extension] };
  }
  return null;
}

function acceptedExtensions(allowedFamilies) {
  return allowedFamilies.flatMap((name) =>
    Object.keys(FAMILIES[name]?.extensions || {}),
  );
}

function entrySize(entry) {
  const size = entry?._data?.uncompressedSize;
  return Number.isSafeInteger(size) && size >= 0 ? size : null;
}

function compressedSize(entry) {
  const size = entry?._data?.compressedSize;
  return Number.isSafeInteger(size) && size >= 0 ? size : null;
}

// Counts the entries in the zip's central directory before anything is unpacked.
function countZipEntries(bytes) {
  const end = Math.max(0, bytes.length - 22 - 0xffff);
  for (let offset = bytes.length - 22; offset >= end; offset -= 1) {
    if (bytes.readUInt32LE(offset) === 0x06054b50)
      return bytes.readUInt16LE(offset + 10);
  }
  return null;
}

function checkName(entry) {
  const name = entry?.name;
  if (typeof name !== "string" || !name)
    refuse("unsafe-path", "A part inside the file has no name.");
  const original = entry.unsafeOriginalName;
  const segments = name.split("/");
  const badSegment = segments.some(
    (segment, index) =>
      segment === "." ||
      segment === ".." ||
      (segment === "" &&
        !(entry.dir === true && index === segments.length - 1)),
  );
  if (
    (typeof original === "string" && original !== name) ||
    name.startsWith("/") ||
    name.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(name) ||
    /^[A-Za-z]:/.test(name) ||
    badSegment
  ) {
    refuse(
      "unsafe-path",
      "A part inside the file tries to reach outside the file.",
    );
  }
}

function checkSizes(zip) {
  let total = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const size = entrySize(entry);
    const packed = compressedSize(entry);
    if (size === null || packed === null)
      refuse("unreadable", "The sizes inside the file could not be read.");
    total += size;
    if (total > MAX_TOTAL_UNCOMPRESSED_BYTES)
      refuse("too-large", "The file unpacks to more than 200 MB.");
    if (
      size > RATIO_CHECK_FROM_BYTES &&
      size > Math.max(packed, 1) * MAX_ENTRY_RATIO
    ) {
      refuse(
        "zip-bomb",
        "A part inside the file unpacks to far more than its size, which is how harmful files hide.",
      );
    }
  }
}

async function readXml(zip, name) {
  const entry = zip.file(name);
  if (!entry) return null;
  const size = entrySize(entry);
  if (size === null || size > MAX_XML_CHECK_BYTES)
    refuse("unreadable", `The part ${name} is too large to check.`);
  const text = await entry.async("string");
  // A document type declaration can make an XML reader fetch files or swell without end. Office files never need one.
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    refuse(
      "xml-declarations",
      "The file uses XML features that Office files never need and harmful files do.",
    );
  return text;
}

function attributes(tag) {
  const found = {};
  for (const match of tag.matchAll(
    /([A-Za-z_][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g,
  )) {
    found[match[1]] = match[3] ?? match[4] ?? "";
  }
  return found;
}

// The part a relationship points at, as a path inside the zip.
function resolveTarget(relsName, target) {
  if (target.startsWith("/")) return target.slice(1);
  const folder = relsName.replace(/_rels\/[^/]*\.rels$/i, "");
  const parts = (folder + target).split("/");
  const out = [];
  for (const part of parts) {
    if (part === "..") out.pop();
    else if (part && part !== ".") out.push(part);
  }
  return out.join("/");
}

/**
 * Checks a downloaded template and returns a cleaned copy.
 * @param {Buffer} bytes the file as downloaded
 * @param {string} fileName its name, for the extension
 * @param {string[]} allowedFamilies the Office families the product accepts: 'word', 'sheet', 'slides'
 * @returns {Promise<{bytes: Buffer, extension: string, family: string, notes: {code: string, message: string}[]}>}
 */
async function checkAndCleanTemplate(bytes, fileName, allowedFamilies) {
  if (!Buffer.isBuffer(bytes))
    throw new TypeError("The file contents are required.");
  if (!Array.isArray(allowedFamilies) || allowedFamilies.length === 0)
    throw new TypeError("The accepted formats are required.");
  const extension = extensionOf(fileName);
  const match = familyFor(extension, allowedFamilies);
  if (!match) {
    refuse(
      "wrong-type",
      `This kind of file cannot be a template here. Choose a ${acceptedExtensions(
        allowedFamilies,
      )
        .map((item) => `.${item}`)
        .join(", ")} file.`,
    );
  }
  if (bytes.length === 0) refuse("empty", "The file is empty.");
  if (bytes.length > MAX_FILE_BYTES)
    refuse("too-large", "The file is over the 50 MB limit.");
  if (bytes.subarray(0, 8).equals(OLE_SIGNATURE)) {
    refuse(
      "locked-or-old",
      "This file is locked with a password or saved in an old format. Open it in its own program, remove the password and save it again, then import it.",
    );
  }
  if (!bytes.subarray(0, 4).equals(ZIP_SIGNATURE))
    refuse("not-what-it-says", `This file is not really a .${extension} file.`);

  const count = countZipEntries(bytes);
  if (count === null)
    refuse("unreadable", "The file is damaged or incomplete.");
  if (count > MAX_ENTRIES)
    refuse(
      "too-many-parts",
      "The file holds far more parts than an Office file needs.",
    );

  const JSZip = require("jszip");
  let zip;
  try {
    zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  } catch {
    refuse("unreadable", "The file is damaged or incomplete.");
  }
  const entries = Object.values(zip.files);
  if (entries.length > MAX_ENTRIES)
    refuse(
      "too-many-parts",
      "The file holds far more parts than an Office file needs.",
    );
  entries.forEach(checkName);
  checkSizes(zip);
  for (const entry of entries) {
    if (!entry.dir && PROGRAM_EXTENSIONS.has(extensionOf(entry.name))) {
      refuse("holds-program", "The file has a program hidden inside it.");
    }
  }

  const typesXml = await readXml(zip, "[Content_Types].xml");
  const rootRels = await readXml(zip, "_rels/.rels");
  if (!typesXml || !rootRels)
    refuse("not-what-it-says", `This file is not really a .${extension} file.`);

  const mainRel = [...rootRels.matchAll(/<Relationship\b[^>]*>/g)]
    .map((item) => attributes(item[0]))
    .find(
      (rel) =>
        OFFICE_DOCUMENT_TYPE.test(rel.Type || "") &&
        rel.TargetMode !== "External",
    );
  if (!mainRel?.Target)
    refuse("not-what-it-says", `This file is not really a .${extension} file.`);
  const mainPart = resolveTarget("_rels/.rels", mainRel.Target);
  const override = [...typesXml.matchAll(/<Override\b[^>]*>/g)]
    .map((item) => attributes(item[0]))
    .find((item) => (item.PartName || "").replace(/^\//, "") === mainPart);
  const mainType = override?.ContentType || "";
  const contentKind = Object.entries(match.family.contentTypes).find(
    ([, type]) => type === mainType,
  )?.[0];
  if (!contentKind || !zip.file(mainPart)) {
    refuse(
      "not-what-it-says",
      `This file is not really a ${match.family.label} file, even though its name ends in .${extension}.`,
    );
  }

  const notes = [];
  const note = (code) => {
    if (!notes.some((item) => item.code === code))
      notes.push({ code, message: NOTES[code] });
  };
  const removed = new Set();
  for (const entry of entries) {
    if (entry.dir) continue;
    if (ACTIVE_PART.test(entry.name)) {
      removed.add(entry.name);
      note(/activeX\//i.test(entry.name) ? "activex" : "macros");
    } else if (OLE_OBJECT_PART.test(entry.name)) {
      removed.add(entry.name);
      note("ole-objects");
    }
  }
  if (contentKind.startsWith("macro")) note("macros");

  // Drop relationships that point at removed parts, and links that would fetch something.
  for (const entry of entries) {
    if (
      entry.dir ||
      !/(?:^|\/)_rels\/[^/]*\.rels$/i.test(entry.name) ||
      removed.has(entry.name)
    )
      continue;
    const xml = await readXml(zip, entry.name);
    let changed = false;
    const cleaned = xml.replace(
      /<Relationship\b[^>]*\/>|<Relationship\b[^>]*>[\s\S]*?<\/Relationship>/g,
      (tag) => {
        const rel = attributes(tag);
        if (rel.TargetMode === "External") {
          if (
            rel.Type === HYPERLINK_TYPE &&
            /^(?:https?|mailto):/i.test(rel.Target || "")
          )
            return tag;
          changed = true;
          note("external-links");
          return "";
        }
        if (rel.Target && removed.has(resolveTarget(entry.name, rel.Target))) {
          changed = true;
          return "";
        }
        return tag;
      },
    );
    if (changed) zip.file(entry.name, cleaned);
  }
  for (const name of removed) zip.remove(name);
  // Relationship files belonging to removed parts go too.
  for (const name of removed) {
    const rels = name.replace(/([^/]+)$/, "_rels/$1.rels");
    if (zip.file(rels)) zip.remove(rels);
  }

  // The kept copy is an ordinary file of the family, so the product's own opener reads it.
  let types = typesXml.replace(/<Override\b[^>]*>/g, (tag) => {
    const part = (attributes(tag).PartName || "").replace(/^\//, "");
    if (removed.has(part)) return "";
    if (part === mainPart)
      return tag.replace(mainType, match.family.contentTypes.document);
    return tag;
  });
  types = types.replace(
    /<Default\b[^>]*\bExtension\s*=\s*["']bin["'][^>]*>/gi,
    "",
  );
  zip.file("[Content_Types].xml", types);
  if (contentKind !== "document") note("made-from-template");

  const cleanedBytes = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  return {
    bytes: cleanedBytes,
    extension: match.family.keepAs,
    family: match.name,
    kind: contentKind,
    notes,
  };
}

module.exports = {
  FAMILIES,
  MAX_FILE_BYTES,
  TemplateRefused,
  acceptedExtensions,
  checkAndCleanTemplate,
};
