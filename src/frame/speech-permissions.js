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

function canGrantSpeechMediaPermission({ webContentsIsMain, permission, armed, isMainFrame, requestingUrl, expectedUrl, mediaTypes, cameraArmed } = {}) {
  // The camera needs its own moment after Record video. Dictation and sound recording never open it.
  const allowed = cameraArmed === true ? ['audio', 'video'] : ['audio'];
  return (
    webContentsIsMain === true &&
    permission === 'media' &&
    armed === true &&
    isMainFrame === true &&
    Array.isArray(mediaTypes) &&
    mediaTypes.length > 0 &&
    mediaTypes.every(type => allowed.includes(type)) &&
    isExactTrustedLocalDocument(requestingUrl, expectedUrl)
  );
}

function canCheckSpeechMediaPermission({ webContentsIsMain, permission, armed, isMainFrame, requestingUrl, expectedUrl, mediaType, cameraArmed } = {}) {
  return canGrantSpeechMediaPermission({
    webContentsIsMain,
    permission,
    armed,
    isMainFrame,
    requestingUrl,
    expectedUrl,
    cameraArmed,
    mediaTypes: typeof mediaType === 'string' ? [mediaType] : []
  });
}

module.exports = {
  isExactTrustedLocalDocument,
  canGrantSpeechMediaPermission,
  canCheckSpeechMediaPermission
};
