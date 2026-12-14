import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { normalizeSystemFontCollection } from './system-fonts.mjs';

const executeFile = promisify(execFile);
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const HELPER_TIMEOUT_MS = process.platform === 'win32' ? 45_000 : 15_000;

function fail(message) {
  throw new TypeError(`Type Preview: ${message}`);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertContainedPath(rootPath, executablePath, label) {
  const relativePath = relative(rootPath, executablePath);
  if (
    relativePath.length === 0 ||
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)
  ) {
    fail(`the ${label} helper executable must be inside the trusted resource directory.`);
  }
}

function assertExactKeys(value, expected, label) {
  const actual = Object.keys(value).sort();
  const wanted = [...expected].sort();
  if (actual.length !== wanted.length || actual.some((key, index) => key !== wanted[index])) {
    fail(`${label} contains unsupported or missing fields.`);
  }
}

function parseNativeOutput(stdout, { platform, provider, label }) {
  if (typeof stdout !== 'string' || stdout.trim().length === 0) {
    fail(`the ${label} helper returned empty output.`);
  }
  if (Buffer.byteLength(stdout, 'utf8') > MAX_OUTPUT_BYTES) {
    fail(`the ${label} helper output exceeds the 16 MiB safety limit.`);
  }

  let payload;
  try {
    payload = JSON.parse(stdout);
  } catch {
    fail(`the ${label} helper did not return valid JSON.`);
  }

  if (!isRecord(payload)) fail('the native helper result must be an object.');
  assertExactKeys(payload, ['source', 'platform', 'provider', 'families'], 'native helper result');
  if (
    payload.source !== 'system' ||
    payload.platform !== platform ||
    payload.provider !== provider
  ) {
    fail(`the native helper result must identify system fonts from ${label}.`);
  }
  if (!Array.isArray(payload.families)) {
    fail(`the ${label} helper result families field must be an array.`);
  }

  // Validate each family and face here, not only in discoverSystemFonts().
  // Adapter callers must never receive unchecked paths, hashes or extra fields.
  const normalized = normalizeSystemFontCollection({
    platform,
    provider,
    families: payload.families
  });
  return { families: normalized.families };
}

/** Validate the fixed JSON envelope emitted by the native macOS helper. */
export function parseMacOSCoreTextOutput(stdout) {
  return parseNativeOutput(stdout, {
    platform: 'macos',
    provider: 'macos-coretext',
    label: 'macOS CoreText'
  });
}

/** Validate the fixed JSON envelope emitted by the native Linux helper. */
export function parseLinuxFontconfigOutput(stdout) {
  return parseNativeOutput(stdout, {
    platform: 'linux',
    provider: 'linux-fontconfig',
    label: 'Linux Fontconfig'
  });
}

/** Validate the fixed JSON envelope emitted by the native Windows helper. */
export function parseWindowsDirectWriteOutput(stdout) {
  return parseNativeOutput(stdout, {
    platform: 'windows',
    provider: 'windows-directwrite',
    label: 'Windows DirectWrite'
  });
}

async function resolveTrustedExecutable(rootPath, executablePath, label) {
  let canonicalRoot;
  let canonicalExecutable;
  try {
    [canonicalRoot, canonicalExecutable] = await Promise.all([
      realpath(rootPath),
      realpath(executablePath)
    ]);
  } catch {
    fail(`the ${label} helper or trusted resource directory does not exist.`);
  }

  assertContainedPath(canonicalRoot, canonicalExecutable, label);

  let rootInfo;
  let executableInfo;
  try {
    [rootInfo, executableInfo] = await Promise.all([
      stat(canonicalRoot),
      stat(canonicalExecutable)
    ]);
    await access(canonicalExecutable, constants.X_OK);
  } catch {
    fail(`the ${label} helper must be an executable file inside the trusted resource directory.`);
  }

  if (!rootInfo.isDirectory() || !executableInfo.isFile()) {
    fail(`the trusted resource directory or ${label} helper has an invalid file type.`);
  }

  return { canonicalRoot, canonicalExecutable };
}

function minimalHelperEnvironment() {
  const environment = {};
  for (const key of ['HOME', 'LANG', 'LC_ALL', 'TMPDIR', 'USERPROFILE', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP']) {
    if (typeof process.env[key] === 'string') environment[key] = process.env[key];
  }
  return environment;
}

function createTrustedSystemFontAdapter(options, config) {
  const { label, platform, provider, hostPlatform } = config;
  if (!isRecord(options)) fail(`${label} adapter options must be an object.`);
  assertExactKeys(options, ['executablePath', 'trustedResourceRoot'], `${label} adapter options`);

  const { executablePath, trustedResourceRoot } = options;
  if (typeof executablePath !== 'string' || !isAbsolute(executablePath)) {
    fail('executablePath must be an absolute path.');
  }
  if (typeof trustedResourceRoot !== 'string' || !isAbsolute(trustedResourceRoot)) {
    fail('trustedResourceRoot must be an absolute path.');
  }

  const rootPath = resolve(trustedResourceRoot);
  const requestedExecutable = resolve(executablePath);
  assertContainedPath(rootPath, requestedExecutable, label);

  return {
    platform,
    provider,
    async enumerate() {
      if (process.platform !== hostPlatform) {
        const hostName = hostPlatform === 'darwin' ? 'macOS' : (hostPlatform === 'win32' ? 'Windows' : 'Linux');
        fail(`the ${label} helper can only run on ${hostName}.`);
      }

      const { canonicalRoot, canonicalExecutable } = await resolveTrustedExecutable(
        rootPath,
        requestedExecutable,
        label
      );

      let result;
      try {
        result = await executeFile(canonicalExecutable, [], {
          cwd: canonicalRoot,
          encoding: 'utf8',
          timeout: HELPER_TIMEOUT_MS,
          maxBuffer: MAX_OUTPUT_BYTES,
          shell: false,
          windowsHide: true,
          env: minimalHelperEnvironment()
        });
      } catch (error) {
        const detail = error && typeof error.message === 'string'
          ? error.message
          : 'unknown execution error';
        throw new Error(`Type Preview: ${label} helper failed: ${detail}`);
      }

      return config.parse(result.stdout);
    }
  };
}

/**
 * Create a macOS-only adapter for the packaged Core Text helper.
 * The executable must be a real file below the trusted app-resource directory.
 */
export function createMacOSCoreTextAdapter(options) {
  return createTrustedSystemFontAdapter(options, {
    label: 'Core Text',
    platform: 'macos',
    provider: 'macos-coretext',
    hostPlatform: 'darwin',
    parse: parseMacOSCoreTextOutput
  });
}

/**
 * Create a Linux-only adapter for the packaged Fontconfig helper.
 * The executable must be a real file below the trusted app-resource directory.
 */
export function createLinuxFontconfigAdapter(options) {
  return createTrustedSystemFontAdapter(options, {
    label: 'Fontconfig',
    platform: 'linux',
    provider: 'linux-fontconfig',
    hostPlatform: 'linux',
    parse: parseLinuxFontconfigOutput
  });
}

/**
 * Create a Windows-only adapter for the packaged DirectWrite helper.
 * The executable must be a real file below the trusted app-resource directory.
 */
export function createWindowsDirectWriteAdapter(options) {
  return createTrustedSystemFontAdapter(options, {
    label: 'DirectWrite',
    platform: 'windows',
    provider: 'windows-directwrite',
    hostPlatform: 'win32',
    parse: parseWindowsDirectWriteOutput
  });
}
