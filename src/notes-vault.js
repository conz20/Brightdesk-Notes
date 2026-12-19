'use strict';

// Password protection for sections. The keys live only in this process and only while a section is open.
// Every section has its own random key. The password opens that key, so a new password leaves the pages alone.
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const VERSION = 1;
const COST = 2 ** 17;
const HIGHEST_COST = 2 ** 20;
const FILE_MARK = Buffer.from('BDNOTES1');
const DAMAGED = 'The protected section is damaged and could not be opened.';
const LOCKED = 'This section is locked. Type its password first.';

const pack = bytes => bytes.toString('base64');

function unpack(text, length) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) throw new Error(DAMAGED);
  const bytes = Buffer.from(text, 'base64');
  if (length !== undefined && bytes.length !== length) throw new Error(DAMAGED);
  return bytes;
}

function close(key, bytes, about) {
  const start = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, start);
  cipher.setAAD(Buffer.from(about));
  const data = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return { start, tag: cipher.getAuthTag(), data };
}

function open(key, { start, tag, data }, about) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, start, {
    authTagLength: 16
  });
  decipher.setAAD(Buffer.from(about));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

const asText = ({ start, tag, data }) => ({
  start: pack(start),
  tag: pack(tag),
  data: pack(data)
});
const fromText = value => ({
  start: unpack(value?.start, 12),
  tag: unpack(value?.tag, 16),
  data: unpack(value?.data)
});

function createNotesVault({ cost = COST } = {}) {
  const keys = new Map();

  function check(protection) {
    const secret = protection?.secret;
    const soundCost = Number.isInteger(secret?.cost) && secret.cost >= 2 ** 14 && secret.cost <= HIGHEST_COST && (secret.cost & (secret.cost - 1)) === 0;
    if (protection?.version !== VERSION || !soundCost || !/^[0-9a-f]{32}$/.test(protection.keyId || '')) throw new Error(DAMAGED);
    return protection;
  }

  function passwordKey(password, salt, work) {
    return scrypt(String(password).normalize('NFKC'), salt, 32, {
      N: work,
      r: 8,
      p: 1,
      maxmem: 256 * work * 8
    });
  }

  async function wrap(key, keyId, password) {
    if (typeof password !== 'string' || !password) throw new Error('Type a password.');
    const salt = crypto.randomBytes(16);
    return {
      cost,
      salt: pack(salt),
      ...asText(close(await passwordKey(password, salt, cost), key, `key:${keyId}`))
    };
  }

  function keyFor(keyId) {
    const key = keys.get(keyId);
    if (!key) throw new Error(LOCKED);
    return key;
  }

  async function protect(password) {
    const key = crypto.randomBytes(32);
    const keyId = crypto.randomBytes(16).toString('hex');
    const secret = await wrap(key, keyId, password);
    keys.set(keyId, key);
    return {
      version: VERSION,
      keyId,
      pageId: crypto.randomUUID(),
      secret,
      files: []
    };
  }

  function seal(protection, text) {
    check(protection);
    return {
      ...protection,
      body: asText(close(keyFor(protection.keyId), Buffer.from(text, 'utf8'), `pages:${protection.keyId}`))
    };
  }

  async function unlock(protection, password) {
    const { keyId, secret, body } = check(protection);
    const wrapped = fromText(secret);
    const pages = fromText(body);
    const asked = await passwordKey(password, unpack(secret.salt, 16), secret.cost);
    let key;
    try {
      key = open(asked, wrapped, `key:${keyId}`);
    } catch {
      throw new Error('That is not the right password.');
    }
    let text;
    try {
      text = open(key, pages, `pages:${keyId}`).toString('utf8');
    } catch {
      throw new Error(DAMAGED);
    }
    keys.set(keyId, key);
    return text;
  }

  async function changePassword(protection, password) {
    const { keyId } = check(protection);
    return {
      ...protection,
      secret: await wrap(keyFor(keyId), keyId, password)
    };
  }

  const isSealed = bytes => bytes.length >= 52 && bytes.subarray(0, 8).equals(FILE_MARK);

  function sealBytes(protection, bytes) {
    const { keyId } = check(protection);
    const { start, tag, data } = close(keyFor(keyId), bytes, `file:${keyId}`);
    return Buffer.concat([FILE_MARK, Buffer.from(keyId, 'hex'), start, tag, data]);
  }

  // Files outside protected sections pass through unchanged.
  function openBytes(bytes) {
    if (!isSealed(bytes)) return bytes;
    const keyId = bytes.subarray(8, 24).toString('hex');
    const key = keyFor(keyId);
    try {
      return open(
        key,
        {
          start: bytes.subarray(24, 36),
          tag: bytes.subarray(36, 52),
          data: bytes.subarray(52)
        },
        `file:${keyId}`
      );
    } catch {
      throw new Error(DAMAGED);
    }
  }

  function lock(protection) {
    keys.get(protection?.keyId)?.fill(0);
    keys.delete(protection?.keyId);
  }

  return Object.freeze({
    protect,
    seal,
    unlock,
    changePassword,
    isSealed,
    sealBytes,
    openBytes,
    lock,
    lockAll: () => [...keys.keys()].forEach(keyId => lock({ keyId })),
    isOpen: protection => keys.has(protection?.keyId)
  });
}

module.exports = { createNotesVault };
