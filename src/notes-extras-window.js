// File printouts, stickers, ruled paper, merging sections and the small window at the side of the screen.
(() => {
  'use strict';

  const PAPER = [
    ['none', 'Plain'],
    ['lines-narrow', 'Narrow lines'],
    ['lines-college', 'College lines'],
    ['lines-standard', 'Standard lines'],
    ['lines-wide', 'Wide lines'],
    ['grid-small', 'Small grid'],
    ['grid-medium', 'Medium grid'],
    ['grid-large', 'Large grid'],
    ['grid-very-large', 'Very large grid']
  ];
  const say = words => window.BrightdeskFrame.showMessage(words);
  const plain = error => String(error?.message || error).replace(/^Error invoking remote method '[^']*': (?:Error: )?/, '');

  /* ---------- file printout ---------- */
  async function addPrintout() {
    if (window.BrightdeskNotesLock.refuse()) return;
    const page = activeNotesPage();
    if ((page.attachments || []).length > 18) {
      say('This page has no room for more files. Use another page for the printout.');
      return;
    }
    try {
      say('Choose a file to show on this page');
      const made = await window.brightdesk.addNotePrintout();
      if (!made) return;
      if (activeNotesPage()?.id !== page.id) {
        await Promise.allSettled(made.files.map(file => window.brightdesk.removeNoteAttachment(file)));
        say('The printout was not added, because another page was opened.');
        return;
      }
      page.attachments = [...(page.attachments || []), ...made.files];
      window.BrightdeskNotesPartsWindow.insertFile(
        made.kind,
        made.files.find(file => file.id === made.show)
      );
      renderNotesAttachments();
      say(`${made.files[0].fileName} is on your page`);
    } catch (error) {
      say(`The file could not be shown. ${plain(error)}`);
    }
  }

  /* ---------- stickers ---------- */
  function chooseSticker() {
    if (window.BrightdeskNotesLock.refuse()) return;
    const { make, dialog } = window.BrightdeskFrame;
    const stickers = window.BrightdeskNotesStickers;
    const groups = Map.groupBy(stickers.LIST, sticker => sticker.group);
    const box = dialog({
      title: 'Stickers',
      content: [...groups].map(([name, list]) =>
        make('section', { className: 'notes-stickers' }, [
          make('h3', { text: name }),
          make(
            'div',
            {},
            list.map(sticker => {
              const button = make('button', { type: 'button', title: sticker.name }, [
                make('img', {
                  src: window.BrightdeskNotesPartsWindow.stickerAddress(sticker.id),
                  alt: '',
                  draggable: false
                })
              ]);
              button.setAttribute('aria-label', sticker.name);
              button.addEventListener('click', () => {
                box.close();
                window.BrightdeskNotesPartsWindow.insertSticker(sticker.id);
              });
              return button;
            })
          )
        ])
      )
    });
    box.classList.add('notes-sticker-dialog');
  }

  /* ---------- rule lines and grid lines ---------- */
  function paperMenu(button) {
    const { menu } = window.BrightdeskFrame;
    const now = activeNotesPage()?.backgroundPattern || 'none';
    menu(
      button,
      'Rule lines',
      PAPER.map(([value, caption]) => ({
        caption,
        current: value === now,
        pick: () => {
          $('notes-page-pattern').value = value;
          $('notes-page-pattern').dispatchEvent(new Event('change'));
        }
      }))
    );
  }

  /* ---------- merging sections ---------- */
  function mergeSection() {
    const { make, dialog } = window.BrightdeskFrame;
    const workspace = getNotesWorkspace();
    const notebook = activeNotesNotebook();
    const section = activeNotesSection();
    if (section.protection) {
      say('A section with a password cannot be merged. Remove its password first.');
      return;
    }
    if (notebook.sections.length < 2) {
      say('This is the only section in the notebook, so it has to stay.');
      return;
    }
    const places = workspace.notebooks.flatMap(book =>
      book.sections
        .filter(item => item !== section && !item.protection)
        .map(item => ({
          notebookId: book.id,
          sectionId: item.id,
          book,
          item
        }))
    );
    if (!places.length) {
      say('There is no other section to merge with.');
      return;
    }
    const books = new Map(places.map(({ book }) => [book, make('optgroup', { label: book.title })]));
    places.forEach(({ book, item }, index) => books.get(book).append(make('option', { value: String(index), text: item.title })));
    const list = make('select', { className: 'notes-merge-list' }, [...books.values()]);
    list.value = String(
      Math.max(
        0,
        places.findIndex(({ book }) => book === notebook)
      )
    );
    const count = section.pages.length;
    dialog({
      title: `Merge “${section.title}”`,
      content: [
        make('label', {}, ['Into this section', list]),
        make('p', {
          text: `${count === 1 ? 'Its page goes' : `Its ${count} pages go`} to the end of that section, and “${section.title}” is removed. Undo brings it back.`
        })
      ],
      action: 'Merge',
      onAction: () => {
        const { notebookId, sectionId, item } = places[Number(list.value)];
        try {
          saveActiveNotesPage();
          window.BrightdeskNotesService.mergeSections(workspace, { notebookId: notebook.id, sectionId: section.id }, { notebookId, sectionId }, 'local-owner');
        } catch (error) {
          return plain(error);
        }
        state.notesSectionGroupId = item.groupId || null;
        persist();
        renderNotesWorkspace();
        say(`${count} ${count === 1 ? 'page is' : 'pages are'} now in ${item.title}`);
      }
    });
  }

  /* ---------- the small window at the side ---------- */
  let docked = false;

  async function dock() {
    const { make, icon } = window.BrightdeskFrame;
    docked = await window.brightdesk.dockNotes(!docked);
    document.documentElement.classList.toggle('is-docked', docked);
    document.querySelector('.notes-undock')?.remove();
    if (!docked) return;
    const back = make(
      'button',
      {
        type: 'button',
        className: 'notes-undock',
        title: 'Back to the full window (Ctrl+Alt+D)'
      },
      [icon('dock', 16), 'Full window']
    );
    back.addEventListener('click', () => void dock());
    document.querySelector('.bd-topbar').append(back);
    $('notes-editor').focus();
  }

  window.BrightdeskNotesExtras = Object.freeze({
    addPrintout,
    chooseSticker,
    paperMenu,
    mergeSection,
    dock: () => void dock(),
    isDocked: () => docked
  });
})();
