"use strict";

/*
 * The templates someone imports into a Brightdesk product. They are the person's own data, kept in the
 * product's user-data folder, apart from the built-in templates and the installed program, so updates never
 * replace them and uninstalling leaves them in place. Everything works offline once a template is imported.
 *
 *   <user data>/Templates/Imported/<id>/template.<docx|xlsx|pptx>   the cleaned copy
 *   <user data>/Templates/Imported/<id>/template.json               name, origin, checks and notes
 *   <user data>/Templates/Quarantine/<id>/                          files that were refused, never opened
 */

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const {
  checkAndCleanTemplate,
  TemplateRefused,
  MAX_FILE_BYTES,
} = require("./template-import-safety");
const { scanFile } = require("./template-virus-scan");

const ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_NAME = 120;

function cleanName(value, fallback) {
  const name = String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME);
  return name || fallback;
}

function nameFromFile(fileName) {
  return cleanName(
    path
      .basename(fileName)
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " "),
    "Imported template",
  );
}

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

function createTemplateLibrary({
  root,
  families,
  scan = scanFile,
  now = () => new Date(),
}) {
  if (!root || !path.isAbsolute(root))
    throw new TypeError("The template library needs an absolute folder.");
  const imported = path.join(root, "Imported");
  const quarantine = path.join(root, "Quarantine");
  const staging = path.join(root, ".staging");

  async function quarantineFile(bytes, fileName, reason, message) {
    const id = crypto.randomUUID();
    const folder = path.join(quarantine, id);
    await fs.mkdir(folder, { recursive: true });
    // The refused file is kept without its extension, so nothing can open it by double-clicking.
    await fs.writeFile(path.join(folder, "refused-file"), bytes, {
      mode: 0o600,
    });
    await fs.writeFile(
      path.join(folder, "why.json"),
      JSON.stringify(
        {
          fileName: path.basename(fileName),
          reason,
          message,
          at: now().toISOString(),
        },
        null,
        2,
      ),
    );
    return id;
  }

  /**
   * Imports one file. Returns { ok: true, template } or { ok: false, reason, message, quarantined }.
   */
  async function importFile(filePath, options = {}) {
    const stat = await fs.stat(filePath);
    if (!stat.isFile())
      return {
        ok: false,
        reason: "not-a-file",
        message: "Choose a file to import.",
      };
    if (stat.size > MAX_FILE_BYTES)
      return {
        ok: false,
        reason: "too-large",
        message: "The file is over the 50 MB limit.",
      };
    const bytes = await fs.readFile(filePath);
    const fileName = path.basename(filePath);
    const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");

    let cleaned;
    try {
      cleaned = await checkAndCleanTemplate(bytes, fileName, families);
    } catch (error) {
      if (!(error instanceof TemplateRefused)) throw error;
      // Wrong kind of file or empty: nothing harmful was found, so the file is simply not taken.
      if (["wrong-type", "empty", "too-large"].includes(error.reason))
        return { ok: false, reason: error.reason, message: error.message };
      const quarantined = await quarantineFile(
        bytes,
        fileName,
        error.reason,
        error.message,
      );
      return {
        ok: false,
        reason: error.reason,
        message: error.message,
        quarantined,
      };
    }

    // The computer's own virus scanner checks the original file, where one is available.
    await fs.mkdir(staging, { recursive: true });
    const id = crypto.randomUUID();
    const work = path.join(staging, id);
    await fs.mkdir(work, { recursive: true });
    try {
      const original = path.join(
        work,
        `original.${fileName.split(".").pop().toLowerCase()}`,
      );
      await fs.writeFile(original, bytes, { mode: 0o600 });
      const scanned = await scan(original);
      await fs.rm(original, { force: true });
      if (scanned.status === "found") {
        const message = `${scanned.scanner} found something harmful in this file, so it was not imported.`;
        const quarantined = await quarantineFile(
          bytes,
          fileName,
          "virus-found",
          message,
        );
        return {
          ok: false,
          reason: "virus-found",
          message,
          quarantined,
          scan: scanned,
        };
      }

      const template = {
        schemaVersion: 1,
        id,
        name: cleanName(options.name, nameFromFile(fileName)),
        file: `template.${cleaned.extension}`,
        family: cleaned.family,
        originalFileName: fileName,
        originalKind: cleaned.kind,
        originalSha256: sha256,
        importedAt: now().toISOString(),
        checks: {
          structure: "passed",
          virusScan: scanned.status,
          scanner: scanned.scanner,
        },
        notes: cleaned.notes,
      };
      await fs.writeFile(path.join(work, template.file), cleaned.bytes);
      await fs.writeFile(
        path.join(work, "template.json"),
        JSON.stringify(template, null, 2),
      );
      // The template appears only once it is complete: the finished folder is moved into place in one step.
      await fs.mkdir(imported, { recursive: true });
      await fs.rename(work, path.join(imported, id));
      return { ok: true, template };
    } finally {
      await fs.rm(work, { recursive: true, force: true });
    }
  }

  async function list() {
    let ids = [];
    try {
      ids = await fs.readdir(imported);
    } catch {
      return [];
    }
    const found = [];
    for (const id of ids.filter((item) => ID.test(item))) {
      try {
        const info = JSON.parse(
          await fs.readFile(path.join(imported, id, "template.json"), "utf8"),
        );
        if (info.id !== id || !/^template\.(docx|xlsx|pptx)$/.test(info.file))
          continue;
        if (!(await exists(path.join(imported, id, info.file)))) continue;
        found.push(info);
      } catch {
        /* a damaged entry is skipped, never shown half-read */
      }
    }
    return found.sort((a, b) =>
      String(b.importedAt).localeCompare(String(a.importedAt)),
    );
  }

  async function find(id) {
    if (!ID.test(String(id)))
      throw new Error("This template could not be found.");
    const info = (await list()).find((item) => item.id === id);
    if (!info) throw new Error("This template could not be found.");
    return { info, file: path.join(imported, id, info.file) };
  }

  async function rename(id, name) {
    const { info } = await find(id);
    info.name = cleanName(name, info.name);
    const target = path.join(imported, id, "template.json");
    await fs.writeFile(`${target}.new`, JSON.stringify(info, null, 2));
    await fs.rename(`${target}.new`, target);
    return info;
  }

  async function remove(id) {
    await find(id);
    await fs.rm(path.join(imported, id), { recursive: true, force: true });
    return true;
  }

  return {
    root,
    importFile,
    list,
    find,
    rename,
    remove,
    folders: { imported, quarantine },
  };
}

module.exports = { createTemplateLibrary };
