// Brightdesk Voice writes down speech when this window's own speech service cannot start.
// Voice hears the microphone itself, on this computer, and writes down English only.
(() => {
  "use strict";

  const BACKUP_LANGUAGE = "en";
  const isMicrophoneProblem = (error) =>
    error?.name === "NotAllowedError" || error?.name === "NotFoundError";

  // bridge is window.brightdesk.speechBackup. Resolves to null when the backup cannot help: another
  // language, a microphone the person has not allowed or does not have, or a copy without Voice.
  // beforeStart runs once the backup will be tried, so the window can let go of its own microphone.
  async function startBackupDictation({
    bridge,
    language,
    error,
    beforeStart,
    onText,
    onEnded,
  }) {
    if (!bridge || language !== BACKUP_LANGUAGE || isMicrophoneProblem(error))
      return null;
    if ((await bridge.available()) !== true) return null;
    await beforeStart?.();
    let sessionId = null;
    let ended = false;
    let unsubscribe = () => {};
    const finish = () => {
      if (ended) return;
      ended = true;
      unsubscribe();
    };
    unsubscribe = bridge.onEvent((event) => {
      if (ended || (sessionId !== null && event?.sessionId !== sessionId))
        return;
      if (event?.type === "final" && typeof event.text === "string")
        onText(event.text);
      else if (event?.type === "failed" && sessionId !== null) {
        finish();
        onEnded(event.code);
      } else if (event?.type === "stopped" || event?.type === "cancelled")
        finish();
    });
    try {
      ({ sessionId } = await bridge.start());
    } catch (startError) {
      finish();
      throw startError;
    }
    return {
      async stop() {
        if (ended) return;
        try {
          await bridge.stop(sessionId);
        } finally {
          finish();
        }
      },
    };
  }

  const api = { BACKUP_LANGUAGE, startBackupDictation };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.BrightdeskSpeechBackup = api;
})();
