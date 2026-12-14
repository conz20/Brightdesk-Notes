'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const PLATFORM_HELPERS = Object.freeze({
  win32: { platform: 'windows', provider: 'windows-directwrite', executableName: 'brightdesk-directwrite-discovery.exe', adapterFactory: 'createWindowsDirectWriteAdapter' },
  darwin: { platform: 'macos', provider: 'macos-coretext', executableName: 'brightdesk-font-discovery', adapterFactory: 'createMacOSCoreTextAdapter' },
  linux: { platform: 'linux', provider: 'linux-fontconfig', executableName: 'brightdesk-fontconfig-discovery', adapterFactory: 'createLinuxFontconfigAdapter' }
});

function unavailable(configuration, reason) {
  return { available: false, status: configuration ? 'unavailable' : 'unsupported', reason, platform: configuration?.platform ?? null, provider: configuration?.provider ?? null, families: [] };
}

function createSystemFontDiscovery(options = {}) {
  const { platform = process.platform, resourcesRoot, loadTypePreview = () => import('../vendor/brightdesk-type-preview/src/index.mjs'), onError = () => {} } = options;
  const configuration = PLATFORM_HELPERS[platform] ?? null;

  async function discover() {
    if (!configuration) return unavailable(null, 'unsupported-platform');
    if (typeof resourcesRoot !== 'string' || !path.isAbsolute(resourcesRoot)) return unavailable(configuration, 'resources-root-unavailable');
    const trustedResourceRoot = path.resolve(resourcesRoot, 'native', 'system-font-discovery');
    const executablePath = path.join(trustedResourceRoot, configuration.executableName);
    try {
      const helperInfo = await fs.stat(executablePath);
      if (!helperInfo.isFile()) return unavailable(configuration, 'native-helper-not-regular-file');
    } catch (error) {
      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return unavailable(configuration, 'native-helper-not-packaged');
      reportError(error);
      return unavailable(configuration, 'native-helper-failed');
    }
    try {
      const typePreview = await loadTypePreview();
      const createAdapter = typePreview?.[configuration.adapterFactory];
      if (typeof createAdapter !== 'function' || typeof typePreview.discoverSystemFonts !== 'function') throw new TypeError('The pinned Type Preview discovery API is incomplete.');
      const adapter = createAdapter({ executablePath, trustedResourceRoot });
      return { available: true, status: 'available', ...await typePreview.discoverSystemFonts(adapter) };
    } catch (error) {
      reportError(error);
      return unavailable(configuration, 'native-helper-failed');
    }
  }

  function reportError(error) {
    try { onError(error); } catch { /* Diagnostics must never interrupt Notes. */ }
  }

  return { discover };
}

module.exports = { PLATFORM_HELPERS, createSystemFontDiscovery };
