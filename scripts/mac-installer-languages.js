'use strict';

// Shows the Mac installer's last screen ("Brightdesk has been installed" and how to
// open it the first time) in the language the person's Mac uses.
//
// electron-builder gives macOS Installer one end-screen file by its full path, which
// Installer can only show in one language. After electron-builder has made the .pkg,
// this opens it, gives Installer one copy per language in <language>.lproj folders,
// points the end screen at that file by name so Installer picks the person's language,
// and puts the .pkg back together. English is the fallback for any other language.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const END_SCREEN = 'conclusion.txt';
const TABLE = path.join(__dirname, '..', 'installer', 'mac-conclusion-languages.json');

// The macOS language folder for one of the product's display languages.
function lprojFor(locale) {
  const special = { 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant', 'pt-BR': 'pt-BR' };
  if (special[locale]) return special[locale];
  return locale.split('-')[0];
}

function readTable(file = TABLE) {
  const { languages } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return languages;
}

function endScreenFor(text, productName) {
  return text.split('{product}').join(productName);
}

// Point the end screen at the per-language file by name. Returns the old file name so
// the copy productbuild placed at the top of Resources can be removed (Installer would
// otherwise show that one copy to everybody).
function rewriteDistribution(xml) {
  const pattern = /<conclusion\s+file="([^"]*)"/;
  const found = xml.match(pattern);
  if (!found) throw new Error('The Mac installer has no end screen to translate.');
  return { xml: xml.replace(pattern, `<conclusion file="${END_SCREEN}"`), previous: found[1] };
}

// Writes <language>.lproj/conclusion.txt for every language, with English as en.lproj.
function writeLanguageFolders(resourcesDir, productName, languages = readTable()) {
  if (!languages.en) throw new Error('The Mac end-screen table has no English text.');
  const written = [];
  for (const [lproj, text] of Object.entries(languages)) {
    const folder = path.join(resourcesDir, `${lproj}.lproj`);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, END_SCREEN), endScreenFor(text, productName), 'utf8');
    written.push(lproj);
  }
  return written.sort();
}

// Changes an unpacked .pkg (as made by `pkgutil --expand`) in place.
function localiseExpandedPkg(expandedDir, productName, languages = readTable()) {
  const distribution = path.join(expandedDir, 'Distribution');
  const { xml, previous } = rewriteDistribution(fs.readFileSync(distribution, 'utf8'));
  fs.writeFileSync(distribution, xml, 'utf8');
  const resources = path.join(expandedDir, 'Resources');
  fs.mkdirSync(resources, { recursive: true });
  for (const name of new Set([path.basename(previous), END_SCREEN])) {
    fs.rmSync(path.join(resources, name), { force: true });
  }
  return writeLanguageFolders(resources, productName, languages);
}

function isSigned(pkgPath) {
  try {
    const out = execFileSync('pkgutil', ['--check-signature', pkgPath], { encoding: 'utf8' });
    return /Status:\s*signed/i.test(out);
  } catch {
    return false; // pkgutil exits non-zero for an unsigned package
  }
}

// Opens a finished .pkg again and checks every language folder and the end-screen link.
function verifyPkg(pkgPath, lprojs) {
  const check = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pkg-check-'));
  const expanded = path.join(check, 'expanded');
  try {
    execFileSync('pkgutil', ['--expand', pkgPath, expanded]);
    const xml = fs.readFileSync(path.join(expanded, 'Distribution'), 'utf8');
    if (!xml.includes(`<conclusion file="${END_SCREEN}"`)) {
      throw new Error('The Mac installer end screen does not point at the translated file.');
    }
    const missing = lprojs.filter((l) => !fs.existsSync(path.join(expanded, 'Resources', `${l}.lproj`, END_SCREEN)));
    if (missing.length) throw new Error(`The Mac installer is missing its end screen in: ${missing.join(', ')}`);
  } finally {
    fs.rmSync(check, { recursive: true, force: true });
  }
}

function localisePkg(pkgPath, productName, languages = readTable()) {
  if (isSigned(pkgPath)) {
    // Taking a signed package apart would break its signature, so leave it alone.
    console.warn(`Left ${path.basename(pkgPath)} unchanged: it is signed, so its end screen stays English.`);
    return [];
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pkg-'));
  const expanded = path.join(work, 'expanded');
  const rebuilt = path.join(work, path.basename(pkgPath));
  try {
    execFileSync('pkgutil', ['--expand', pkgPath, expanded]);
    const written = localiseExpandedPkg(expanded, productName, languages);
    execFileSync('pkgutil', ['--flatten', expanded, rebuilt]);
    verifyPkg(rebuilt, Object.keys(languages));
    fs.copyFileSync(rebuilt, pkgPath);
    console.log(`Mac installer end screen added in ${written.length} languages: ${path.basename(pkgPath)}`);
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
  artifactBuildCompleted,
  endScreenFor,
  localiseExpandedPkg,
  localisePkg,
  lprojFor,
  readTable,
  rewriteDistribution,
  verifyPkg,
  writeLanguageFolders
};
