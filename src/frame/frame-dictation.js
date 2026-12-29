// Dictate for the shared Brightdesk window. Sound becomes words on this computer and is never stored or sent.
(() => {
  'use strict';

  const { SAMPLE_RATE, createSegmenter, readPhrase, spaceBefore } = window.BrightdeskSpeechSegmenter;
  let session = null;

  const mark = () => document.querySelectorAll('[data-bd-dictate]').forEach(button => button.setAttribute('aria-pressed', String(session !== null)));

  function showPanel(changeLanguage) {
    const { make, icon } = window.BrightdeskFrame;
    const button = make('button', { type: 'button', title: 'Stop dictating' }, [icon('microphone', 24)]);
    button.setAttribute('aria-label', 'Stop dictating');
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => void stop());
    const message = make('b', { text: 'Getting ready…' });
    message.setAttribute('role', 'status');
    const picker = window.BrightdeskDictationLanguages.createPicker(changeLanguage);
    picker.disabled = true;
    const panel = make('div', { id: 'bd-dictation' }, [button, make('div', {}, [message, make('small', { text: 'Stays on this computer' })]), picker]);
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Dictation');
    document.body.append(panel);
    return { panel, message, button, picker };
  }

  async function openMicrophone(current) {
    await window.brightdesk.armSpeechMicrophone();
    try {
      current.sound = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true
        }
      });
    } finally {
      await window.brightdesk.disarmSpeechMicrophone();
    }
    current.context = new AudioContext({ sampleRate: SAMPLE_RATE });
    await current.context.audioWorklet.addModule('frame/speech-capture-worklet.js');
    const capture = new AudioWorkletNode(current.context, 'brightdesk-speech-capture', { numberOfOutputs: 0 });
    capture.port.onmessage = ({ data }) => current.button.style.setProperty('--level', String(Math.min(1, current.segmenter.push(data) * 12)));
    current.context.createMediaStreamSource(current.sound).connect(capture);
    current.sound.getAudioTracks()[0].addEventListener('ended', () => void stop('The microphone was disconnected.'));
  }

  async function closeMicrophone(current) {
    current.sound?.getTracks().forEach(track => track.stop());
    current.sound = null;
    await current.context?.close();
    current.context = null;
  }

  function explain(error) {
    if (error?.name === 'NotAllowedError') return 'Brightdesk is not allowed to use the microphone. Check this computer’s privacy settings.';
    if (error?.name === 'NotFoundError') return 'No microphone was found.';
    if (/speech files are missing/.test(error?.message)) return 'The speech files are missing from this copy.';
    return 'Dictation could not start.';
  }

  // type(phrase) receives { text } or { command: 'line' | 'paragraph' }.
  async function begin(type) {
    const current = {
      ...showPanel(language => changeLanguage(language)),
      typing: Promise.resolve(),
      ending: false
    };
    session = current;
    mark();
    const say = words => {
      if (!current.ending) current.message.textContent = words;
    };
    // What was already said is typed in the old language first.
    const changeLanguage = language => {
      current.segmenter.flush();
      current.picker.disabled = true;
      current.typing = current.typing
        .then(() => {
          if (current.ending) return null;
          say('Getting ready…');
          return window.brightdesk.startSpeech(language);
        })
        .then(() => {
          if (current.ending) return;
          current.picker.disabled = false;
          say('Listening…');
        })
        .catch(error => {
          console.warn('The dictation language could not be changed.', error);
          void stop(explain(error));
        });
    };
    current.segmenter = createSegmenter({
      onPhrase: samples => {
        say('Writing…');
        // Phrases are typed in the order they were said.
        current.typing = current.typing
          .then(() => window.brightdesk.recogniseSpeech(samples))
          .then(words => {
            const phrase = readPhrase(words);
            if (phrase.text || phrase.command) type(phrase);
            say('Listening…');
          })
          .catch(error => {
            console.warn('A phrase could not be written.', error);
            say('That was missed. Say it again.');
          });
      }
    });
    try {
      await openMicrophone(current);
      await window.brightdesk.startSpeech(current.picker.value);
      say('Listening…');
      if (!current.ending) current.picker.disabled = false;
    } catch (error) {
      if (!current.ending && (await startBackup(current, type, say, error))) return;
      console.warn('Dictation could not start.', error);
      await stop(explain(error));
    }
  }

  // Brightdesk Voice takes over, in English, when this window's own speech service cannot start.
  async function startBackup(current, type, say, error) {
    try {
      current.backup = await window.BrightdeskSpeechBackup.startBackupDictation({
        bridge: window.brightdesk.speechBackup,
        language: current.picker.value,
        error,
        beforeStart: () => closeMicrophone(current),
        onText: words => {
          const phrase = readPhrase(words);
          if (phrase.text || phrase.command) current.typing = current.typing.then(() => type(phrase));
          say('Listening…');
        },
        onEnded: () => void stop()
      });
    } catch (backupError) {
      console.warn('Brightdesk Voice could not take over dictation.', backupError);
      return false;
    }
    if (!current.backup) return false;
    // The person may have pressed Stop while Voice was starting.
    if (current.ending) await current.backup.stop().catch(() => {});
    else say('Listening…');
    return true;
  }

  async function stop(message = 'Dictation stopped') {
    const current = session;
    if (!current || current.ending) return;
    current.ending = true;
    current.picker.disabled = true;
    current.message.textContent = 'Finishing…';
    current.sound?.getTracks().forEach(track => track.stop());
    current.segmenter.flush();
    await current.backup?.stop().catch(backupError => console.warn('Brightdesk Voice did not stop cleanly.', backupError));
    await current.typing;
    await current.context?.close();
    await window.brightdesk.stopSpeech();
    current.panel.remove();
    session = null;
    mark();
    window.BrightdeskFrame.showMessage(message);
  }

  // Types into the box the person last clicked, the way a keyboard would.
  let lastField = null;
  document.addEventListener('focusin', event => {
    if (event.target.matches('textarea, input:is([type="text"], [type="search"], :not([type])), [contenteditable="true"]')) lastField = event.target;
  });

  function typeIntoField({ text, command }) {
    if (!lastField?.isConnected || lastField.disabled || lastField.readOnly) {
      window.BrightdeskFrame.showMessage('Click where the words should go, then speak.');
      return;
    }
    if (document.activeElement !== lastField) lastField.focus();
    if (command) {
      if (lastField.matches('textarea, [contenteditable="true"]')) document.execCommand('insertText', false, command === 'paragraph' ? '\n\n' : '\n');
      return;
    }
    const before = lastField.isContentEditable ? '' : lastField.value.slice(0, lastField.selectionStart);
    document.execCommand('insertText', false, spaceBefore(before, text) + text);
  }

  function addTool(container, type = typeIntoField, size = 'large') {
    const button = window.BrightdeskFrame.tool(container, {
      icon: 'microphone',
      caption: 'Dictate',
      hint: 'Speak and Brightdesk types it, on this computer and without the internet',
      size,
      pressed: session !== null,
      action: () => void (session ? stop() : begin(type))
    });
    button.dataset.bdDictate = 'true';
  }

  window.BrightdeskDictation = Object.freeze({ addTool, stop });
})();
