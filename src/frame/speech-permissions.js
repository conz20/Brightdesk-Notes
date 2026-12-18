'use strict';

function isExactTrustedLocalDocument(requestingUrl, expectedUrl) {
  if (typeof requestingUrl !== 'string' || typeof expectedUrl !== 'string') return false;
  try {
    const requesting = new URL(requestingUrl);
    const expected = new URL(expectedUrl);
    return requesting.protocol === 'file:' && expected.protocol === 'file:' && requesting.href === expected.href;
  } catch {
    return false;
  }
}

function canGrantSpeechMediaPermission({ webContentsIsMain, permission, armed, isMainFrame, requestingUrl, expectedUrl, mediaTypes } = {}) {
  return (
    webContentsIsMain === true &&
    permission === 'media' &&
    armed === true &&
    isMainFrame === true &&
    Array.isArray(mediaTypes) &&
    mediaTypes.length === 1 &&
    mediaTypes[0] === 'audio' &&
    isExactTrustedLocalDocument(requestingUrl, expectedUrl)
  );
}

function canCheckSpeechMediaPermission({ webContentsIsMain, permission, armed, isMainFrame, requestingUrl, expectedUrl, mediaType } = {}) {
  return canGrantSpeechMediaPermission({
    webContentsIsMain,
    permission,
    armed,
    isMainFrame,
    requestingUrl,
    expectedUrl,
    mediaTypes: typeof mediaType === 'string' ? [mediaType] : []
  });
}

module.exports = {
  isExactTrustedLocalDocument,
  canGrantSpeechMediaPermission,
  canCheckSpeechMediaPermission
};
