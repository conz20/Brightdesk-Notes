import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalFamilyName, validateDownloadIndex } from './download-index.mjs';
import { createFontStore, fontError } from './font-store.mjs';
import { createSystemInstaller } from './system-installer.mjs';
import { listLanguages } from './writing-systems.mjs';

export { canonicalFamilyName, validateDownloadIndex } from './download-index.mjs';
export { createFontStore } from './font-store.mjs';
export { defaultStoreDir } from './store-location.mjs';
export { listLanguages, writingSystemNames } from './writing-systems.mjs';
export { createSystemInstaller } from './system-installer.mjs';
export { OFFICIAL_FONT_SOURCES, officialSourceFor } from './official-sources.mjs';

export const LIBRARY_CONTRACT = 'brightdesk-font-library';
export const LIBRARY_CONTRACT_VERSION = 1;
export const CATALOGUE_UPDATE_URL = 'https://raw.githubusercontent.com/conz20/Brightdesk-Fonts/main/catalogue/download-index.json';
const MAX_ONLINE_FACES = 40;
const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const readJson = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const sha256 = value => createHash('sha256').update(value).digest('hex');
const previewFile = ({ path: filePath, format, sha256: checksum, face }) => ({ path: filePath, format, sha256: checksum, face });
const unknownFont = () => fontError('that font family is not in the catalogue.', 'FONT_UNKNOWN');

/** Group operating-system records by name, joining repeated family records. */
function systemFamiliesByName(systemFonts) {
  const result = new Map();
  if (!systemFonts) return result;
  if (systemFonts.source !== 'system' || !Array.isArray(systemFonts.families)) {
    throw new TypeError('Brightdesk Fonts: systemFonts must be an operating-system font collection.');
  }
  for (const { familyName, faces } of systemFonts.families) {
    const key = canonicalFamilyName(familyName);
    if (!result.has(key)) result.set(key, { family: familyName, faces: [] });
    result.get(key).faces.push(...faces);
  }
  return result;
}

function catalogueEntry(font, distribution, status) {
  return {
    id: font.id, family: font.family, origin: 'catalogue', distribution, status,
    downloadBytes: status === 'download-required' ? font.files.reduce((sum, file) => sum + file.size, 0) : 0,
    version: font.version, category: font.category ?? 'Other', collections: font.collections ?? [], scripts: font.scripts,
    license: { spdxId: font.license.spdxId, url: font.license.licenseUrl, copyright: font.license.copyright, author: font.license.author },
    source: { name: font.source.name, url: font.source.url },
    alternative: null,
    files: font.files.map(previewFile),
    // So a copy already installed on the computer can be used before anything is loaded.
    ...(status === 'download-required' ? { fullNames: font.files.map(file => file.fullName) } : {})
  };
}

/**
 * The one entry point Brightdesk applications use for fonts. It joins bundled,
 * downloadable, downloaded and operating-system fonts in a single list while
 * keeping their origin and licence information apart.
 */
