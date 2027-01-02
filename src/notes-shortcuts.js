// The keyboard shortcuts of Brightdesk Notes. They follow the keys people already know from similar programs.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.BrightdeskNotesShortcuts = api;
    root.BrightdeskShortcuts.begin({
      name: 'Brightdesk Notes',
      groups: api.groups,
      window: {
        tabs: () => root.BrightdeskProductWindow.tabs.map(([id]) => id),
        currentTab: () => state.ribbonTab,
        openTab: id => {
          state.ribbonTab = id;
          renderToolbar();
        },
        work: '#notes-editor',
        say: words => root.BrightdeskFrame.showMessage(words)
      }
    });
  }
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const time = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function title() {
    $('notes-page-title').focus();
    $('notes-page-title').select();
  }
  // The pages are taken from the list on the screen, so the order is the one the person sees.
  function step(by) {
    const pages = [...document.querySelectorAll('#notes-page-list .notes-nav-item')];
    const now = pages.findIndex(
      item => item.matches('.active, .is-active, [aria-current="true"], [aria-current="page"], [aria-selected="true"]') || item.querySelector('[aria-current]')
    );
    pages[now + by]?.click();
  }
  const endPage = last => [...document.querySelectorAll('#notes-page-list .notes-nav-item')].at(last ? -1 : 0)?.click();
  function section(by) {
    const tabs = [...document.querySelectorAll('.notes-top-tab')];
    const now = tabs.findIndex(tab => tab.hasAttribute('aria-current'));
    tabs[(now + by + tabs.length) % tabs.length]?.click();
  }

  // On a Mac, Option and an arrow moves the cursor by a word.
  const notOnMac = () => !/mac/i.test(navigator.platform);

  const groups = [
    {
      name: 'Write',
      entries: [
        { keys: 'Mod+B', does: 'Bold', press: 'Bold' },
        { keys: 'Mod+I', does: 'Italic', press: 'Italic' },
        { keys: 'Mod+U', does: 'Underline', press: 'Underline' },
        { keys: 'Alt+-', does: 'Strikethrough', press: 'Strikethrough' },
        { keys: 'Mod+Shift+=', does: 'Superscript', press: 'Superscript' },
        { keys: 'Mod+Shift+-', does: 'Subscript', press: 'Subscript' },
        { keys: 'Mod+Alt+H', does: 'Highlight', press: 'Highlight' },
        { keys: 'Mod+.', does: 'Bullets', press: 'Bullets' },
        { keys: 'Mod+/', does: 'Numbering', press: 'Numbering' },
        { keys: 'Alt+Shift+ArrowRight', does: 'Increase indent', press: 'Increase indent' },
        { keys: 'Alt+Shift+ArrowLeft', does: 'Decrease indent', press: 'Decrease indent' },
        { keys: 'Mod+L', does: 'Align left', press: 'Align left' },
        { keys: 'Mod+R', does: 'Align right', press: 'Align right' },
        { keys: 'Mod+Shift+V', does: 'Paste text only', press: 'Paste text only' }
      ]
    },
    {
      name: 'Headings and tags',
      entries: [
        { keys: 'Mod+Alt+1', does: 'Heading 1', press: 'Heading 1' },
        { keys: 'Mod+Alt+2', does: 'Heading 2', press: 'Heading 2' },
        { keys: 'Mod+Alt+3', does: 'Heading 3', run: () => formatNote('formatBlock', 'H3') },
        { keys: 'Mod+Alt+4', does: 'Heading 4', run: () => formatNote('formatBlock', 'H4') },
        { keys: 'Mod+Alt+5', does: 'Heading 5', run: () => formatNote('formatBlock', 'H5') },
        { keys: 'Mod+Alt+6', does: 'Heading 6', run: () => formatNote('formatBlock', 'H6') },
        { keys: 'Mod+Shift+N', does: 'Normal', press: 'Normal' },
        { keys: 'Mod+1', does: 'To Do tag', press: 'To Do' },
        { keys: 'Mod+2', does: 'Important tag', press: 'Important' },
        { keys: 'Mod+3', does: 'Question tag', press: 'Question' },
        { keys: 'Mod+4', does: 'Remember for later tag', run: () => window.BrightdeskNotesPage.markLine('⚑') },
        { keys: 'Mod+5', does: 'Definition tag', run: () => window.BrightdeskNotesPage.markLine('✎') },
        { keys: 'Mod+6', does: 'Highlight tag', run: () => window.BrightdeskNotesPage.markLine('✦') },
        { keys: 'Mod+7', does: 'Contact tag', run: () => window.BrightdeskNotesPage.markLine('☺') },
        { keys: 'Mod+8', does: 'Address tag', run: () => window.BrightdeskNotesPage.markLine('⌂') },
        { keys: 'Mod+9', does: 'Phone number tag', run: () => window.BrightdeskNotesPage.markLine('☎') },
        { keys: 'Mod+Shift+1', does: 'Follow up today', run: () => window.BrightdeskNotesTools.followUp('today') },
        { keys: 'Mod+Shift+2', does: 'Follow up tomorrow', run: () => window.BrightdeskNotesTools.followUp('tomorrow') },
        { keys: 'Mod+Shift+3', does: 'Follow up this week', run: () => window.BrightdeskNotesTools.followUp('week') },
        { keys: 'Mod+Shift+4', does: 'Follow up next week', run: () => window.BrightdeskNotesTools.followUp('next') },
        { keys: 'Mod+Shift+F', does: 'Find tags', run: () => window.BrightdeskNotesTools.findTags() }
      ]
    },
    {
      name: 'Add to the page',
      entries: [
        { keys: 'Mod+K', does: 'Link', press: 'Link' },
        { keys: 'Alt+=', does: 'Equation', press: 'Equation' },
        { keys: 'Mod+Shift+S', does: 'Screen clipping', run: () => void window.BrightdeskNotesTools.clipScreen() },
        { keys: 'Alt+Shift+D', does: "Today's date", run: () => insertNoteText(new Date().toLocaleDateString()) },
        { keys: 'Alt+Shift+T', does: 'The time now', run: () => insertNoteText(time()) },
        { keys: 'Alt+Shift+F', does: 'The date and time', run: () => insertNoteText(`${new Date().toLocaleDateString()} ${time()}`) }
      ]
    },
    {
      name: 'Pages and sections',
      entries: [
        { keys: 'Mod+N', does: 'New page', builtIn: true },
        { keys: 'Mod+Alt+Shift+N', does: 'New page under this one', run: () => $('notes-add-subpage').click() },
        { keys: 'Mod+T', does: 'New section', builtIn: true },
        { keys: 'Mod+PageDown', does: 'Next page', run: () => step(1) },
        { keys: 'Mod+PageUp', does: 'Previous page', run: () => step(-1) },
        { keys: 'Alt+Home', does: 'First page', run: () => endPage(false) },
        { keys: 'Alt+End', does: 'Last page', run: () => endPage(true) },
        { keys: 'Ctrl+Tab', does: 'Next section', run: () => section(1) },
        { keys: 'Ctrl+Shift+Tab', does: 'Previous section', run: () => section(-1) },
        { keys: 'Alt+Shift+ArrowUp', does: 'Move this page up', run: () => reorderNotesPage(-1) },
        { keys: 'Alt+Shift+ArrowDown', does: 'Move this page down', run: () => reorderNotesPage(1) },
        { keys: 'Mod+Alt+]', does: 'Make this page a subpage', run: () => window.BrightdeskNotesPage.changeLevel(true) },
        { keys: 'Mod+Alt+[', does: 'Move this page up a level', run: () => window.BrightdeskNotesPage.changeLevel(false) },
        { keys: 'Mod+G', does: 'Switch notebook', run: () => window.BrightdeskNotesPage.switchNotebook() },
        { keys: 'Alt+ArrowLeft', does: 'Back to the page before', when: notOnMac, run: () => window.BrightdeskNotesPage.travel(-1) },
        { keys: 'Alt+ArrowRight', does: 'Forward again', when: notOnMac, run: () => window.BrightdeskNotesPage.travel(1) },
        { keys: 'Mod+Shift+T', does: 'Page title', run: title },
        { keys: 'Mod+Alt+L', does: 'Lock every protected section', run: () => void window.BrightdeskNotesLock.lockAll() }
      ]
    },
    {
      name: 'Find and view',
      entries: [
        { keys: 'Mod+E', does: 'Search all notes', builtIn: true },
        { keys: 'Mod+F', does: 'Find', press: 'Find' },
        { keys: 'F3', does: 'Find on this page, or the next match', run: () => window.BrightdeskNotesFind.step(1) },
        { keys: 'Shift+F3', does: 'Previous match on this page', run: () => window.BrightdeskNotesFind.step(-1) },
        { keys: 'F7', does: 'Spell check', press: 'Spell check' },
        { keys: 'Shift+F7', does: 'Thesaurus', run: () => window.BrightdeskNotesThesaurus.show() },
        { keys: 'Mod+Shift+E', does: 'Email this page', builtIn: true },
        { keys: 'Mod+Alt+Space', does: 'Read aloud', run: () => void window.BrightdeskNotesReaderWindow.readAloud() },
        { keys: 'Mod+Alt+D', does: 'Dock to the side of the screen', run: () => window.BrightdeskNotesExtras.dock() },
        { keys: 'Mod+M', does: 'Page in new window', when: notOnMac, run: () => void window.BrightdeskNotesPageWindow.show() },
        { keys: 'F11', does: 'Only the page', run: () => $('notes-wrap').classList.toggle('notes-only-page') },
        { keys: 'Mod+0', does: 'Zoom to 100%', press: '100%' },
        { keys: ['Mod++', 'Mod+='], does: 'Zoom in', press: 'Zoom in' },
        { keys: 'Mod+-', does: 'Zoom out', press: 'Zoom out' }
      ]
    }
  ];
  return Object.freeze({ groups });
});
