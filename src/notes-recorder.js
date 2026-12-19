// Records sound into the open page. The recording becomes a file of that page on this computer and is never sent.
(() => {
  'use strict';

  // A file of a page can be 10 MB. At this rate that is about 50 minutes of speech.
  const BITS = 24_000;
  const MOST_BYTES = 9.8 * 1024 * 1024;
  const KIND = 'audio/webm;codecs=opus';
  let session = null;

  const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const isSound = file => /\.(?:webm|mp3|m4a|wav|ogg)$/i.test(String(file?.fileName || ''));
  const mark = () => document.querySelectorAll('[data-notes-record]').forEach(button => button.setAttribute('aria-pressed', String(session !== null)));

  function fileName(now) {
    const day = now.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    return `Recording ${day} ${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}.${String(now.getSeconds()).padStart(2, '0')}.webm`;
  }

  function showPanel() {
    const { make, icon } = window.BrightdeskFrame;
    const button = (caption, drawing, action) => {
      const made = make('button', { type: 'button', title: caption }, [icon(drawing, 20)]);
      made.setAttribute('aria-label', caption);
      made.addEventListener('click', action);
      return made;
    };
    const pause = button('Pause recording', 'pause', () => {
      const { recorder } = session;
      const on = recorder.state === 'recording';
      if (on) recorder.pause();
      else recorder.resume();
      pause.replaceChildren(icon(on ? 'record' : 'pause', 20));
      pause.title = on ? 'Go on recording' : 'Pause recording';
      pause.setAttribute('aria-label', pause.title);
    });
    const time = make('b', { text: '0:00' });
    const panel = make('div', { className: 'notes-recorder' }, [
      make('i', { className: 'notes-recorder-light' }),
      make('div', {}, [time, make('small', { text: 'Recording · stays on this computer' })]),
      pause,
      button('Stop recording', 'stop', () => void stop())
    ]);
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Sound recording');
    document.body.append(panel);
    return { panel, time };
  }

  async function openMicrophone() {
    await window.brightdesk.armSpeechMicrophone();
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true
        }
      });
    } finally {
      await window.brightdesk.disarmSpeechMicrophone();
    }
  }

  function explain(error) {
    if (error?.name === 'NotAllowedError') return 'Brightdesk is not allowed to use the microphone. Check this computer’s privacy settings.';
    if (error?.name === 'NotFoundError') return 'No microphone was found.';
    return 'The recording could not start.';
  }

  async function start() {
    if (session || window.BrightdeskNotesLock.refuse()) return;
    const page = activeNotesPage();
    if ((page.attachments || []).length >= 20) {
      window.BrightdeskFrame.showMessage('This page already has 20 files. Use another page for the recording.');
      return;
    }
    const current = {
      notebookId: activeNotesNotebook().id,
      pageId: page.id,
      parts: [],
      bytes: 0,
      seconds: 0,
      began: new Date()
    };
    session = current;
    mark();
    try {
      await window.BrightdeskDictation.stop();
      current.sound = await openMicrophone();
    } catch (error) {
      console.warn('The recording could not start.', error);
      session = null;
      mark();
      window.BrightdeskFrame.showMessage(explain(error));
      return;
    }
    Object.assign(current, showPanel());
    current.recorder = new MediaRecorder(current.sound, {
      mimeType: KIND,
      audioBitsPerSecond: BITS
    });
    current.finished = new Promise(resolve => current.recorder.addEventListener('stop', resolve, { once: true }));
    current.recorder.addEventListener('dataavailable', ({ data }) => {
      current.parts.push(data);
      current.bytes += data.size;
      if (current.bytes > MOST_BYTES) void stop('The recording reached the longest size for one file, so it was stopped and kept');
    });
    current.sound.getAudioTracks()[0].addEventListener('ended', () => void stop('The microphone was disconnected. The recording was kept'));
    current.recorder.start(1000);
    current.ticking = setInterval(() => {
      if (current.recorder.state !== 'recording') return;
      current.seconds += 0.25;
      current.time.textContent = clock(current.seconds);
    }, 250);
    window.BrightdeskFrame.remindOnClose();
    window.BrightdeskProductWindow.addLine(
      `Sound recording started ${current.began.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, ${current.began.toLocaleDateString()}`
    );
  }

  async function keep({ parts, began, notebookId, pageId }) {
    const bytes = new Uint8Array(await new Blob(parts, { type: KIND }).arrayBuffer());
    if (!bytes.length) throw new Error('Nothing was recorded.');
    const file = await window.brightdesk.importNoteAttachment(fileName(began), bytes);
    const notebook = getNotesWorkspace().notebooks.find(item => item.id === notebookId);
    const page = notebook && window.BrightdeskNotesService.getPage(notebook, pageId);
    if (!page || (page.attachments || []).length >= 20) {
      await window.brightdesk.removeNoteAttachment(file);
      throw new Error('The page of this recording is gone.');
    }
    page.attachments = [...(page.attachments || []), file];
    persist();
    if (activeNotesPage()?.id !== pageId) return;
    renderNotesAttachments();
    window.BrightdeskProductWindow.showDetails();
  }

  async function stop(message = 'The recording is in the details of this page') {
    const current = session;
    if (!current?.recorder) return;
    // Two reasons to stop can come at the same moment. Both wait for the same ending.
    current.ending ||= (async () => {
      clearInterval(current.ticking);
      if (current.recorder.state !== 'inactive') current.recorder.stop();
      await current.finished;
      current.sound.getTracks().forEach(track => track.stop());
      current.panel.remove();
      try {
        await keep(current);
        window.BrightdeskFrame.showMessage(message);
      } catch (error) {
        console.warn('The recording could not be kept.', error);
        window.BrightdeskFrame.showMessage(`The recording could not be kept. ${error.message}`);
      } finally {
        session = null;
        mark();
        window.BrightdeskFrame.remindOnClose();
      }
    })();
    await current.ending;
  }

  function addTool(container) {
    const button = window.BrightdeskFrame.large(container, 'record', 'Record sound', () => void (session ? stop() : start()), {
      pressed: session !== null,
      hint: 'Record sound into this page, on this computer and without the internet'
    });
    button.dataset.notesRecord = 'true';
  }

  // A recording does not say how long it is until it was looked through once.
  function player(source) {
    const sound = document.createElement('audio');
    sound.controls = true;
    sound.preload = 'metadata';
    sound.addEventListener(
      'loadedmetadata',
      () => {
        if (Number.isFinite(sound.duration)) return;
        sound.addEventListener('timeupdate', () => (sound.currentTime = 0), {
          once: true
        });
        sound.currentTime = 1e9;
      },
      { once: true }
    );
    sound.src = source;
    return sound;
  }

  async function open(file) {
    const { mimeType, dataBase64 } = await window.brightdesk.readNoteSound(file);
    if (!/^audio\/[a-z0-9]+$/.test(mimeType)) throw new Error('This file is not a sound that Notes can play.');
    return player(`data:${mimeType};base64,${dataBase64}`);
  }

  window.BrightdeskNotesRecorder = Object.freeze({
    addTool,
    start,
    stop,
    open,
    isSound,
    isOn: () => session !== null
  });
})();
