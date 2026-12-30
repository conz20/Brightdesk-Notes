'use strict';

// Dated copies of every notebook and its files, kept beside the notebooks on this computer. The newest ten stay.
const fs = require('node:fs/promises');
const path = require('node:path');
const { forEachProjectNoteAttachment, forEachProtectedNoteFile } = require('./notes-project-attachments');

const KEEP = 10;
const NAME = /^\d{4}-\d{2}-\d{2} \d{2}\.\d{2}\.\d{2}$/;

const two = value => String(value).padStart(2, '0');
const nameOf = date =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}.${two(date.getMinutes())}.${two(date.getSeconds())}`;

function createNotesBackups({ folder, getStore, now = () => new Date() }) {
  async function list() {
    const names = await fs.readdir(folder).catch(error => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    return names
      .filter(name => NAME.test(name))
      .sort()
      .reverse()
      .map(id => ({ id }));
  }

  const copyName = file => `${file.id}${/\.[a-z0-9]{1,10}$/i.exec(file.fileName)?.[0].toLowerCase() || ''}`;

  // One backup is written at a time, so two asked for together never share a half-made folder.
  let last = Promise.resolve();
  const inTurn = work => {
    const result = last.then(work);
    last = result.catch(() => {});
    return result;
  };

  // A name is a whole second. When that second already has a backup, the next free second is used.
  async function freeName() {
    const taken = new Set((await list()).map(item => item.id));
    const time = new Date(now());
    while (taken.has(nameOf(time))) time.setSeconds(time.getSeconds() + 1);
    return nameOf(time);
  }

  async function write(project) {
    const id = await freeName();
    const part = path.join(folder, `${id}.part`);
    const files = path.join(part, 'files');
    await fs.rm(part, { recursive: true, force: true });
    await fs.mkdir(files, { recursive: true, mode: 0o700 });
    const open = [];
    const locked = [];
    forEachProjectNoteAttachment(project, file => open.push(file));
    forEachProtectedNoteFile(project, (file, protection) => locked.push([file, protection]));
    let missing = 0;
    // A file that is already gone must not stop the backup of everything else.
    const keep = async (file, read) => {
      try {
        await fs.writeFile(path.join(files, copyName(file)), await read(), {
          mode: 0o600
        });
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        missing++;
      }
    };
    for (const file of open) await keep(file, async () => fs.readFile(await getStore().resolvePath(file)));
    for (const [file, protection] of locked) await keep(file, async () => Buffer.from(await getStore().exportSealed(file, protection), 'base64'));
    await fs.writeFile(path.join(part, 'notebooks.json'), JSON.stringify(project.docs.notes), { mode: 0o600 });
    // The backup gets its real name only when it is complete.
    await fs.rename(part, path.join(folder, id));
    for (const old of (await list()).slice(KEEP)) await fs.rm(path.join(folder, old.id), { recursive: true, force: true });
    return { id, missing };
  }

  const make = project => inTurn(() => write(project));

  const daily = project =>
    inTurn(async () => {
      const [newest] = await list();
      return newest?.id.startsWith(nameOf(now()).slice(0, 10)) ? null : write(project);
    });

  // beforeFiles() runs when the backup is read and before any file here is replaced.
  async function open(id, beforeFiles = async () => {}) {
    if (!NAME.test(String(id)) || !(await list()).some(item => item.id === id)) throw new Error('That backup could not be found.');
    const place = path.join(folder, id);
    const notes = JSON.parse(await fs.readFile(path.join(place, 'notebooks.json'), 'utf8'));
    // The files are set aside in case the backup of now pushes this one out.
    const aside = path.join(folder, `${id}.open`);
    await fs.rm(aside, { recursive: true, force: true });
    await fs.cp(path.join(place, 'files'), aside, { recursive: true });
    try {
      await beforeFiles();
      for (const name of await fs.readdir(aside)) await getStore().putBack(name, await fs.readFile(path.join(aside, name)));
    } finally {
      await fs.rm(aside, { recursive: true, force: true });
    }
    return notes;
  }

  return Object.freeze({ list, make, daily, open });
}

module.exports = { createNotesBackups };
