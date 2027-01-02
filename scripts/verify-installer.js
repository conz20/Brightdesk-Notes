'use strict';

// Installs the finished installer the way a customer does, uses the product without internet, installs it again
// over the top, checks the work is still there, and uninstalls it. Meant for a clean test computer.
//
// usage: node scripts/verify-installer.js <win|mac|linux> <folder with the installers>

const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const [platform, folder] = process.argv.slice(2);
const SYSTEMS = { win: 'win32', mac: 'darwin', linux: 'linux' };
if (SYSTEMS[platform] !== process.platform) throw new Error(`The ${platform} installer can only be tested on that system.`);
if (!folder || !fs.existsSync(folder)) throw new Error('Give the folder with the finished installers.');

const releaseFolder = path.resolve(folder);
process.env.BRIGHTDESK_APP_ID = path.basename(releaseFolder);
const { appId, productName } = require('../electron-builder.app.config.js');
const { verifyMacSignature } = require('./verify-mac-signature.js');
const { FILE_TYPES } = require('../src/open-from-computer');

const pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const say = message => console.log(`[${productName}] ${message}`);
const run = (command, args, options = {}) => execFileSync(command, args, { stdio: 'inherit', ...options });
const read = (command, args) => execFileSync(command, args, { encoding: 'utf8' }).trim();

function installer(ending) {
  const found = fs.readdirSync(releaseFolder).filter(name => name.endsWith(ending));
  if (found.length !== 1) throw new Error(`Expected one ${ending} installer, found ${found.length}.`);
  return path.join(releaseFolder, found[0]);
}

function untilGone(item) {
  for (let i = 0; i < 120 && fs.existsSync(item); i += 1) pause(500);
  if (fs.existsSync(item)) throw new Error(`Uninstalling left the program behind: ${item}`);
}

function useOffline(program, profile, ...more) {
  if (!fs.existsSync(program)) throw new Error(`The installer did not put the program at ${program}.`);
  const result = spawnSync(process.execPath, [path.join(__dirname, 'verify-offline-work.js'), program, `--profile=${profile}`, ...more], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`The installed program failed its offline check: ${program}`);
}

// The offline acceptance cases of the test matrix, on the program the installer just put in place, with a customer of its own.
function acceptOffline(program, label) {
  const folder = path.resolve(process.env.BRIGHTDESK_EVIDENCE_DIR || 'offline-evidence');
  const report = path.join(folder, `offline-acceptance-${platform}-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`);
  const result = spawnSync(process.execPath, [path.join(__dirname, 'verify-installed-acceptance.js'), program, `--report=${report}`, `--label=${label}`], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`The installed program failed its offline acceptance cases: ${program}`);
}

// Double-clicking a file, on the program the installer just put in place, with a customer of its own.
function openFiles(program) {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'verify-open-file.js'), program], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`The installed program could not open files from the computer: ${program}`);
}

// Every kind of file must be offered under "Open with" after installing, and forgotten after uninstalling.
function checkOffers(way, isInstalled) {
  if (!way.offers) return;
  const offered = way.offers();
  const wrong = FILE_TYPES.filter(type => offered(type) !== isInstalled).map(({ ext }) => ext);
  if (wrong.length) throw new Error(`${way.label}: ${isInstalled ? 'not offered for' : 'still offered after uninstalling for'} ${wrong.join(', ')}.`);
}

function windowsOffers() {
  const ask = key => spawnSync('reg', ['query', key], { encoding: 'utf8' }).stdout || '';
  return ({ ext }) => ask(`HKCU\\Software\\Classes\\.${ext}\\OpenWithProgids`).includes(`${productName.replace(' ', '.')}.`);
}

// Imported templates are the customer's own work and are kept in the same data folder.
function templates(action, profile, moment = '') {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'verify-installer-templates.js'), action, profile, moment], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`The customer's imported template failed its check ${moment}.`.trim());
}

function windows() {
  const file = installer('.exe');
  const home = path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'BrightdeskInstalled');
  return [
    {
      label: 'Windows installer',
      // Windows reads everything after /D= as the folder, so it comes last and without quote marks.
      install: () => {
        run(file, ['/S', '/currentuser', `/D=${home}`], {
          windowsVerbatimArguments: true
        });
        return path.join(home, `${productName}.exe`);
      },
      uninstall: () => {
        const remover = fs.readdirSync(home).find(name => /^Uninstall .*\.exe$/i.test(name));
        if (!remover) throw new Error('The installer did not add an uninstaller.');
        run(path.join(home, remover), ['/S', '/currentuser']);
      },
      offers: windowsOffers
    }
  ];
}

