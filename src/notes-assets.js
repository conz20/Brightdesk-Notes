'use strict';
(function(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesAssets = api;
})(typeof window !== 'undefined' ? window : globalThis, function(root) {
  const DATABASE_NAME = 'brightdesk-notes-assets-v1';
  const STORE_NAME = 'assets';
  const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
  const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
  const objectUrls = new Map();
  let databasePromise;

  function detectImageMime(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || []);
    const starts = values => values.every((value, index) => bytes[index] === value);
    if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
    if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
    const header = String.fromCharCode(...bytes.slice(0, 6));
    if (header === 'GIF87a' || header === 'GIF89a') return 'image/gif';
    if (bytes.length >= 12 &&
        String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
        String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
    return null;
  }

  function cleanAttachmentName(value) {
    const cleaned = String(value || 'Attachment')
      .replace(/[\\/\u0000-\u001f\u007f]/g, '_')
      .replace(/^\.+/, '')
      .trim()
      .slice(0, 180);
    return cleaned || 'Attachment';
  }

  async function validateAttachmentFile(file, options = {}) {
    if (!file || typeof file.slice !== 'function' || !Number.isFinite(Number(file.size))) {
      throw new Error('Choose a valid file to attach.');
    }
    const imagesOnly = options.imagesOnly === true;
    const size = Number(file.size);
    const limit = imagesOnly ? MAX_IMAGE_BYTES : MAX_ATTACHMENT_BYTES;
    if (size <= 0) throw new Error('The selected file is empty.');
    if (size > limit) throw new Error(`Files must be no larger than ${Math.round(limit / 1024 / 1024)} MB.`);
    let type = String(file.type || '').split(';')[0].trim().toLowerCase() || 'application/octet-stream';
    if (imagesOnly) {
      const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const detected = detectImageMime(bytes);
      if (!detected) throw new Error('Use a PNG, JPEG, GIF or WebP image. SVG and other image formats are not accepted.');
      if (type !== 'application/octet-stream' && type !== detected) {
        throw new Error('The image file type does not match its contents.');
      }
      type = detected;
    }
    return { name: cleanAttachmentName(file.name), type, size };
  }

  function openDatabase() {
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      if (!root.indexedDB) {
        reject(new Error('Local attachment storage is not available in this environment.'));
        databasePromise = null;
        return;
      }
      const request = root.indexedDB.open(DATABASE_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('pageId', 'pageId', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => { databasePromise = null; reject(request.error || new Error('Could not open local attachment storage.')); };
      request.onblocked = () => { databasePromise = null; reject(new Error('Local attachment storage is busy in another window.')); };
    });
    return databasePromise;
  }

  function makeAssetId() {
    const cryptoApi = root.crypto;
    if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return `note-asset-${cryptoApi.randomUUID()}`;
    return `note-asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
  }

  function publicMetadata(record) {
    return { id: record.id, pageId: record.pageId, name: record.name, type: record.type, size: record.size, createdAt: record.createdAt };
  }

  async function addAttachment(pageId, file, options = {}) {
    const owner = String(pageId || '').trim();
    if (!owner) throw new Error('A Notes page is required for this attachment.');
    const metadata = await validateAttachmentFile(file, options);
    const record = { id: makeAssetId(), pageId: owner, ...metadata, createdAt: new Date().toISOString(), blob: file };
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).add(record);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Could not save this attachment.'));
      transaction.onabort = () => reject(transaction.error || new Error('Saving this attachment was cancelled.'));
    });
    return publicMetadata(record);
  }

  async function getAttachment(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(String(id || ''));
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Could not read this attachment.'));
    });
  }

  async function listPageAttachments(pageId) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).index('pageId').getAll(String(pageId || ''));
      request.onsuccess = () => resolve((request.result || []).map(publicMetadata).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      request.onerror = () => reject(request.error || new Error('Could not list page attachments.'));
    });
  }

  async function getObjectUrl(id, pageId) {
    const key = String(id || '');
    const record = await getAttachment(key);
    if (!record || (pageId && record.pageId !== pageId) || !record.blob) return null;
    if (objectUrls.has(key)) return objectUrls.get(key);
    const url = root.URL.createObjectURL(record.blob);
    objectUrls.set(key, url);
    return url;
  }

  async function hydrate(container, pageId) {
    if (!container) return;
    const elements = [...container.querySelectorAll('[data-note-asset-id]')];
    for (const element of elements) {
      const id = element.getAttribute('data-note-asset-id');
      if (!/^note-asset-[a-z0-9-]{8,80}$/i.test(id || '')) continue;
      const record = await getAttachment(id);
      if (!record || record.pageId !== pageId || !record.blob) continue;
      const url = await getObjectUrl(id, pageId);
      if (!url || !container.contains(element)) continue;
      if (element.tagName === 'IMG' && record.type.startsWith('image/')) {
        element.src = url;
        element.alt = element.getAttribute('alt') || record.name;
      } else if (element.tagName === 'A') {
        element.href = url;
        element.download = record.name;
        element.rel = 'noopener';
      }
    }
  }

  function revokeObjectUrls() {
    for (const url of objectUrls.values()) root.URL.revokeObjectURL(url);
    objectUrls.clear();
  }

  async function deletePageAttachments(pageId) {
    const records = await listPageAttachments(pageId);
    let deleted = 0;
    for (const record of records) {
      if (await deleteAttachment(record.id, pageId)) deleted += 1;
    }
    return deleted;
  }

  async function deleteAttachment(id, pageId) {
    const record = await getAttachment(id);
    if (!record || (pageId && record.pageId !== pageId)) return false;
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(record.id);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Could not remove this attachment.'));
      transaction.onabort = () => reject(transaction.error || new Error('Removing this attachment was cancelled.'));
    });
    const url = objectUrls.get(record.id);
    if (url) root.URL.revokeObjectURL(url);
    objectUrls.delete(record.id);
    return true;
  }

  return {
    MAX_ATTACHMENT_BYTES, MAX_IMAGE_BYTES, detectImageMime, cleanAttachmentName,
    validateAttachmentFile, addAttachment, getAttachment, listPageAttachments,
    getObjectUrl, hydrate, revokeObjectUrls, deleteAttachment, deletePageAttachments
  };
});