export function createFontLibrary({
  storeDir,
  packageRoot = PACKAGE_ROOT,
  catalogueUrl = CATALOGUE_UPDATE_URL,
  fetchImpl = globalThis.fetch,
  installer = createSystemInstaller(),
  store = createFontStore({ rootDir: storeDir, fetchImpl })
} = {}) {
  const packageFile = relative => path.join(packageRoot, ...relative.split('/'));
  let shipped;
  // Fonts used online without downloading them. They are forgotten when the product closes.
  const online = new Map();

  function loadShipped() {
    shipped ??= Promise.all([
      readJson(packageFile('catalogue/fonts.json')),
      readJson(packageFile('catalogue/font-details.json')),
      readJson(packageFile('catalogue/download-index.json')).then(validateDownloadIndex),
      readJson(packageFile('catalogue/system-only-fonts.json'))
    ]).then(([catalogue, details, index, reference]) => ({ catalogue, details, index, reference }));
    return shipped;
  }

  async function currentIndex() {
    const { index } = await loadShipped();
    const cached = await store.readCachedIndex();
    return cached && cached.catalogueVersion > index.catalogueVersion ? cached : index;
  }

  const bundledFont = async id => (await loadShipped()).catalogue.fonts.find(font => font.id === id);

  async function bundledBytes(file) {
    const bytes = await fs.readFile(packageFile(file.path));
    if (sha256(bytes) !== file.sha256) throw fontError('a bundled font file is damaged.', 'FONT_INTEGRITY');
    return bytes;
  }

  async function facePaths(id) {
    const font = await bundledFont(id);
    if (!font) return store.facePaths(id);
    const detail = (await loadShipped()).details.families.find(item => item.id === id);
    return Promise.all(font.files.map(async file => {
      await bundledBytes(file);
      const fullName = detail?.files.find(item => item.path === file.path)?.fullName || font.family;
      return { path: packageFile(file.path), format: file.format, faceId: file.face.id, fullName };
    }));
  }

  return {
    /**
     * The documented hand-off to Brightdesk-Type-Preview and the font picker.
     * Never uses the network and never contains a path on this computer.
     */
    async snapshot({ systemFonts = null } = {}) {
      const { catalogue, reference } = await loadShipped();
      const [index, downloaded] = await Promise.all([currentIndex(), store.list()]);
      const system = systemFamiliesByName(systemFonts);
      const downloadedById = new Map(downloaded.map(record => [record.id, record]));
      const families = new Map();

      const add = entry => {
        const key = canonicalFamilyName(entry.family);
        if (families.has(key)) return;
        const local = system.get(key);
        families.set(key, { ...entry, installedOnSystem: Boolean(local), systemFaces: local?.faces ?? [] });
      };

      for (const font of catalogue.fonts) add(catalogueEntry(font, 'bundled', 'ready'));
      // Downloads come before the index so they stay usable even if a later
      // catalogue changes or stops listing them.
      for (const record of downloadedById.values()) add(catalogueEntry(record, 'official-download', 'ready'));
      for (const family of index.families) {
        if (!downloadedById.has(family.id)) add(catalogueEntry(family, 'official-download', 'download-required'));
      }
      for (const item of reference.families) {
        add({
          id: item.id, family: item.family, origin: 'system-only', distribution: 'official-source-only',
          status: system.has(canonicalFamilyName(item.family)) ? 'ready' : 'get-from-publisher', downloadBytes: 0,
          version: null, category: item.category, collections: ['Microsoft Fonts'], scripts: [],
          license: { spdxId: null, url: item.licenseUrl, copyright: null, author: item.publisher },
          source: { name: item.publisher, url: item.officialUrl },
          alternative: item.alternative, files: []
        });
      }
      for (const [key, { family }] of system) {
        add({
          id: 'system-' + sha256(key).slice(0, 24), family, origin: 'system', distribution: 'system', status: 'ready', downloadBytes: 0,
          version: null, category: 'System Fonts', collections: ['System Fonts'], scripts: [],
          license: { spdxId: null, url: null, copyright: null, author: null }, source: null, alternative: null, files: []
        });
      }
      return {
        contract: LIBRARY_CONTRACT,
        contractVersion: LIBRARY_CONTRACT_VERSION,
        catalogueVersion: index.catalogueVersion,
        platform: systemFonts?.platform ?? null,
        languages: listLanguages(),
        families: [...families.values()].sort((a, b) => a.family.localeCompare(b.family, 'en', { sensitivity: 'base' }))
      };
    },

    /** Download a family into Brightdesk. This does not install it on the OS. */
    async download(id, options) {
      if (!(await bundledFont(id))) {
        const family = (await currentIndex()).families.find(item => item.id === id);
        if (!family) throw unknownFont();
        await store.download(family, options);
      }
      return { id, status: 'ready' };
    },

    remove: id => store.remove(id),

    /** Verified bytes for one face of a bundled or downloaded family. */
    async readFace(id, faceId) {
      const font = await bundledFont(id);
      if (!font) return store.readFace(id, faceId);
      const file = font.files.find(item => item.face.id === faceId);
      if (!file) throw unknownFont();
      return bundledBytes(file);
    },

    /**
     * A face to use now. A font that is not on this computer is loaded from its
     * official source, checked like a download and kept in memory only.
     */
    async useFace(id, faceId) {
      const { families } = await currentIndex();
      const family = !(await bundledFont(id)) && !(await store.get(id)) && families.find(item => item.id === id);
      if (!family) return this.readFace(id, faceId);
      const file = family.files.find(item => item.face.id === faceId);
      if (!file) throw unknownFont();
      const key = `${id}/${file.sha256}`;
      if (!online.has(key)) {
        const task = store.fetchFile(family, file);
        online.set(key, task);
        task.catch(() => online.delete(key)); // It can be tried again once the connection is back.
        while (online.size > MAX_ONLINE_FACES) online.delete(online.keys().next().value);
      }
      return online.get(key);
    },

    installToSystem: async id => installer.install(await facePaths(id)),
    uninstallFromSystem: async id => installer.uninstall(await facePaths(id)),

    /** Look for a newer catalogue when online. */
    async refreshCatalogue({ signal } = {}) {
      const { catalogueVersion } = await currentIndex();
      return store.refreshIndex(catalogueUrl, { currentVersion: catalogueVersion, signal });
    },

    /** The full licence text for a bundled or downloaded family. */
    async licenseText(id) {
      const font = await bundledFont(id);
      return font ? fs.readFile(packageFile(font.license.textFile), 'utf8') : store.licenseText(id);
    }
  };
}
