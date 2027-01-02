// The shared Brightdesk window: title bar, AutoSave switch, tabs, menus, Share, light and dark, and command search.
// Each product gives it a few functions through start(). Nothing here runs on load.
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const THEMES = [
    ['light', 'Light'],
    ['dark', 'Dark'],
    ['system', 'Match my computer']
  ];
  const THEME_KEY = 'brightdesk-window-theme';
  const AUTOSAVE_KEY = 'brightdesk-autosave';
  let systemDark = null;
  let product = null;
  let autosave = null;
  let saveWord = '';
  let saveWordTimer = null;
  let notSaved = false;
  let saveFailed = false;
  let fileArea = null;
  let history = null;

  function make(tag, { text, ...properties } = {}, children = []) {
    const element = Object.assign(document.createElement(tag), properties);
    if (text !== undefined) element.textContent = text;
    element.append(...children);
    return element;
  }

  const icon = (name, size) => window.BrightdeskFrameIcons.createIcon(name, size);

  /* ---------- light and dark ---------- */
  const currentTheme = () => {
    const stored = localStorage.getItem(THEME_KEY);
    return THEMES.some(([id]) => id === stored) ? stored : 'light';
  };
  const isDark = () => currentTheme() === 'dark' || (currentTheme() === 'system' && systemDark.matches);

  function applyTheme() {
    document.documentElement.classList.toggle('bd-dark', isDark());
    // The font boxes look at the colour behind them when their value is set. Wait until the colours have faded over.
    setTimeout(() => {
      for (const box of document.querySelectorAll('.bd-font-menu')) {
        const select = box.previousElementSibling;
        if (select?.matches('select')) select.value = `${select.value}`;
      }
    }, 300);
    void window.brightdesk.setTitleBarDark(isDark()).catch(error => console.warn('The window buttons could not be recoloured.', error));
  }

  function openAppearanceMenu(button) {
    menu(
      button,
      'Appearance',
      THEMES.map(([id, caption]) => ({ caption, current: currentTheme() === id, pick: () => setTheme(id) }))
    );
  }

  const SWITCH_TIME = 520;
  const SWITCH_PACE = 'cubic-bezier(.45, 0, .55, 1)';

  // The new look sweeps across the window, so for a moment it is half light and half dark.
  function switchLook() {
    // The ribbon is drawn at once: drawn later, a button could go away while it is being clicked.
    product.renderRibbon();
    const same = isDark() === document.documentElement.classList.contains('bd-dark');
    if (same || !document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyTheme();
      return;
    }
    turnHalfIcon();
    const sweep = document.startViewTransition(() => {
      applyTheme();
      // Colours that fade by themselves would blur the edge of the sweep.
      document.getAnimations().forEach(fade => {
        if (fade instanceof CSSTransition) fade.finish();
      });
    });
    passClicksOn(sweep);
    sweep.ready.then(
      () => {
        const timing = { duration: SWITCH_TIME, easing: SWITCH_PACE, fill: 'both' };
        const still = { opacity: [1, 1], mixBlendMode: ['normal', 'normal'] };
        const move = (part, steps) => document.documentElement.animate(steps, { ...timing, pseudoElement: `::view-transition${part}` });
        const moves = [
          move('-old(root)', still),
          move('-new(root)', { ...still, clipPath: ['inset(0 100% 0 0)', 'inset(0 0 0 0)'] })
        ];
        void sweep.finished.then(() => moves.forEach(item => item.cancel()));
      },
      // A second click, or a hidden window, ends the sweep early. The look has changed all the same.
      () => {}
    );
  }

  // While the look sweeps, a picture of the window lies over it and catches every click.
  // So a press ends the sweep at once, and the click goes to what is under it.
  function passClicksOn(sweep) {
    const root = document.documentElement;
    const done = new AbortController();
    let pressed = false;
    window.addEventListener(
      'mousedown',
      event => {
        if (event.target !== root) return;
        // Keep the place in the page while a button is used.
        event.preventDefault();
        pressed = true;
        sweep.skipTransition();
      },
      { capture: true, signal: done.signal }
    );
    window.addEventListener(
      'click',
      event => {
        if (!pressed) return;
        done.abort();
        event.stopImmediatePropagation();
        void sweep.finished.then(() => document.elementFromPoint(event.clientX, event.clientY)?.click());
      },
      { capture: true, signal: done.signal }
    );
    void sweep.finished.then(() => {
      if (!pressed) done.abort();
    });
  }

  const halfIcon = () => document.querySelector('.bd-theme-half svg');
  const halfTurn = dark => `rotate(${dark ? 180 : 0}deg)`;

  function turnHalfIcon() {
    halfIcon()?.animate({ transform: [halfTurn(!isDark()), halfTurn(isDark())] }, { duration: SWITCH_TIME, easing: SWITCH_PACE });
  }

  function setTheme(theme) {
    localStorage.setItem(THEME_KEY, theme);
    switchLook();
  }

  /* ---------- AutoSave ---------- */
  function showSaveState({ enabled, unsaved, failed }) {
    $('bd-autosave').setAttribute('aria-checked', String(enabled));
    $('bd-autosave-word').textContent = enabled ? 'On' : 'Off';
    notSaved = unsaved;
    saveFailed = failed;
    saveWord = failed ? 'Could not save locally' : unsaved ? 'Not saved' : 'Saved on this device';
    $('save-status').textContent = saveWord;
    remindOnClose();
  }

  // Work that is still going on, such as a recording, also asks for a moment before the window closes.
  function remindOnClose() {
    void window.brightdesk
      .setUnsavedChanges(notSaved || product.isBusy?.() === true, saveFailed)
      .catch(error => console.warn('The close reminder could not be updated.', error));
  }

  // Short messages share the place of the save state, so the save state comes back after a moment.
  function showMessage(message) {
    $('save-status').textContent = message;
    clearTimeout(saveWordTimer);
    saveWordTimer = setTimeout(() => {
      $('save-status').textContent = saveWord;
    }, 4000);
  }

  /* ---------- ribbon pieces ---------- */
  function tool(container, { icon: drawing, mark, markClass = '', caption, hint = caption, size = 'icon', action, pressed, menu, disabled }) {
    const button = make('button', {
      type: 'button',
      className: `bd-tool bd-tool-${size}`,
      title: hint
    });
    if (drawing) button.append(icon(drawing, size === 'large' ? 25 : 17));
    if (mark) {
      const sign = make('span', {
        className: `bd-mark ${markClass}`,
        text: mark
      });
      sign.setAttribute('aria-hidden', 'true');
      button.append(sign);
    }
    if (size === 'icon') button.setAttribute('aria-label', caption);
    else button.append(make('span', { className: 'bd-caption', text: caption }));
    if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
    if (menu) {
      button.classList.add('has-menu');
      button.setAttribute('aria-haspopup', 'true');
    }
    button.disabled = disabled === true;
    // Keep the place in the document while the button is used.
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => action(button));
    container.append(button);
    return button;
  }

  const large = (container, drawing, caption, action, more = {}) => tool(container, { icon: drawing, caption, size: 'large', action, ...more });

  function group(toolbar, label) {
    const commands = make('div', { className: 'bd-group-tools' });
    const box = make('div', { className: 'bd-group' }, [commands, make('span', { className: 'bd-group-label', text: label })]);
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', label);
    toolbar.append(box);
    return commands;
  }

  function stack(container, className = 'bd-stack') {
    const place = make('div', { className });
    container.append(place);
    return place;
  }

  function choice(container, { caption, choices, value, width, pick }) {
    const select = make('select', { className: 'bd-select', title: caption });
    select.setAttribute('aria-label', caption);
    select.append(...choices.map(([id, text]) => make('option', { value: id, text })));
    select.value = value;
    if (width) select.style.width = `${width}px`;
    select.addEventListener('change', () => pick(select.value));
    container.append(select);
    return select;
  }

  function menu(button, label, choices, className = '') {
    document.querySelector('.bd-menu')?.remove();
    const list = make('div', {
      className: `bd-menu ${className}`,
      popover: 'auto'
    });
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', label);
    choices.forEach(({ caption, swatch, current, own, pick }) => {
      const item = make('button', { type: 'button' });
      // Words that somebody typed are never translated.
      if (own) item.dataset.ownWords = '';
      if (swatch !== undefined) {
        const chip = make('span', { className: 'bd-swatch' });
        chip.style.background = swatch || 'transparent';
        item.append(chip);
      }
      item.append(caption);
      if (current) item.setAttribute('aria-current', 'true');
      item.addEventListener('mousedown', event => event.preventDefault());
      item.addEventListener('click', () => {
        list.hidePopover();
        pick();
      });
      list.append(item);
    });
    list.addEventListener('toggle', event => {
      if (event.newState === 'closed') list.remove();
    });
    document.body.append(list);
    window.BrightdeskWindowWords.show(list);
    list.showPopover();
    const place = button.getBoundingClientRect();
    list.style.left = `${Math.max(6, Math.min(place.left, window.innerWidth - list.offsetWidth - 6))}px`;
    list.style.top = `${Math.min(place.bottom + 4, window.innerHeight - list.offsetHeight - 6)}px`;
    list.querySelector('button')?.focus();
    return list;
  }

  function dialog({ title, content, action, onAction }) {
    const box = make('dialog', { className: 'bd-dialog' });
    box.setAttribute('aria-label', title);
    const problem = make('p', { className: 'bd-problem' });
    problem.setAttribute('role', 'alert');
    const cancel = make('button', {
      type: 'button',
      text: action ? 'Cancel' : 'Close'
    });
    cancel.addEventListener('click', () => box.close());
    const buttons = make('div', { className: 'bd-dialog-buttons' }, [cancel]);
    if (action) buttons.append(make('button', { type: 'submit', className: 'is-main', text: action }));
    const form = make('form', { method: 'dialog' }, [make('h2', { text: title }), ...content, problem, buttons]);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const answer = onAction?.();
      if (typeof answer === 'string') {
        problem.textContent = answer;
        return;
      }
      box.close();
    });
    box.append(form);
    box.addEventListener('close', () => box.remove());
    document.body.append(box);
    box.showModal();
    return box;
  }

  // Asks for a name or a short text. Answers null when the person cancels.
  function ask(title, value = '', { lines = 1, action = 'OK' } = {}) {
    // The place in the text is kept, because the question box takes the cursor away.
    const selection = window.getSelection();
    const place = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    const writing = document.activeElement;
    return new Promise(resolve => {
      let answer = null;
      const field = lines > 1 ? make('textarea', { value, rows: lines }) : make('input', { type: 'text', value });
      field.setAttribute('aria-label', title);
      const box = dialog({
        title,
        content: [field],
        action,
        onAction: () => {
          answer = field.value;
        }
      });
      box.addEventListener('close', () => {
        if (place?.startContainer.isConnected && writing?.isContentEditable) {
          writing.focus();
          selection.removeAllRanges();
          selection.addRange(place);
        }
        resolve(answer);
      });
      field.focus();
      field.select();
    });
  }

  /* ---------- paper and PDF ---------- */
  const subject = () => product.subject?.() || $('doc-title').value;

  // Paper and PDF show the work itself, without the window around it.
  function preparePrint() {
    document.getElementById('bd-print')?.remove();
    const page = make('article', { id: 'bd-print', hidden: true }, product.printed());
    document.body.append(page);
  }

  async function savePdf() {
    if (product.savePdf) return product.savePdf();
    const result = await window.brightdesk.exportPdf({ title: subject() });
    if (result?.canceled === true) return false;
    showMessage('PDF saved');
    return true;
  }

  const printTable = (headings, rows) =>
    make('table', {}, [
      make('thead', {}, [
        make(
          'tr',
          {},
          headings.map(text => make('th', { text }))
        )
      ]),
      make(
        'tbody',
        {},
        rows.map(row =>
          make(
            'tr',
            {},
            row.map(text => make('td', { text: String(text ?? '') }))
          )
        )
      )
    ]);

  /* ---------- email ---------- */
  async function email(asPdf) {
    try {
      if (asPdf && !(await savePdf())) return;
      const { shortened } = await window.brightdesk.composeEmail({
        subject: subject(),
        body: asPdf ? '' : product.emailText(),
        showPdf: asPdf
      });
      showMessage(asPdf ? 'Drag the PDF into your new email' : shortened ? 'Email opened. It was too long, so only the start is in it' : 'Email opened');
    } catch (error) {
      showMessage('No email program could be opened on this computer.');
      console.warn(error);
    }
  }

  /* ---------- tabs row ---------- */
  const exportItem = () =>
    product.exportCaption ? [{ caption: product.exportCaption, pick: () => (product.exportFile ? product.exportFile() : $('export-button').click()) }] : [];

  // With AutoSave off, work that is not saved is never replaced without asking.
  async function finishWork() {
    if (!notSaved) return true;
    const agreed = await new Promise(resolve => {
      let answer = false;
      const box = dialog({
        title: 'Save your changes first?',
        content: [make('p', { text: 'This document has changes that are not saved yet.' })],
        action: 'Save and go on',
        onAction: () => {
          answer = true;
        }
      });
      box.addEventListener('close', () => resolve(answer));
    });
    return agreed && save();
  }

  function openShareMenu(button) {
    menu(button, 'Share', [
      { caption: 'Email as text', pick: () => void email(false) },
      { caption: 'Email as PDF', pick: () => void email(true) },
      { caption: 'Save as PDF', pick: () => void savePdf() },
      ...exportItem()
    ]);
  }

  /* ---------- command search ---------- */
  function findCommands(words) {
    const { say } = window.BrightdeskWindowWords;
    const open = product.currentTab();
    const found = [];
    product.tabs().forEach(([id, name]) => {
      product.openTab(id);
      document.querySelectorAll('#toolbar .bd-tool:not(:disabled)').forEach((button, index) => {
        const english = button.getAttribute('aria-label') || button.querySelector('.bd-caption')?.textContent || '';
        const caption = say(english);
        // Found by its name in this language and by its English name.
        if ([caption, english].some(one => one.toLowerCase().includes(words)) && !found.some(item => item.caption === caption)) found.push({ caption, name: say(name), id, index });
      });
    });
    product.openTab(open);
    return found.slice(0, 8);
  }

  function arrangeSearch() {
    // Products with one list to look through keep their own search box, moved to the title bar.
    if (product.searchBox) {
      const own = $(product.searchBox);
      own.classList.add('bd-search');
      return own;
    }
    const input = make('input', {
      id: 'bd-search',
      className: 'bd-search',
      type: 'search',
      placeholder: 'Search commands',
      autocomplete: 'off'
    });
    input.setAttribute('aria-label', 'Search commands');
    const run = ({ id, index }) => {
      input.value = '';
      product.openTab(id);
      document.querySelectorAll('#toolbar .bd-tool:not(:disabled)')[index].click();
    };
    input.addEventListener('input', () => {
      document.querySelector('.bd-menu')?.remove();
      const words = input.value.trim().toLowerCase();
      if (words.length < 2) return;
      const found = findCommands(words);
      if (!found.length) return;
      menu(
        input,
        'Commands',
        found.map(item => ({
          caption: `${item.caption}  ·  ${item.name}`,
          pick: () => run(item)
        }))
      );
      input.focus();
    });
    input.addEventListener('keydown', event => {
      const first = document.querySelector('.bd-menu button');
      if (event.key === 'Enter') first?.click();
      if (event.key === 'ArrowDown' && first) {
        event.preventDefault();
        first.focus();
      }
    });
    return input;
  }

  function save() {
    return autosave.save();
  }

  function start(choices) {
    product = choices;
    systemDark = window.matchMedia('(prefers-color-scheme: dark)');
    document.documentElement.classList.add('bd-window', `bd-${product.id}`);
    if (product.layout === 'bar') document.documentElement.classList.add('bd-bar-window');
    if (product.restore) {
      let typing = false;
      document.addEventListener(
        'input',
        () => {
          typing = true;
          setTimeout(() => {
            typing = false;
          });
        },
        true
      );
      history = window.BrightdeskFrameHistory.createHistory({
        read: product.read,
        snapshot: product.snapshot || product.read,
        isTyping: () => typing,
        restore: text => {
          product.restore(text);
          autosave.change();
        }
      });
    }
    const undo = product.undo || (() => history.undo() || showMessage('Nothing to undo'));
    const redo = product.redo || (() => history.redo() || showMessage('Nothing to redo'));
    const quick = (name, caption, action) => {
      const button = make('button', { type: 'button', title: caption }, [icon(name, 17)]);
      button.setAttribute('aria-label', caption);
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', action);
      return button;
    };
    const toggle = make('button', { type: 'button' }, [make('span')]);
    toggle.id = 'bd-autosave';
    const autosaveWord = make('span', { text: 'On' });
    autosaveWord.id = 'bd-autosave-word';
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-label', 'AutoSave');
    toggle.addEventListener('click', () => {
      const on = !autosave.isEnabled();
      localStorage.setItem(AUTOSAVE_KEY, on ? 'on' : 'off');
      autosave.setEnabled(on);
    });
    const logo = make('img', {
      src: product.icon || 'frame/product-icon.svg',
      alt: '',
      width: 22,
      height: 22
    });
    // Products that hold many lists, forms or plans show their own name here instead of one file name.
    const title = product.productName ? make('b', { className: 'bd-product-name', text: product.productName }) : $('doc-title');
    const name = make('div', { className: 'bd-title-document' }, [title, $('save-status')]);
    const topbar = make('header', { className: 'bd-topbar' }, [
      logo,
      make('span', { className: 'bd-autosave-control' }, ['AutoSave', toggle, autosaveWord]),
      make('span', { className: 'bd-quick' }, [quick('save', 'Save', save), quick('undo', 'Undo', undo), quick('redo', 'Redo', redo)]),
      name,
      arrangeSearch()
    ]);
    document.querySelector('.main').prepend(topbar);

    const file = make('button', {
      type: 'button',
      className: 'bd-file',
      text: 'File'
    });
    fileArea = window.BrightdeskFileArea.forWindow(product, {
      name: product.productName || 'Brightdesk Notes',
      subject: subject,
      saveWord: () => saveWord,
      showMessage,
      finishWork,
      changed: () => window.BrightdeskFrame.changed(),
      save,
      savePdf: savePdf,
      email,
      themes: THEMES.map(([id, caption]) => ({ caption, current: () => currentTheme() === id, pick: () => setTheme(id) })),
      behind: () => [...document.querySelector('.main').children].filter(part => part !== topbar)
    });
    file.addEventListener('click', () => fileArea.open());
    const share = make('button', { type: 'button', className: 'bd-share' }, [icon('share', 15), 'Share']);
    share.setAttribute('aria-haspopup', 'true');
    share.addEventListener('click', () => openShareMenu(share));
    const tabs = $('ribbon-tabs');
    const row = make('div', { className: 'bd-tabs-row' });
    tabs.before(row);
    row.append(file, tabs, ...(product.layout === 'bar' ? [$('toolbar')] : []), share);
    if (product.statusFrom) {
      // Problems the product writes at the bottom of its page are shown in the title bar.
      const place = $(product.statusFrom);
      new MutationObserver(() => {
        const words = place.textContent.trim();
        if (words && !/^(saved|your .* saves? )/i.test(words)) showMessage(words);
      }).observe(place, { childList: true, characterData: true, subtree: true });
    }
    if (product.printed) {
      window.addEventListener('beforeprint', preparePrint);
      window.addEventListener('afterprint', () => $('bd-print')?.remove());
    }
    document.addEventListener('keydown', event => {
      if (!history || !(event.ctrlKey || event.metaKey) || event.target.matches?.('input, textarea, [contenteditable="true"]')) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      if (key === 'y' || event.shiftKey) redo();
      else undo();
    });

    const on = localStorage.getItem(AUTOSAVE_KEY) !== 'off';
    autosave = window.BrightdeskAutosave.createAutosave({
      enabled: on,
      read: product.read,
      write: product.write,
      onChange: showSaveState
    });
    showSaveState({ enabled: on, unsaved: false, failed: false });
    window.brightdesk.onFinishClose(async choice => {
      if (choice !== 'save') return true;
      await product.finishWork?.();
      return save();
    });
    document.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        document.activeElement?.blur();
        save();
      }
    });
    systemDark.addEventListener('change', switchLook);
    applyTheme();
    // The window opens on Home once the product has added the rest of its window.
    setTimeout(() => fileArea.openAtStart());
  }

  function addAppearance(toolbar) {
    const tools = group(toolbar, 'Appearance');
    // One button for light and dark: a circle, half and half, that turns over when the look changes.
    const half = tool(tools, {
      icon: 'theme-half',
      caption: 'Light or dark',
      size: 'large',
      pressed: currentTheme() === 'dark',
      action: () => setTheme(isDark() ? 'light' : 'dark')
    });
    half.classList.add('bd-theme-half');
    const circle = half.querySelector('svg');
    const filled = circle.firstChild.cloneNode();
    filled.setAttribute('d', 'M12 3a9 9 0 0 1 0 18z');
    filled.setAttribute('fill', 'currentColor');
    circle.append(filled);
    circle.style.transform = halfTurn(isDark());
    tool(tools, {
      icon: 'theme-system',
      caption: 'Match my computer',
      size: 'large',
      pressed: currentTheme() === 'system',
      action: () => setTheme('system')
    });
  }

  // A pane on the right for details and settings, one at a time.
  function addPane(host) {
    const heading = make('h2');
    const close = make('button', { type: 'button', title: 'Close' }, [icon('close', 16)]);
    close.setAttribute('aria-label', 'Close pane');
    const pane = make('aside', { className: 'bd-pane', hidden: true }, [make('header', {}, [heading, close])]);
    host.append(pane);
    const parts = new Map();
    let open = null;
    const show = (id, title) => {
      open = id;
      pane.hidden = id === null;
      host.classList.toggle('has-pane', id !== null);
      parts.forEach((part, key) => {
        part.hidden = key !== id;
      });
      if (id !== null) {
        heading.textContent = title;
        pane.setAttribute('aria-label', title);
        parts.get(id).querySelector('input, textarea, select')?.focus();
      }
    };
    close.addEventListener('click', () => show(null));
    pane.addEventListener('keydown', event => {
      if (event.key === 'Escape') show(null);
    });
    return {
      add(id, part) {
        parts.set(id, part);
        part.hidden = true;
        pane.append(part);
      },
      show,
      hide: () => show(null),
      isOpen: id => open === id
    };
  }

  function saveCsv(name, rows) {
    // A leading sign could be read as a formula by a spreadsheet, so such words are marked as text.
    const cell = value => {
      const text = String(value ?? '');
      const safe = /^[=+@\t\r]|^-(?![\d.])/.test(text) ? `'${text}` : text;
      return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
    };
    const link = make('a', {
      href: URL.createObjectURL(new Blob([`\ufeff${rows.map(row => row.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' })),
      download: `${name.replace(/[^\p{L}\p{N} _-]+/gu, '-').trim() || 'Brightdesk'}.csv`
    });
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const bar = (container, drawing, caption, action, more = {}) => tool(container, { icon: drawing, caption, size: 'small', action, ...more });

  function addReviewTab(toolbar, { check, dictionaries, words }) {
    large(group(toolbar, 'Proofing'), 'proofing', 'Spelling', check, {
      disabled: !dictionaries,
      hint: dictionaries ? `Check the spelling of ${words}` : 'No spelling dictionary is installed'
    });
    large(group(toolbar, 'Language'), 'language', 'Languages', () => $('manage-languages').click());
    const share = group(toolbar, 'Email');
    large(share, 'email', 'Email text', () => void email(false), { hint: 'Open your email program with a new message' });
    large(share, 'emailFile', 'Email as PDF', () => void email(true), { hint: 'Save a PDF, then open your email program so you can attach it' });
  }

  function addHelpTab(toolbar, name, words) {
    const help = group(toolbar, name);
    large(help, 'update', 'Check for updates', () => $('updates-button').click());
    large(help, 'language', 'Languages', () => $('manage-languages').click());
    help.append(make('p', { className: 'bd-about', text: `${$('version-label').textContent}. Free and independent. ${words}` }));
  }

  // A file opened from the computer, such as by double-clicking it. The notebooks are kept.
  // openWith(choose) is the product's own way to open a file; choose() gives it the one that is waiting.
  let openingWaitingFile = false;
  async function openWaitingFile(openWith) {
    if (openingWaitingFile) return;
    const question = document.querySelector('dialog[open]');
    if (question) {
      // The answer to the question is dealt with before the file is opened.
      question.addEventListener('close', () => setTimeout(() => void openWaitingFile(openWith)), { once: true });
      return;
    }
    openingWaitingFile = true;
    try {
      // Another file can be asked for while one is being opened.
      while (await window.brightdesk.isFileWaiting()) {
        let taken = false;
        await openWith(() => {
          taken = true;
          fileArea.close();
          return window.brightdesk.openWaitingFile();
        });
        if (!taken) await window.brightdesk.forgetWaitingFile();
      }
    } finally {
      openingWaitingFile = false;
    }
  }

  window.BrightdeskFrame = Object.freeze({
    start,
    openWaitingFile,
    make,
    icon,
    tool,
    large,
    group,
    stack,
    addPane,
    saveCsv,
    bar,
    addReviewTab,
    addHelpTab,
    choice,
    menu,
    dialog,
    email,
    showMessage,
    addAppearance,
    addAppearanceMenu: container => tool(container, { icon: 'theme-light', caption: 'Appearance', size: 'small', menu: true, action: openAppearanceMenu }),
    ask,
    printTable,
    savePdf,
    isStarted: () => product !== null,
    // The New page, with the pictures of all templates.
    openNew: () => fileArea.open('new'),
    changed: () => {
      history?.note();
      return autosave.change();
    },
    markStored: () => autosave.markStored(),
    forgetHistory: () => history?.forget(),
    remindOnClose
  });
})();
