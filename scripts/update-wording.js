'use strict';

// Brings translators' corrections from Brightdesk-Localization into src/window-words.
// Developers run this. The installed product never does, and does not contain this file.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SOURCE = 'https://github.com/conz20/Brightdesk-Localization.git';
const root = path.join(__dirname, '..');

function updateWording(source = SOURCE, app = root) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-wording-'));
  try {
    execFileSync('git', ['clone', '--quiet', '--depth=1', source, folder], {
      stdio: 'inherit'
    });
    execFileSync(
      process.execPath,
      [path.join(folder, 'scripts', 'interface-words.js'), 'apply', '--product', 'notes', '--app', app],
      { stdio: 'inherit' }
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try {
    updateWording();
  } catch {
    console.error('The wording was not updated. The reason is shown above.');
    process.exitCode = 1;
  }
}

module.exports = { updateWording };
