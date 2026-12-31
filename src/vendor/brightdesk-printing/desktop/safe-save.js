'use strict';

// A save writes a new file beside the old one, flushes it to the disk and only then gives it the
// old file's name, so a save that stops part way leaves the last saved file whole (Brightdesk OF-005).
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

async function writeFileSafely(filePath, contents, io = fs) {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) throw new Error('A file can only be saved to a full path.');
  const data = typeof contents === 'string' ? Buffer.from(contents, 'utf8') : contents;
  if (!Buffer.isBuffer(data) && !(data instanceof Uint8Array)) throw new Error('Only text or bytes can be saved.');
  const partial = path.join(path.dirname(filePath), `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.part`);
  let handle;
  try {
    handle = await io.open(partial, 'wx', 0o666);
    let offset = 0;
    while (offset < data.length) {
      const { bytesWritten } = await handle.write(data, offset, data.length - offset, null);
      if (!bytesWritten) throw new Error('The file could not be written completely.');
      offset += bytesWritten;
    }
    await handle.sync();
    await handle.close();
    handle = null;
    await io.rename(partial, filePath);
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    await io.rm(partial, { force: true }).catch(() => {});
    throw error;
  }
  // Make the new name itself last. Not every system can open a folder for this, and the file is
  // already complete, so a failure here is not a failed save.
  let folder;
  try {
    folder = await io.open(path.dirname(filePath), 'r');
    await folder.sync();
  } catch {
    // Windows cannot flush a folder; the rename is already done.
  } finally {
    if (folder) await folder.close().catch(() => {});
  }
}

module.exports = { writeFileSafely };