function mac() {
  const bundle = `/Applications/${productName}.app`;
  const program = path.join(bundle, 'Contents', 'MacOS', productName);
  const uninstall = () => run('sudo', ['rm', '-rf', bundle]);
  return [
    {
      label: 'macOS disk image',
      install: () => {
        const mount = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-disk-'));
        run('hdiutil', ['attach', '-nobrowse', '-readonly', '-mountpoint', mount, installer('.dmg')], { input: 'Y\n', stdio: ['pipe', 'ignore', 'inherit'] });
        try {
          run('sudo', ['rm', '-rf', bundle]);
          run('sudo', ['ditto', path.join(mount, `${productName}.app`), bundle]);
        } finally {
          run('hdiutil', ['detach', mount, '-force'], { stdio: 'ignore' });
        }
        return program;
      },
      uninstall
    },
    {
      label: 'macOS package',
      install: () => {
        run('sudo', ['installer', '-pkg', installer('.pkg'), '-target', '/']);
        return program;
      },
      uninstall
    }
  ];
}

function linux() {
  const deb = installer('.deb');
  const name = read('dpkg-deb', ['-f', deb, 'Package']);
  const sudo = process.getuid() === 0 ? [] : ['sudo'];
  const apt = (...args) => {
    const [command, ...rest] = [...sudo, 'env', 'DEBIAN_FRONTEND=noninteractive', 'apt-get', '-y', ...args];
    run(command, rest);
  };
  return [
    {
      label: 'Linux deb package',
      install: () => {
        apt('install', '--reinstall', '--allow-downgrades', deb);
        const entry = read('dpkg', ['-L', name])
          .split('\n')
          .find(item => /\/usr\/share\/applications\/.+\.desktop$/.test(item));
        if (!entry) throw new Error('The package did not add itself to the applications menu.');
        const start = fs.readFileSync(entry, 'utf8').match(/^Exec=(?:"([^"]+)"|(\S+))/m);
        return start[1] || start[2];
      },
      uninstall: () => apt('remove', name),
      offers: () => {
        const menu = '/usr/share/applications';
        const entries = fs.readdirSync(menu).filter(item => item.endsWith('.desktop')).map(item => fs.readFileSync(path.join(menu, item), 'utf8'));
        // %U, %u, %F or %f passes the chosen file on to the program.
        const own = entries.filter(entry => entry.includes(`\nName=${productName}\n`) && /^Exec=.* %[UuFf]/m.test(entry));
        return ({ mimeType }) => own.some(entry => /^MimeType=(.*)$/m.exec(entry)?.[1].split(';').includes(mimeType));
      }
    },
    {
      label: 'Linux AppImage',
      install: () => {
        const home = path.join(os.tmpdir(), 'brightdesk-appimage');
        const program = path.join(home, path.basename(installer('.AppImage')));
        fs.mkdirSync(home, { recursive: true });
        fs.copyFileSync(installer('.AppImage'), program);
        fs.chmodSync(program, 0o755);
        return program;
      },
      uninstall: program => fs.rmSync(program)
    }
  ];
}

for (const way of { win: windows, mac, linux }[platform]()) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-customer-'));
  say(`${way.label}: installing`);
  const program = way.install();
  if (platform === 'mac') verifyMacSignature(path.resolve(program, '../../..'), appId);
  useOffline(program, profile);
  say(`${way.label}: running the offline acceptance cases`);
  acceptOffline(program, way.label);
  say(`${way.label}: opening files from the computer`);
  checkOffers(way, true);
  openFiles(program);
  templates('add', profile);
  say(`${way.label}: installing again over the top`);
  way.install();
  useOffline(program, profile, '--reopen');
  templates('check', profile, 'after installing again over the top');
  say(`${way.label}: uninstalling`);
  way.uninstall(program);
  untilGone(program);
  if (!fs.existsSync(path.join(profile, 'Local Storage'))) throw new Error("Uninstalling took the customer's work with it.");
  templates('check', profile, 'after uninstalling');
  say(`${way.label}: installing again after the uninstall`);
  way.install();
  useOffline(program, profile, '--reopen');
  templates('check', profile, 'after installing again after an uninstall');
  way.uninstall(program);
  untilGone(program);
  checkOffers(way, false);
  fs.rmSync(profile, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 300
  });
  say(`${way.label}: installed, used offline, installed again with the work and templates kept, uninstalled, installed again with them still there, and uninstalled.`);
}
