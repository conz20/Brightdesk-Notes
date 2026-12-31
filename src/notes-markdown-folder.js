'use strict';

// Reads a folder of Markdown notes, such as an Obsidian vault. The folder is only read, never changed.
const fs = require('node:fs/promises');
const path = require('node:path');

const NOTE = /\.(?:md|markdown)$/i;
const FILE = /\.(?:png|jpe?g|gif|webp|pdf|mp3|wav|m4a|ogg|webm|mp4|txt|csv|json|docx|xlsx|pptx)$/i;
const EMBED = /!\[\[([^\]\n|#]+)|!\[[^\]\n]*\]\((?!\w+:)<?([^)>\n]+?)>?(?:\s+"[^"\n]*")?\)/g;
const LIMITS = {
  notes: 5000,
  entries: 50_000,
  depth: 20,
  noteBytes: 5 * 1024 * 1024,
  allBytes: 200 * 1024 * 1024,
  filesOnPage: 20
};

const plain = name => name.normalize('NFC').toLowerCase();

// Links on the disk and hidden folders are left out, so nothing outside the chosen folder is ever read.
async function listFolder(root, limits) {
  const notes = [];
  const files = [];
  let seen = 0;
  async function walk(folder, depth) {
    if (depth > limits.depth) throw new Error('The folder has too many folders inside each other.');
    const entries = await fs.readdir(folder, { withFileTypes: true });
    entries.sort((one, two) => one.name.localeCompare(two.name, undefined, { numeric: true }));
    for (const entry of entries) {
      if (++seen > limits.entries) throw new Error('The folder has too many files.');
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) await walk(full, depth + 1);
      else if (entry.isFile() && NOTE.test(entry.name)) notes.push(full);
      else if (entry.isFile() && FILE.test(entry.name)) files.push(full);
    }
  }
  await walk(root, 0);
  if (notes.length > limits.notes) throw new Error('The folder has more than 5,000 notes. Choose a folder inside it.');
  return { notes, files };
}

function fileFinder(root, files) {
  const byPath = new Map();
  const byName = new Map();
  for (const file of files) {
    byPath.set(plain(path.relative(root, file).split(path.sep).join('/')), file);
    const name = plain(path.basename(file));
    if (!byName.has(name)) byName.set(name, file);
  }
  return (target, from) => {
    let wanted = target.trim();
    try {
      wanted = decodeURIComponent(wanted);
    } catch {
      // A name with a percent sign is used as it is.
    }
    wanted = plain(wanted.replaceAll('\\', '/'));
    const beside = path.posix.normalize(path.posix.join(plain(from), wanted));
    return byPath.get(beside) || byPath.get(path.posix.normalize(wanted)) || byName.get(path.posix.basename(wanted)) || null;
  };
}

async function readMarkdownFolder(root, { store, limits = LIMITS }) {
  const { notes, files } = await listFolder(root, limits);
  if (!notes.length) throw new Error('There are no Markdown notes in this folder.');
  const find = fileFinder(root, files);
  const added = [];
  let bytes = 0;
  let missed = 0;
  try {
    const pages = [];
    for (const note of notes) {
      const { size } = await fs.stat(note);
      bytes += size;
      if (size > limits.noteBytes || bytes > limits.allBytes) throw new Error(`The notes are too large to bring in: ${path.basename(note)}`);
      const text = new TextDecoder().decode(await fs.readFile(note));
      const relative = path.relative(root, note).split(path.sep).join('/');
      const folder = path.posix.dirname(relative);
      const attachments = new Map();
      const names = {};
      for (const [, wiki, link] of text.matchAll(EMBED)) {
        const target = (wiki || link).trim();
        const file = find(target, folder);
        if (!file || Object.hasOwn(names, target)) continue;
        if (!attachments.has(file)) {
          if (attachments.size >= limits.filesOnPage) {
            missed++;
            continue;
          }
          try {
            const kept = await store.addFile(file);
            added.push(kept);
            attachments.set(file, kept);
          } catch (error) {
            // One file that is too large does not stop the notes from coming in.
            console.warn('A file in the folder was left out.', error);
            missed++;
            continue;
          }
        }
        names[target] = attachments.get(file).id;
      }
      pages.push({
        path: relative,
        folder: folder === '.' ? '' : folder,
        title: path.basename(note).replace(NOTE, ''),
        text,
        attachments: [...attachments.values()],
        names
      });
    }
    return { name: path.basename(root), pages, missed };
  } catch (error) {
    await Promise.allSettled(added.map(file => store.removeFile(file)));
    throw error;
  }
}

module.exports = { readMarkdownFolder, LIMITS };
