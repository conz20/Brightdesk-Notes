"use strict";

const fs = require("node:fs/promises");

// The language files that people can see on their computer are copies. The program only trusts the
// copy inside its own package. When the two differ, after an update or because a file was changed,
// the visible copy is replaced. The changed file itself is never used.
async function keepOfficialLanguageCopy(target, officialBytes) {
  let existing = null;
  try {
    existing = await fs.readFile(target);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (existing?.equals(officialBytes)) return "unchanged";
  const temporary = `${target}.${process.pid}.tmp`;
  await fs.writeFile(temporary, officialBytes);
  // Windows does not replace a read-only file.
  if (existing) await fs.chmod(target, 0o644);
  await fs.rename(temporary, target);
  return existing ? "replaced" : "created";
}

module.exports = { keepOfficialLanguageCopy };
