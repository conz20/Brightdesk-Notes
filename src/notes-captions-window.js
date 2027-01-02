// Live captions: a bar that shows what is said near this computer as text.
// It uses the speech files of Dictate, on this computer. Sound is never kept, and words only when the person puts them on the page.
(() => {
  "use strict";

  const SHOWN = 3;
  const MOST_KEPT = 5000;
  const SIZES = ["18px", "24px", "32px"];
  const SIZE_KEY = "brightdesk-notes-captions-size";
  let session = null;

  const mark = () =>
    document
      .querySelectorAll("[data-notes-captions]")
      .forEach((button) =>
        button.setAttribute("aria-pressed", String(session !== null)),
      );

  function readSize() {
    try {
      return Math.max(0, SIZES.indexOf(localStorage.getItem(SIZE_KEY)));
    } catch {
      return 0;
    }
  }

  function showBar(changeLanguage) {
    const { make, icon } = window.BrightdeskFrame;
    const button = (caption, drawing, action) => {
      const made = make("button", { type: "button", title: caption }, [
        icon(drawing, 18),
      ]);
      made.setAttribute("aria-label", caption);
      // The cursor stays where the person is writing.
      made.addEventListener("mousedown", (event) => event.preventDefault());
      made.addEventListener("click", action);
      return made;
    };
    const lines = make("div", { className: "notes-captions-lines" });
    lines.setAttribute("role", "log");
    lines.dataset.ownWords = "";
    lines.dir = "auto";
    const state = make("small", { text: "Getting ready…" });
    state.setAttribute("role", "status");
    const picker =
      window.BrightdeskDictationLanguages.createPicker(changeLanguage);
    picker.disabled = true;
    const keep = button("Put on page", "page", putOnPage);
    keep.disabled = true;
    const size = button("Text size", 'zoomIn', () => {
      const next =
        SIZES[(SIZES.indexOf(lines.style.fontSize) + 1) % SIZES.length];
      lines.style.fontSize = next;
      try {
        localStorage.setItem(SIZE_KEY, next);
      } catch {
        // The size still works until the window closes.
      }
    });
    lines.style.fontSize = SIZES[readSize()];
    const light = make("i", { className: "notes-captions-light" });
    const foot = make("div", { className: "notes-captions-foot" }, [
      light,
      state,
      make("small", { text: "Stays on this computer" }),
      picker,
      size,
      keep,
      button("Close", "close", () => stop()),
    ]);
    const bar = make("div", { id: "notes-captions" }, [lines, foot]);
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Live captions");
    document.body.append(bar);
    return { bar, lines, state, picker, keep, light };
  }

  function add(current, words) {
    current.kept.push(words);
    if (current.kept.length > MOST_KEPT) current.kept.shift();
    const line = window.BrightdeskFrame.make("p", { text: words });
    line.lang = current.picker.value;
    current.lines.append(line);
    while (current.lines.children.length > SHOWN)
      current.lines.firstElementChild.remove();
    current.keep.disabled = false;
  }

  // One paragraph at the end of the page. What was put there once is not put there again.
  function putOnPage() {
    if (!session?.kept.length || window.BrightdeskNotesPage.refuse()) return;
    const { spaceBefore } = window.BrightdeskSpeechSegmenter;
    const words = session.kept.reduce(
      (before, phrase) => before + spaceBefore(before, phrase) + phrase,
      "",
    );
    const editor = document.getElementById("notes-editor");
    const paragraph = document.createElement("p");
    paragraph.textContent = words;
    editor.focus();
    const selection = document.getSelection();
    selection.selectAllChildren(editor);
    selection.collapseToEnd();
    document.execCommand("insertHTML", false, paragraph.outerHTML);
    saveActiveNotesPage();
    session.kept = [];
    session.keep.disabled = true;
  }

  async function openMicrophone(current) {
    await window.brightdesk.armSpeechMicrophone();
    try {
      current.sound = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: true,
        },
      });
    } finally {
      await window.brightdesk.disarmSpeechMicrophone();
    }
    // The bar can be closed while the computer asks about the microphone.
    if (current.ending) return closeMicrophone(current);
    const { SAMPLE_RATE } = window.BrightdeskSpeechSegmenter;
    current.context = new AudioContext({ sampleRate: SAMPLE_RATE });
    await current.context.audioWorklet.addModule(
      "frame/speech-capture-worklet.js",
    );
    if (current.ending) return undefined;
    const capture = new AudioWorkletNode(
      current.context,
      "brightdesk-speech-capture",
      { numberOfOutputs: 0 },
    );
    capture.port.onmessage = ({ data }) => {
      if (!current.ending)
        current.light.style.setProperty(
          "--level",
          String(Math.min(1, current.segmenter.push(data) * 12)),
        );
    };
    current.context.createMediaStreamSource(current.sound).connect(capture);
    current.sound
      .getAudioTracks()[0]
      .addEventListener("ended", () =>
        stop("The microphone was disconnected."),
      );
    return undefined;
  }

  function closeMicrophone(current) {
    current.sound?.getTracks().forEach((track) => track.stop());
    current.sound = null;
    if (current.context?.state !== "closed") void current.context?.close();
  }

  function explain(error) {
    if (error?.name === "NotAllowedError")
      return "Brightdesk is not allowed to use the microphone. Check this computer’s privacy settings.";
    if (error?.name === "NotFoundError") return "No microphone was found.";
    if (/speech files are missing/.test(error?.message))
      return "The speech files are missing from this copy.";
    return "Live captions could not start";
  }

  async function begin() {
    // Dictate and captions share one speech service, so only one of them listens.
    await window.BrightdeskDictation.stop();
    if (session) return;
    const current = {
      ...showBar((language) => changeLanguage(language)),
      kept: [],
      writing: Promise.resolve(),
      ending: false,
    };
    session = current;
    mark();
    const say = (words) => {
      if (!current.ending) current.state.textContent = words;
    };
    const ready = () => {
      if (current.ending) return;
      current.picker.disabled = false;
      say("Listening…");
    };
    const changeLanguage = (language) => {
      current.segmenter.flush();
      current.picker.disabled = true;
      current.writing = current.writing
        .then(() => {
          if (current.ending) return null;
          say("Getting ready…");
          return window.brightdesk.startSpeech(language);
        })
        .then(ready)
        .catch((error) => fail(error));
    };
    const fail = (error) => {
      if (current.ending) return;
      console.warn("Live captions could not start.", error);
      stop(explain(error));
    };
    current.segmenter = window.BrightdeskSpeechSegmenter.createSegmenter({
      onPhrase: (samples) => {
        // Captions are shown in the order the words were said.
        current.writing = current.writing
          .then(() =>
            current.ending ? "" : window.brightdesk.recogniseSpeech(samples),
          )
          .then((words) => {
            // "New line" is an instruction for Dictate only. Here it is just something that was said.
            const phrase = window.BrightdeskSpeechSegmenter.readPhrase(words);
            if (current.ending || !(phrase.text || phrase.command)) return;
            add(current, phrase.text || String(words).trim());
          })
          .catch((error) => {
            if (!current.ending)
              console.warn("A caption could not be written.", error);
          });
      },
    });
    // The microphone comes first: it may only open shortly after the click, and the speech files can take longer than that.
    // What is said in the meantime waits for the speech files.
    let begun;
    current.writing = new Promise(resolve => (begun = resolve));
    try {
      await openMicrophone(current);
      if (current.ending) return;
      await window.brightdesk.startSpeech(current.picker.value);
      // The bar was closed while the speech files were loading, and nothing else took over.
      if (current.ending && !current.leavesSpeech && !session) await window.brightdesk.stopSpeech();
      ready();
    } catch (error) {
      fail(error);
    } finally {
      begun();
    }
  }

  function stop(message, leavesSpeech = false) {
    const current = session;
    if (!current) return;
    session = null;
    current.ending = true;
    current.leavesSpeech = leavesSpeech;
    closeMicrophone(current);
    current.bar.remove();
    mark();
    if (!leavesSpeech) void window.brightdesk.stopSpeech();
    if (message) window.BrightdeskFrame.showMessage(message);
  }

  // Dictate starts the speech service for itself, so captions must not stop it afterwards.
  document.addEventListener(
    "click",
    (event) => {
      if (session && event.target.closest?.("[data-bd-dictate]"))
        stop("", true);
    },
    true,
  );

  function addTool(container) {
    const button = window.BrightdeskFrame.large(
      container,
      'speak',
      "Live captions",
      () => (session ? stop() : void begin()),
      {
        pressed: session !== null,
        hint: "Shows what is said near this computer as text, without the internet",
      },
    );
    button.querySelector("svg").innerHTML =
      '<path d="M3 5h18v14H3zM10 10.5a2 2 0 1 0 0 3M17 10.500a2 2 0 1 0 0 3"/>';
    button.dataset.notesCaptions = "true";
  }

  window.BrightdeskNotesCaptions = Object.freeze({
    addTool,
    stop,
    isOn: () => session !== null,
  });
})();
