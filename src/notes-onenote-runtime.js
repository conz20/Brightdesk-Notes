'use strict';

const path = require('node:path');
const { prepareOneNoteInput } = require('./notes-onenote-staging');
const { runOneNoteHelper, retryStoppedHelper } = require('./notes-onenote-helper');

function inspectOneNoteFile(options = {}) {
  return retryStoppedHelper(() => inspectOneNoteFileOnce(options), options.signal);
}

async function inspectOneNoteFileOnce(options) {
  const selectedPath = options.selectedPath;
  const stagingParent = options.stagingParent;
  const helperPath = options.helperPath;
  if (typeof selectedPath !== 'string' || !selectedPath.trim() || !path.isAbsolute(selectedPath)) {
    throw new TypeError('An absolute OneNote source path is required.');
  }
  if (typeof stagingParent !== 'string' || !stagingParent.trim() || !path.isAbsolute(stagingParent)) {
    throw new TypeError('An absolute private OneNote staging directory is required.');
  }
  if (typeof helperPath !== 'string' || !helperPath.trim() || !path.isAbsolute(helperPath)) {
    throw new TypeError('An absolute OneNote helper executable path is required.');
  }

  const prepare = options.prepareInput || prepareOneNoteInput;
  const execute = options.runHelper || runOneNoteHelper;
  const prepared = await prepare(selectedPath, stagingParent, { ...(options.limits || {}), signal: options.signal });
  let operationError = null;

  try {
    if (!prepared || !['section', 'notebook'].includes(prepared.format) ||
        typeof prepared.rootPath !== 'string' || !path.isAbsolute(prepared.rootPath) ||
        typeof prepared.relativeInputPath !== 'string' || !prepared.relativeInputPath ||
        !Number.isSafeInteger(prepared.fileCount) || prepared.fileCount < 1 ||
        !Number.isSafeInteger(prepared.totalBytes) || prepared.totalBytes < 1 ||
        typeof prepared.cleanup !== 'function') {
      throw new Error('The staging module returned invalid staged OneNote input.');
    }

    const operation = prepared.format === 'section' ? 'inspect-section' : 'inspect-notebook';
    const response = await execute({
      helperPath,
      stagingRoot: prepared.rootPath,
      inputPath: prepared.relativeInputPath,
      operation,
      signal: options.signal
    });
    const expectedKind = prepared.format;
    if (!response || response.protocolVersion !== 1 || response.status !== 'ok' ||
        !response.result || response.result.kind !== expectedKind ||
        !Array.isArray(response.warnings)) {
      throw new Error('The OneNote helper returned an invalid or mismatched response.');
    }

    return Object.freeze({
      format: prepared.format,
      fileCount: prepared.fileCount,
      totalBytes: prepared.totalBytes,
      response
    });
  } catch (error) {
    operationError = error;
    throw error;
  } finally {
    try {
      await prepared?.cleanup?.();
    } catch (cleanupError) {
      if (operationError) {
        throw new AggregateError(
          [operationError, cleanupError],
          'OneNote inspection failed and its temporary staging files could not be fully removed.'
        );
      }
      throw new Error('The OneNote import completed, but temporary staging files could not be removed: ' + cleanupError.message);
    }
  }
}

module.exports = { inspectOneNoteFile };
