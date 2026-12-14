#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const PLATFORMS = Object.freeze({
  mac: Object.freeze({ name: 'macOS', helperName: 'brightdesk-font-discovery', unixExecutable: true, universal: true }),
  darwin: Object.freeze({ name: 'macOS', helperName: 'brightdesk-font-discovery', unixExecutable: true, universal: true }),
  win: Object.freeze({ name: 'Windows', helperName: 'brightdesk-directwrite-discovery.exe', unixExecutable: false, universal: false }),
  win32: Object.freeze({ name: 'Windows', helperName: 'brightdesk-directwrite-discovery.exe', unixExecutable: false, universal: false }),
  linux: Object.freeze({ name: 'Linux', helperName: 'brightdesk-fontconfig-discovery', unixExecutable: true, universal: false })
});

function hasAppArchive(directory) {
  return fs.existsSync(path.join(directory, 'app.asar'));
}

function findAppBundles(root) {
  if (!fs.existsSync(root)) return [];
  const result = [];
  const pending = [root];

  while (pending.length > 0) {
    const current = pending.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch (error) {
      throw new Error('Unable to inspect build output directory: ' + error.message);
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.name.endsWith('.app')) {
        result.push(fullPath);
        continue;
      }
      if (entry.name.endsWith('-x64-temp') || entry.name.endsWith('-arm64-temp')) continue;
      if (entry.name === 'node_modules' || entry.name.endsWith('.asar.unpacked')) continue;
      pending.push(fullPath);
    }
  }

  return result.sort();
}

function findElectronResourcesDirectories(root, platform) {
  if (platform.universal) {
    return findAppBundles(root)
      .map(appBundle => path.join(appBundle, 'Contents', 'Resources'))
      .filter(hasAppArchive)
      .sort();
  }

  const result = [];
  const pending = [root];
  while (pending.length > 0) {
    const current = pending.pop();
    if (hasAppArchive(current)) {
      result.push(current);
      continue;
    }

    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch (error) {
      throw new Error('Unable to inspect build output directory: ' + error.message);
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      if (entry.name === 'node_modules' || entry.name.endsWith('.asar.unpacked')) continue;
      pending.push(path.join(current, entry.name));
    }
  }

  return result.sort();
}

function inspectUniversalArchitectures(helperPath) {
  const output = execFileSync('xcrun', ['lipo', '-archs', helperPath], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    windowsHide: true
  });
  return output.trim().split(/\s+/).filter(Boolean);
}

function verifySystemFontHelperPackaging({
  platform: requestedPlatform,
  releaseRoot = path.resolve(__dirname, '..', 'release'),
  expectedBundles,
  inspectArchitectures = inspectUniversalArchitectures
} = {}) {
  const platform = PLATFORMS[requestedPlatform];
  if (!platform) {
    throw new TypeError('platform must be mac, win, or linux.');
  }
  if (typeof releaseRoot !== 'string' || !path.isAbsolute(releaseRoot)) {
    throw new TypeError('releaseRoot must be an absolute path.');
  }
  if (expectedBundles !== undefined && (!Number.isInteger(expectedBundles) || expectedBundles < 1)) {
    throw new TypeError('expectedBundles must be a positive integer when supplied.');
  }

  const resourcesDirectories = findElectronResourcesDirectories(releaseRoot, platform);
  if (resourcesDirectories.length === 0) {
    throw new Error('No packaged ' + platform.name + ' Electron app resources containing app.asar were found under ' + releaseRoot);
  }
  if (expectedBundles !== undefined && resourcesDirectories.length !== expectedBundles) {
    throw new Error(
      'Expected ' + expectedBundles + ' packaged ' + platform.name + ' app(s), found ' + resourcesDirectories.length + '.'
    );
  }

  const verifiedHelpers = [];
  for (const resourcesDirectory of resourcesDirectories) {
    const helperPath = path.join(
      resourcesDirectory,
      'native',
      'system-font-discovery',
      platform.helperName
    );

    let info;
    try {
      info = fs.statSync(helperPath);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
        throw new Error('The packaged ' + platform.name + ' native system-font helper is missing: ' + helperPath);
      }
      throw error;
    }

    if (!info.isFile() || info.size === 0) {
      throw new Error('The packaged ' + platform.name + ' native system-font helper must be a non-empty regular file: ' + helperPath);
    }
    if (platform.unixExecutable) {
      try {
        fs.accessSync(helperPath, fs.constants.X_OK);
      } catch {
        throw new Error('The packaged ' + platform.name + ' native system-font helper must be executable: ' + helperPath);
      }
    }

    let architectures = [];
    if (platform.universal) {
      architectures = [...new Set(inspectArchitectures(helperPath))];
      if (!architectures.includes('arm64') || !architectures.includes('x86_64')) {
        throw new Error(
          'The packaged macOS system-font helper must contain both arm64 and x86_64 slices: ' +
          helperPath + ' (found ' + architectures.join(', ') + ')'
        );
      }
      architectures = ['arm64', 'x86_64'];
    }

    verifiedHelpers.push({ resourcesDirectory, helperPath, architectures });
  }

  return { platform: platform.name, resourcesDirectories, verifiedHelpers };
}

if (require.main === module) {
  try {
    const result = verifySystemFontHelperPackaging({
      platform: process.argv[2] || ({ win32: 'win', darwin: 'mac', linux: 'linux' }[process.platform]),
      releaseRoot: path.resolve(process.argv[3] || path.join(__dirname, '..', 'release')),
      expectedBundles: process.argv[4] === undefined ? undefined : Number(process.argv[4])
    });
    console.log('Verified the Brightdesk system-font helper in ' + result.verifiedHelpers.length + ' ' + result.platform + ' app resource bundle(s):');
    for (const item of result.verifiedHelpers) {
      const suffix = item.architectures.length ? ' (' + item.architectures.join(' + ') + ')' : '';
      console.log('- ' + path.relative(process.cwd(), item.resourcesDirectory) + suffix);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  findAppBundles,
  findElectronResourcesDirectories,
  inspectUniversalArchitectures,
  verifySystemFontHelperPackaging
};
