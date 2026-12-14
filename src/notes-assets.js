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
    if (imagesOnly || type.startsWith('image/')) {
      const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const detected = detectImageMime(bytes);
      if (imagesOnly && !detected) throw new Error('Use a PNG, JPEG, GIF or WebP image. SVG and other image formats are not accepted.');
      if (type.startsWith('image/') && !detected) {
        if (imagesOnly) throw new Error('Use a PNG, JPEG, GIF or WebP image. SVG and other image formats are not accepted.');
        type = 'application/octet-stream';
      } else if (detected && type !== 'application/octet-stream' && type !== detected) {
        throw new Error('The image file type does not match its contents.');
      } else if (imagesOnly || detected) {
        type = detected;
      }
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

  const MAX_PROJECT_ASSET_BYTES = 25 * 1024 * 1024;
  function bytesToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
    }
    return root.btoa(binary);
  }
  function base64ToBytes(value) {
    const encoded = String(value || '');
    if (!encoded || encoded.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
      throw new Error('The project contains an invalid attachment encoding.');
    }
    const binary = root.atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  }
  async function exportAll() {
    const db = await openDatabase();
    const records = await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('Could not read Notes attachments for project export.'));
    });
    const totalBytes = records.reduce((sum, record) => {
      if (!record.blob || typeof record.blob.arrayBuffer !== 'function' || !Number.isFinite(record.blob.size)) {
        throw new Error('A locally stored Notes attachment could not be read. Resolve it before saving the project.');
      }
      return sum + Number(record.blob.size);
    }, 0);
    if (totalBytes > MAX_PROJECT_ASSET_BYTES) {
      throw new Error('Notes attachments exceed the 25 MB project-file limit. Remove some attachments before saving the project.');
    }
    const exported = [];
    for (const record of records) {
      const bytes = new Uint8Array(await record.blob.arrayBuffer());
      if (bytes.length !== record.blob.size || bytes.length !== record.size) {
        throw new Error('A locally stored Notes attachment has inconsistent file data. Resolve it before saving the project.');
      }
      exported.push({
        id: record.id, pageId: record.pageId, name: record.name,
        type: record.type, size: bytes.length,
        createdAt: record.createdAt, dataBase64: bytesToBase64(bytes)
      });
    }
    return exported;
  }
  async function importAll(entries, options = {}) {
    if (!Array.isArray(entries)) throw new Error('The project attachment list is invalid.');
    const replaceExisting = options.replace === true;
    if (entries.length > 1000) throw new Error('The project contains too many Notes attachments.');
    const records = [];
    let totalBytes = 0;
    const ids = new Set();
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object' ||
          !/^note-asset-[a-z0-9-]{8,80}$/i.test(String(entry.id || '')) ||
          typeof entry.pageId !== 'string' || !entry.pageId.trim() || entry.pageId.length > 180 ||
          !Number.isInteger(entry.size) || entry.size < 1 || entry.size > MAX_ATTACHMENT_BYTES ||
          typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 180 ||
          typeof entry.type !== 'string' || entry.type.length > 128 || !/^[a-z0-9_.+-]+\/[a-z0-9_.+-]+$/i.test(entry.type)) {
        throw new Error('The project contains invalid Notes attachment metadata.');
      }
      if (ids.has(entry.id)) throw new Error('The project contains duplicate Notes attachment IDs.');
      ids.add(entry.id);
      const bytes = base64ToBytes(entry.dataBase64);
      if (bytes.length !== entry.size) throw new Error('A Notes attachment has an incorrect file size.');
      totalBytes += bytes.length;
      if (totalBytes > MAX_PROJECT_ASSET_BYTES) throw new Error('Notes attachments exceed the 25 MB project-file limit.');
      const name = cleanAttachmentName(entry.name);
      const type = entry.type.split(';')[0].trim().toLowerCase() || 'application/octet-stream';
      const blob = new root.Blob([bytes], { type });
      records.push({
        id: entry.id, pageId: entry.pageId, name, type,
        size: bytes.length, createdAt: String(entry.createdAt || new Date().toISOString()), blob
      });
    }
    if (!records.length && !replaceExisting) return 0;
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      if (replaceExisting) store.clear();
      for (const record of records) store.put(record);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Could not restore Notes attachments from the project.'));
      transaction.onabort = () => reject(transaction.error || new Error('Restoring Notes attachments was cancelled.'));
    });
    if (replaceExisting) {
      revokeObjectUrls();
    } else {
      for (const record of records) {
        const oldUrl = objectUrls.get(record.id);
        if (oldUrl) root.URL.revokeObjectURL(oldUrl);
        objectUrls.delete(record.id);
      }
    }
    return records.length;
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

  async function pruneUnreferenced(referencedAssetIds) {
    if (!Array.isArray(referencedAssetIds) && !(referencedAssetIds instanceof Set)) {
      throw new Error('A list of attachment references is required for cleanup.');
    }
    const keep = new Set([...referencedAssetIds].filter(id => typeof id === 'string'));
    const db = await openDatabase();
    const records = await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('Could not inspect local Notes attachments.'));
    });
    let deleted = 0;
    for (const record of records) {
      if (!keep.has(record.id) && await deleteAttachment(record.id)) deleted += 1;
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
    MAX_ATTACHMENT_BYTES, MAX_IMAGE_BYTES, MAX_PROJECT_ASSET_BYTES, detectImageMime, cleanAttachmentName,
    validateAttachmentFile, addAttachment, getAttachment, listPageAttachments,
    getObjectUrl, hydrate, revokeObjectUrls, deleteAttachment, deletePageAttachments,
    exportAll, importAll, pruneUnreferenced
  };
});
