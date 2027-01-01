'use strict';

const { execFileSync, spawnSync } = require('node:child_process');

// What codesign says about a program, compared with what macOS needs to remember a permission for it.
function signatureProblems(details, appId) {
  const problems = [];
  const name = details.match(/^Identifier=(.*)$/m)?.[1];
  if (name !== appId) problems.push(`it is signed as ${name || 'nothing'}, not ${appId}`);
  if (!/^Info\.plist entries=\d+/m.test(details)) problems.push('its signature does not cover its own details (Info.plist)');
  if (!/^Sealed Resources version=\d+/m.test(details)) problems.push('its signature does not cover its files');
  return problems;
}

function verifyMacSignature(bundle, appId) {
  const shown = spawnSync('codesign', ['-dv', '--verbose=4', bundle], { encoding: 'utf8' });
  const problems = signatureProblems(`${shown.stdout}${shown.stderr}`, appId);
  if (problems.length) throw new Error(`macOS cannot remember permissions for ${bundle}: ${problems.join('; ')}.`);
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', bundle], { stdio: 'inherit' });
}

module.exports = { signatureProblems, verifyMacSignature };
