// Password-protected sections on the screen: setting, changing and removing a password, the lock screen,
// and locking again by hand or after ten quiet minutes. The keys stay in the desktop process.
(() => {
  'use strict';

  const REST_MINUTES = 10;
  const { isLocked, createSealer } = window.BrightdeskNotesProtection;
  const filesOnDisk = new Set();
  let screen = null;
  let lastUse = Date.now();

  const sealer = createSealer((protection, text) => {
    const answer = window.brightdesk.sealNotes(protection, text);
    if (!answer?.protection) throw new Error(answer?.error || 'The protected section could not be locked.');
    return answer.protection;
  });
  const say = words => window.BrightdeskFrame.showMessage(words);
  const everySection = () => getNotesWorkspace().notebooks.flatMap(notebook => notebook.sections);
  const attachmentsOf = pages => pages.flatMap(page => page.attachments || []);
  const locked = () => isLocked(activeNotesSection());
  const forgetSteps = () => window.BrightdeskFrame.forgetHistory();

  // Files are locked only after the section itself is saved, so a sudden stop never leaves a file without its key.
  function sealFiles() {
    for (const section of everySection()) {
      if (!section.protection || isLocked(section)) continue;
      const files = attachmentsOf(section.pages).filter(file => !filesOnDisk.has(file.id));
      if (!files.length) continue;
      files.forEach(file => filesOnDisk.add(file.id));
      window.brightdesk.sealNoteFiles(files, section.protection).catch(error => {
        files.forEach(file => filesOnDisk.delete(file.id));
        console.warn('A file in a protected section could not be locked.', error);
      });
    }
  }

  async function releaseFiles(files) {
    files.forEach(file => filesOnDisk.delete(file.id));
    if (files.length) await window.brightdesk.releaseNoteFiles(files);
  }

  // Work is written straight away here, also with AutoSave off, because the files and the section must agree.
  function store() {
    const ok = storeDocuments();
    if (ok) window.BrightdeskFrame.markStored();
    forgetSteps();
    return ok;
  }

  function passwordField(label) {
    const { make } = window.BrightdeskFrame;
    const field = make('input', {
      type: 'password',
      autocomplete: 'off',
      required: true
    });
    field.setAttribute('aria-label', label);
    return {
      field,
      row: make('label', { className: 'notes-password-field' }, [make('span', { text: label }), field])
    };
  }

  // The box stays open with the reason when the work in it did not succeed.
  function passwordBox({ title, words, labels, action, work }) {
    const { make, dialog } = window.BrightdeskFrame;
    const fields = labels.map(passwordField);
    let busy = false;
    const box = dialog({
      title,
      content: [...words.map(text => make('p', { text })), ...fields.map(({ row }) => row)],
      action,
      onAction: () => {
        if (busy) return 'One moment…';
        busy = true;
        const problem = box.querySelector('.bd-problem');
        Promise.resolve()
          .then(() => work(...fields.map(({ field }) => field.value)))
          .then(() => box.close())
          .catch(error => {
            problem.textContent = plain(error);
          })
          .finally(() => {
            busy = false;
          });
        return 'One moment…';
      }
    });
    fields[0].field.focus();
  }

  // Messages from the desktop process arrive with a technical beginning.
  const plain = error => String(error?.message || error).replace(/^Error invoking remote method '[^']*': (?:Error: )?/, '');

  function same(one, two) {
    if (!one) throw new Error('Type a password.');
    if (one !== two) throw new Error('The two passwords are not the same.');
  }

  function setPassword() {
    const section = activeNotesSection();
    if (section.protection) return changePassword();
    passwordBox({
      title: `Protect “${section.title}” with a password`,
      words: [
        'Its pages and files are encrypted on this computer. A forgotten password cannot be recovered, not even by Brightdesk.',
        'Pages that were deleted earlier stay in the recycle bin, and backups made before today’s change keep the section, without a password.'
      ],
      labels: ['Password', 'Type it again'],
      action: 'Protect',
      work: async (password, again) => {
        same(password, again);
        saveActiveNotesPage();
        section.protection = await window.brightdesk.protectNotes(password);
        if (!store()) {
          const { protection } = section;
          delete section.protection;
          await window.brightdesk.lockNotes(protection);
          throw new Error('The section could not be saved, so it has no password yet.');
        }
        sealFiles();
        renderNotesWorkspace();
        say(`${section.title} now has a password`);
      }
    });
  }

  const rightPassword = (section, password) => window.brightdesk.unlockNotes(sealer.current(section), password);

  function changePassword() {
    const section = activeNotesSection();
    if (!section.protection || isLocked(section)) return say(section.protection ? 'Open the section first.' : 'This section has no password.');
    passwordBox({
      title: `Change the password of “${section.title}”`,
      words: [],
      labels: ['Password now', 'New password', 'Type the new one again'],
      action: 'Change',
      work: async (now, password, again) => {
        same(password, again);
        await rightPassword(section, now);
        const before = section.protection;
        section.protection = await window.brightdesk.changeNotesPassword(sealer.current(section), password);
        if (!store()) {
          section.protection = before;
          throw new Error('The new password could not be saved. The old one still works.');
        }
        say('Password changed');
      }
    });
  }

  function removePassword() {
    const section = activeNotesSection();
    if (!section.protection) return say('This section has no password.');
    passwordBox({
      title: `Remove the password of “${section.title}”`,
      words: ['Anyone who uses this computer can then read the section.'],
      labels: ['Password'],
      action: 'Remove',
      work: async password => {
        if (isLocked(section)) await openSection(section, password);
        else await rightPassword(section, password);
        saveActiveNotesPage();
        await releaseFiles(attachmentsOf(section.pages));
        const { protection } = section;
        delete section.protection;
        if (!store()) {
          section.protection = protection;
          throw new Error('The change could not be saved, so the section still has its password.');
        }
        await window.brightdesk.lockNotes(protection);
        renderNotesWorkspace();
        say(`${section.title} has no password any more`);
      }
    });
  }

  async function openSection(section, password) {
    const text = await window.brightdesk.unlockNotes(section.protection, password);
    sealer.open(section, text);
    const workspace = getNotesWorkspace();
    if (workspace.activeSectionId === section.id) workspace.activePageId = section.pages[0].id;
    lastUse = Date.now();
    forgetSteps();
  }

  async function lockSections(sections) {
    const open = sections.filter(section => section.protection && !isLocked(section));
    if (!open.length) return 0;
    await window.BrightdeskNotesRecorder.stop();
    if (open.includes(activeNotesSection())) saveActiveNotesPage();
    for (const section of open) {
      sealer.lock(section);
      await window.brightdesk.lockNotes(section.protection);
    }
    window.BrightdeskNotesPartsWindow.forget();
    persist();
    forgetSteps();
    renderNotesWorkspace();
    return open.length;
  }

  async function lockAll() {
    const count = await lockSections(everySection());
    say(count ? `${count} ${count === 1 ? 'section is' : 'sections are'} locked` : 'No protected section is open');
  }

  /* ---------- the lock screen ---------- */
  function buildScreen() {
    const { make, icon } = window.BrightdeskFrame;
    const title = make('h2');
    const { field, row } = passwordField('Password');
    const problem = make('p', { className: 'bd-problem' });
    problem.setAttribute('role', 'alert');
    const open = make('button', {
      type: 'submit',
      className: 'is-main',
      text: 'Open section'
    });
    const form = make('form', {}, [row, problem, open]);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (open.disabled) return;
      open.disabled = true;
      problem.textContent = 'One moment…';
      try {
        await openSection(activeNotesSection(), field.value);
        problem.textContent = '';
        renderNotesWorkspace();
        window.BrightdeskNotesWords.readAll();
      } catch (error) {
        problem.textContent = plain(error);
        field.select();
      } finally {
        open.disabled = false;
      }
    });
    const element = make('section', { className: 'notes-lock-screen', hidden: true }, [
      icon('lock', 44),
      title,
      make('p', { text: 'This section is protected with a password.' }),
      form
    ]);
    element.setAttribute('aria-label', 'Locked section');
    document.querySelector('.notes-editor-panel').append(element);
    return { element, title, field, problem };
  }

  // Runs each time the window is drawn again.
  function arrange() {
    screen ||= buildScreen();
    const hide = locked();
    const wasHidden = screen.element.hidden;
    $('notes-wrap').classList.toggle('is-locked-section', hide);
    screen.element.hidden = !hide;
    if (!hide) {
      screen.field.value = '';
      return;
    }
    screen.title.textContent = activeNotesSection().title;
    if (wasHidden) {
      screen.field.value = '';
      screen.problem.textContent = '';
      screen.field.focus();
    }
  }

  function start() {
    ['pointerdown', 'keydown', 'wheel'].forEach(kind =>
      document.addEventListener(
        kind,
        () => {
          lastUse = Date.now();
        },
        { capture: true, passive: true }
      )
    );
    setInterval(() => {
      if (Date.now() - lastUse < REST_MINUTES * 60_000 || window.BrightdeskNotesRecorder.isOn()) return;
      lastUse = Date.now();
      void lockSections(everySection());
    }, 20_000);
  }

  function addTools(toolbar) {
    const { group, large, menu } = window.BrightdeskFrame;
    const box = group(toolbar, 'Password');
    large(
      box,
      'lock',
      'Password',
      button => {
        const has = Boolean(activeNotesSection().protection);
        menu(
          button,
          'Password',
          has
            ? [
                { caption: 'Change password…', pick: changePassword },
                { caption: 'Remove password…', pick: removePassword },
                {
                  caption: 'Lock this section',
                  pick: () => void lockSections([activeNotesSection()])
                }
              ]
            : [{ caption: 'Set password…', pick: setPassword }]
        );
      },
      { menu: true, hint: 'Protect this section with a password' }
    );
    large(box, 'lockAll', 'Lock all', () => void lockAll(), {
      hint: 'Lock every protected section that is open (Ctrl+Alt+L)'
    });
  }

  // True when nothing may be added here now. The person is told why.
  function refuse() {
    if (!locked()) return false;
    say('This section is locked. Type its password first.');
    return true;
  }

  window.BrightdeskNotesLock = Object.freeze({
    saved: docs => sealer.sealed(docs),
    // Other work was opened, so nothing known about the old sections counts any more.
    forget() {
      sealer.forget();
      filesOnDisk.clear();
    },
    sealFiles,
    releaseFiles,
    lockNotebook: notebook => lockSections(notebook.sections),
    lockAll,
    lockQuietly: () => lockSections(everySection()),
    setPassword,
    isLocked,
    refuse,
    arrange,
    addTools,
    start
  });
})();
