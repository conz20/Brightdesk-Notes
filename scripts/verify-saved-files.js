"use strict";

// Says what a product's saved files hold, for the message shown when an installer check cannot find the work it made.
// It tells "the work is gone from the disk" apart from "the work is on the disk but the window did not load it".

const fs = require("node:fs");
const path = require("node:path");

// Chromium keeps local storage here, in the LevelDB format. The newest entries are in the .log file and the older
// ones in .ldb files, whose blocks are usually compressed. Both are taken apart, so text in them can be found.
const STORE = path.join("Local Storage", "leveldb");
const LOG_BLOCK = 32768;
const FOOTER = 48;
const TABLE_MARK = "57fb808b247547db";

function number(data, at) {
  let value = 0;
  for (let shift = 0; shift < 35; shift += 7) {
    const byte = data[at++];
    if (byte === undefined) throw new Error("a number is cut off");
    value += (byte & 127) * 2 ** shift;
    if (byte < 128) return [value, at];
  }
  throw new Error("a number is too long");
}

// The Snappy format: https://github.com/google/snappy/blob/main/format_description.txt
function unpack(data) {
  let [size, at] = number(data, 0);
  const out = Buffer.alloc(size);
  let end = 0;
  while (at < data.length) {
    const tag = data[at++];
    const kind = tag & 3;
    if (kind === 0) {
      let length = tag >> 2;
      if (length >= 60) {
        const bytes = length - 59;
        length = data.readUIntLE(at, bytes);
        at += bytes;
      }
      length += 1;
      data.copy(out, end, at, at + length);
      at += length;
      end += length;
      continue;
    }
    let length = (tag >> 2) + 1;
    let back;
    if (kind === 1) {
      length = ((tag >> 2) & 7) + 4;
      back = ((tag >> 5) << 8) | data[at++];
    } else {
      const bytes = kind === 2 ? 2 : 4;
      back = data.readUIntLE(at, bytes);
      at += bytes;
    }
    if (!back || back > end) throw new Error("a block is damaged");
    for (; length; length -= 1, end += 1) out[end] = out[end - back];
  }
  if (end !== size) throw new Error("a block is cut off");
  return out;
}

function block(data, start, size) {
  const kind = data[start + size];
  const body = data.subarray(start, start + size);
  if (kind === 0) return body;
  if (kind === 1) return unpack(body);
  throw new Error(`a block has the unknown kind ${kind}`);
}

// Every block of entries in an .ldb file, unpacked.
function tableBlocks(data) {
  if (data.length < FOOTER || data.subarray(-8).toString("hex") !== TABLE_MARK)
    throw new Error("it is not a whole table");
  let at = data.length - FOOTER;
  let start;
  let size;
  for (let skip = 0; skip < 2; skip += 1) [, at] = number(data, at);
  [start, at] = number(data, at);
  [size] = number(data, at);
  const index = block(data, start, size);
  const end = index.length - 4 - 4 * index.readUInt32LE(index.length - 4);
  const blocks = [];
  for (at = 0; at < end;) {
    let own;
    let length;
    [, at] = number(index, at);
    [own, at] = number(index, at);
    [length, at] = number(index, at);
    at += own;
    const [from, next] = number(index, at);
    blocks.push(block(data, from, number(index, next)[0]));
    at += length;
  }
  return blocks;
}

// What was written to a .log file, without the headers that can fall in the middle of a word.
function logText(data) {
  const parts = [];
  for (let from = 0; from < data.length; from += LOG_BLOCK) {
    const page = data.subarray(from, from + LOG_BLOCK);
    for (let at = 0; at + 7 <= page.length;) {
      const length = page.readUInt16LE(at + 4);
      if (!page[at + 6]) break;
      parts.push(page.subarray(at + 7, at + 7 + length));
      at += 7 + length;
    }
  }
  return [Buffer.concat(parts)];
}

function read(name, data) {
  if (name.endsWith(".ldb")) return tableBlocks(data);
  if (name.endsWith(".log")) return logText(data);
  return [data];
}

function savedFiles(profile, text) {
  const folder = path.join(profile, STORE);
  let names;
  try {
    names = fs.readdirSync(folder).sort();
  } catch (error) {
    return [`${folder} could not be read: ${error.code || error.message}`];
  }
  if (!names.length) return [`${folder} is empty`];
  const forms = [Buffer.from(text, "latin1"), Buffer.from(text, "utf16le")];
  return names.map((name) => {
    try {
      const file = path.join(folder, name);
      const data = fs.readFileSync(file);
      const changed = fs.statSync(file).mtime.toISOString();
      let work;
      try {
        const has = (part) => forms.some((form) => part.includes(form));
        const seen = has(data) || read(name, data).some(has);
        work = `work ${seen ? "seen" : "not seen"}`;
      } catch (error) {
        work = `its entries could not be read (${error.message})`;
      }
      return `${name}: ${data.length} bytes, changed ${changed}, ${work}`;
    } catch (error) {
      return `${name}: could not be read (${error.code || error.message})`;
    }
  });
}

module.exports = { savedFiles };
