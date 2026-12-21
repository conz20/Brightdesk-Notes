'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

process.env.BRIGHTDESK_APP_ID ||= 'notes';
const configs = [require('../electron-builder.app.config.js')];

// A signed Mac build uses the hardened runtime, which blocks a device unless its entitlement is present.
const devices = {
  NSMicrophoneUsageDescription: 'com.apple.security.device.audio-input',
  NSCameraUsageDescription: 'com.apple.security.device.camera'
};

test('signed Mac builds may use every device the product explains to the customer', () => {
  for (const { mac } of configs) {
    assert.ok(mac.extendInfo?.NSMicrophoneUsageDescription);
    for (const key of ['entitlements', 'entitlementsInherit']) {
      assert.ok(mac[key], `mac.${key} is not set`);
      const plist = fs.readFileSync(path.join(__dirname, '..', mac[key]), 'utf8');
      const granted = [...plist.matchAll(/<key>([^<]+)<\/key>\s*<true\/>/g)].map(match => match[1]);
      for (const [usage, entitlement] of Object.entries(devices)) {
        assert.equal(granted.includes(entitlement), Boolean(mac.extendInfo[usage]), entitlement);
      }
      // Electron needs these three, and they were the defaults before this file existed.
      for (const needed of ['allow-jit', 'allow-unsigned-executable-memory', 'disable-library-validation']) {
        assert.ok(granted.includes(`com.apple.security.cs.${needed}`), needed);
      }
    }
  }
});
