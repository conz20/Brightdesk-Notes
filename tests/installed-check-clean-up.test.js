'use strict';

// The installed checks end the product at once, like a power cut. What counts is that it really ended.
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { cutPower } = require('../scripts/verify-offline-work.js');

const program = () => Object.assign(new EventEmitter(), { pid: 4242, exitCode: null, signalCode: null });
const failed = () => {
  throw new Error('Command failed: taskkill /PID 4242 /T /F');
};

test('Windows may report an error when a part of the program had already closed, as long as the program ended', async () => {
  const child = program();
  await cutPower(child, {
    platform: 'win32',
    run() {
      setTimeout(() => child.emit('exit', 1), 20);
      failed();
    },
    patience: 2000
  });
});

test('a program that is still running after it was told to end fails the check, with the reason', async () => {
  await assert.rejects(cutPower(program(), { platform: 'win32', run: failed, patience: 50 }), /taskkill/);
  await assert.rejects(cutPower(program(), { platform: 'win32', run() {}, patience: 50 }), /did not end/);
});

test('a program that has already ended is left alone', async () => {
  const child = Object.assign(program(), { exitCode: 0 });
  await cutPower(child, { platform: 'win32', run: () => assert.fail('nothing should be run') });
});
