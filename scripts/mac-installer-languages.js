'use strict';

// Shows the Mac installer's first and last screens (the welcome and "Brightdesk has been
// installed") in the language the person's Mac uses.
//
// electron-builder gives macOS Installer each screen as one file, which Installer can only
// show in one language. After electron-builder has made the .pkg, this opens it, gives
// Installer one copy of each screen per language in <language>.lproj folders, points each
// screen at its file by name so Installer picks the person's language, and puts the .pkg
// back together. English is the fallback for any other language.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const INSTALLER = path.join(__dirname, '..', 'installer');
const SCREENS = [
  { element: 'welcome', file: 'welcome.txt', table: path.join(INSTALLER, 'mac-welcome-languages.json') },
  { element: 'conclusion', file: 'conclusion.txt', table: path.join(INSTALLER, 'mac-conclusion-languages.json') }
];

// The macOS language folder for one of the product's display languages.
function lprojFor(locale) {
  const special = { 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant', 'pt-BR': 'pt-BR' };
  if (special[locale]) return special[locale];
  return locale.split('-')[0];
}

function readTable(file = SCREENS[1].table) {
  const { languages } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return languages;
}

// Every screen's translations, keyed by the Distribution element they belong to.
function readTables() {
  return Object.fromEntries(SCREENS.map((s) => [s.element, readTable(s.table)]));
}

function endScreenFor(text, productName) {
  return text.split('{product}').join(productName);
}

// Point one screen at its per-language file by name. Returns the old file name so the copy
// productbuild placed at the top of Resources can be removed (Installer would otherwise
// show that one copy to everybody).
function rewriteDistribution(xml, element = 'conclusion', file = 'conclusion.txt') {
  const pattern = new RegExp(`<${element}\\s+file="([^"]*)"`);
  const found = xml.match(pattern);
  if (!found) throw new Error(`The Mac installer has no ${element} screen to translate.`);
  return { xml: xml.replace(pattern, `<${element} file="${file}"`), previous: found[1] };
}

// Writes <language>.lproj/<file> for every language, with English as en.lproj.
function writeLanguageFolders(resourcesDir, productName, languages, file = 'conclusion.txt') {
  if (!languages.en) throw new Error(`The Mac ${file} table has no English text.`);
  const written = [];
  for (const [lproj, text] of Object.entries(languages)) {
    const folder = path.join(resourcesDir, `${lproj}.lproj`);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, file), endScreenFor(text, productName), 'utf8');
    written.push(lproj);
  }
  return written.sort();
}

// Changes an unpacked .pkg (as made by `pkgutil --expand`) in place. Returns the
// language folders written for each screen.
function localiseExpandedPkg(expandedDir, productName, tables = readTables()) {
  const distribution = path.join(expandedDir, 'Distribution');
  const resources = path.join(expandedDir, 'Resources');
  fs.mkdirSync(resources, { recursive: true });
  let xml = fs.readFileSync(distribution, 'utf8');
  const written = {};
  for (const screen of SCREENS) {
    const languages = tables[screen.element];
    if (!languages) continue;
    const result = rewriteDistribution(xml, screen.element, screen.file);
    xml = result.xml;
    for (const name of new Set([path.basename(result.previous), screen.file])) {
      fs.rmSync(path.join(resources, name), { force: true });
    }
    written[screen.element] = writeLanguageFolders(resources, productName, languages, screen.file);
  }
  fs.writeFileSync(distribution, xml, 'utf8');
  return written;
}

function isSigned(pkgPath) {
  try {
    const out = execFileSync('pkgutil', ['--check-signature', pkgPath], { encoding: 'utf8' });
    return /Status:\s*signed/i.test(out);
  } catch {
    return false; // pkgutil exits non-zero for an unsigned package
  }
}

// Opens a finished .pkg again and checks every screen's link and language folders.
function verifyPkg(pkgPath, tables) {
  const check = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pkg-check-'));
  const expanded = path.join(check, 'expanded');
  try {
    execFileSync('pkgutil', ['--expand', pkgPath, expanded]);
    const xml = fs.readFileSync(path.join(expanded, 'Distribution'), 'utf8');
    for (const screen of SCREENS) {
      if (!tables[screen.element]) continue;
      if (!xml.includes(`<${screen.element} file="${screen.file}"`)) {
        throw new Error(`The Mac installer ${screen.element} screen does not point at the translated file.`);
      }
      const missing = Object.keys(tables[screen.element]).filter(
        (l) => !fs.existsSync(path.join(expanded, 'Resources', `${l}.lproj`, screen.file))
      );
      if (missing.length) {
        throw new Error(`The Mac installer is missing its ${screen.element} screen in: ${missing.join(', ')}`);
      }
    }
  } finally {
    fs.rmSync(check, { recursive: true, force: true });
  }
}

function localisePkg(pkgPath, productName, tables = readTables()) {
  if (isSigned(pkgPath)) {
    // Taking a signed package apart would break its signature, so leave it alone.
    console.warn(`Left ${path.basename(pkgPath)} unchanged: it is signed, so its screens stay English.`);
    return {};
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pkg-'));
  const expanded = path.join(work, 'expanded');
  const rebuilt = path.join(work, path.basename(pkgPath));
  try {
    execFileSync('pkgutil', ['--expand', pkgPath, expanded]);
    const written = localiseExpandedPkg(expanded, productName, tables);
    execFileSync('pkgutil', ['--flatten', expanded, rebuilt]);
    verifyPkg(rebuilt, tables);
    fs.copyFileSync(rebuilt, pkgPath);
    for (const [element, langs] of Object.entries(written)) {
      const label = element === 'conclusion' ? 'end screen' : `${element} screen`;
      console.log(`Mac installer ${label} added in ${langs.length} languages: ${path.basename(pkgPath)}`);
    }
    return written;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// electron-builder hook: runs once for every file it makes.
async function artifactBuildCompleted(context) {
  if (!context.file || !context.file.endsWith('.pkg')) return;
  localisePkg(context.file, context.packager.appInfo.productName);
}

module.exports = {
  SCREENS,
  artifactBuildCompleted,
  endScreenFor,
  localiseExpandedPkg,
  localisePkg,
  lprojFor,
  readTable,
  readTables,
  rewriteDistribution,
  verifyPkg,
  writeLanguageFolders
};
