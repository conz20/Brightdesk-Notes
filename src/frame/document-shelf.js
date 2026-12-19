// Keeps the documents a person has put aside, so New and Open never lose the one that was open. Everything stays on this computer.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDocumentShelf = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const LIMIT = 50;

  // `store` has all(), put(item) and remove(id). The window uses the browser's own database, and the tests use a plain list.
  function createShelf({ store, now = () => new Date(), newId = () => crypto.randomUUID() }) {
    const newestFirst = async () => (await store.all()).sort((one, two) => two.at.localeCompare(one.at));
    return Object.freeze({
      async list() {
        return (await newestFirst()).map(({ id, name, at }) => ({
          id,
          name,
          at
        }));
      },
      async add(name, data) {
        await store.put({
          id: newId(),
          name: String(name).trim() || 'Untitled',
          at: now().toISOString(),
          data
        });
        const extra = (await newestFirst()).slice(LIMIT);
        for (const { id } of extra) await store.remove(id);
      },
      async read(id) {
        const item = (await store.all()).find(entry => entry.id === id);
        if (!item) throw new Error('This document is no longer in the list.');
        return item.data;
      },
      remove: id => store.remove(id)
    });
  }

  function openStore(name) {
    const ready = new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('documents', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const run = async (mode, action) => {
      const database = await ready;
      return new Promise((resolve, reject) => {
        const work = database.transaction('documents', mode, {
          durability: 'strict'
        });
        const request = action(work.objectStore('documents'));
        work.oncomplete = () => resolve(request.result);
        work.onerror = () => reject(work.error);
        work.onabort = () => reject(work.error);
      });
    };
    return {
      all: () => run('readonly', documents => documents.getAll()),
      put: item => run('readwrite', documents => documents.put(item)),
      remove: id => run('readwrite', documents => documents.delete(id))
    };
  }

  return Object.freeze({ LIMIT, createShelf, openStore });
});
