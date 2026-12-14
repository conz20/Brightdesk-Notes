#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const nativeRoot = path.join(root, 'vendor', 'brightdesk-type-preview', 'native');
const stagingRoot = path.join(root, 'native', 'system-font-discovery');
const buildRoot = path.join(root, 'build', 'system-font-discovery');

const configurations = {
  linux: {
    packagePath: path.join(nativeRoot, 'linux-font-discovery'),
    executableName: 'brightdesk-fontconfig-discovery',
    executablePath: path.join(nativeRoot, 'linux-font-discovery', 'build', 'brightdesk-fontconfig-discovery')
  },
  darwin: {
    packagePath: path.join(nativeRoot, 'macos-font-discovery'),
    executableName: 'brightdesk-font-discovery'
  },
  win32: {
    packagePath: path.join(nativeRoot, 'windows-font-discovery'),
    executableName: 'brightdesk-directwrite-discovery.exe',
    executablePath: path.join(nativeRoot, 'windows-font-discovery', 'build', 'bin', 'Release', 'brightdesk-directwrite-discovery.exe')
  }
};

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    env: process.env,
    ...options
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(command + ' ' + args.join(' ') + ' failed with exit code ' + String(result.status));
  }
  return result;
}

function capture(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    shell: false,
    env: process.env,
    ...options
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(command + ' ' + args.join(' ') + ' failed with exit code ' + String(result.status));
  }
  const output = String(result.stdout || '').trim();
  if (!output) throw new Error(command + ' did not return the expected build path.');
  return output.split(/\r?\n/).at(-1).trim();
}

function buildLinux(config) {
  run('make', ['-C', config.packagePath, 'all']);
  return config.executablePath;
}

function buildWindows(config) {
  const buildPath = path.join(config.packagePath, 'build');
  run('cmake', ['-S', config.packagePath, '-B', buildPath, '-A', 'x64']);
  run('cmake', ['--build', buildPath, '--config', 'Release']);
  return config.executablePath;
}

function buildMacOS(config) {
  const architectures = [
    { arch: 'arm64', triple: 'arm64-apple-macosx10.15' },
    { arch: 'x86_64', triple: 'x86_64-apple-macosx10.15' }
  ];
  const binaries = [];

  for (const target of architectures) {
    const scratchPath = path.join(buildRoot, 'macos-' + target.arch);
    const buildArgs = [
      'build',
      '-c', 'release',
      '--package-path', config.packagePath,
      '--triple', target.triple,
      '--scratch-path', scratchPath,
      '--product', config.executableName
    ];
    run('swift', buildArgs);

    const binPath = capture('swift', [
      'build',
      '--show-bin-path',
      '-c', 'release',
      '--package-path', config.packagePath,
      '--triple', target.triple,
      '--scratch-path', scratchPath
    ]);
    const binary = path.join(binPath, config.executableName);
    if (!fs.existsSync(binary)) {
      throw new Error('Swift did not produce the ' + target.arch + ' system-font helper: ' + binary);
    }
    binaries.push(binary);
  }

  const universalPath = path.join(buildRoot, 'brightdesk-font-discovery-universal');
  fs.mkdirSync(buildRoot, { recursive: true });
  run('xcrun', ['lipo', '-create', ...binaries, '-output', universalPath]);
  run('xcrun', ['lipo', universalPath, '-verify_arch', 'arm64', 'x86_64']);

  // Keep the upstream live-acceptance test pointed at the universal executable.
  const testBinary = path.join(config.packagePath, '.build', 'release', config.executableName);
  fs.mkdirSync(path.dirname(testBinary), { recursive: true });
  fs.copyFileSync(universalPath, testBinary);
  return universalPath;
}

function buildAndStageSystemFontHelper(platform = process.platform) {
  const config = configurations[platform];
  if (!config) {
    throw new Error('Brightdesk system-font discovery does not support platform: ' + platform);
  }

  fs.mkdirSync(stagingRoot, { recursive: true });
  fs.mkdirSync(buildRoot, { recursive: true });
  const stagedBinary = path.join(stagingRoot, config.executableName);
  fs.rmSync(stagedBinary, { force: true });

  let builtBinary;
  if (platform === 'linux') builtBinary = buildLinux(config);
  else if (platform === 'win32') builtBinary = buildWindows(config);
  else builtBinary = buildMacOS(config);

  const details = fs.statSync(builtBinary);
  if (!details.isFile() || details.size === 0) {
    throw new Error('The native system-font collector was not produced: ' + builtBinary);
  }

  fs.copyFileSync(builtBinary, stagedBinary);
  if (platform !== 'win32') fs.chmodSync(stagedBinary, 0o755);

  const stagedDetails = fs.statSync(stagedBinary);
  if (!stagedDetails.isFile() || stagedDetails.size === 0) {
    throw new Error('The staged system-font helper is empty or invalid: ' + stagedBinary);
  }

  console.log('Built and staged Brightdesk local system-font collector:', stagedBinary);
  return stagedBinary;
}

if (require.main === module) {
  try {
    buildAndStageSystemFontHelper();
  } catch (error) {
    console.error('Brightdesk system-font helper build failed:', error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  buildAndStageSystemFontHelper
};
