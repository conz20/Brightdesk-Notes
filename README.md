# Brightdesk Notes

> **Portfolio contract:** This repository follows the [Brightdesk Portfolio Charter](https://github.com/conz20/Brightdesk-suite/blob/main/docs/architecture/BRIGHTDESK_PORTFOLIO_CHARTER.md) alongside its repository-specific requirements.


<p align="center"><img src="src/branding/mark.svg" alt="Brightdesk brand mark" width="82" height="82"><br><strong>Brightdesk</strong></p>
<p align="center"><img src="src/branding/icons/notes.svg" alt="Brightdesk Notes application icon" width="112" height="112"></p>

<p align="center"><strong>Capture notes, pages, sections, lists and ideas.</strong></p>

<p align="center"><a href="https://raw.githubusercontent.com/conz20/Brightdesk-Notes/main/src/branding/previews/notes.svg"><img src="src/branding/previews/notes.svg" alt="Brightdesk Notes window with sample content" width="100%"></a></p>

<p align="center"><sub>Select the picture to open it full size.</sub></p>

> **Drawn from the real product.** This is a vector drawing of the Brightdesk Notes window as it was on 21 December 2026, running from source on Linux with made-up sample content. It is not a verified screenshot of an installed copy.

Brightdesk Notes is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Notes.

## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.



### Live interaction motion

The shared motion stylesheet now animates the entry of the document and product workspaces, the Get apps and Languages views, and native disclosure-panel content. Product buttons use the shared timing and easing scale while preserving the existing horizontal navigation hover treatment. Update checks and downloads show a decorative loading spinner beside the live status text; presentation mode uses the shared open/close overlay and closes immediately when reduced motion is requested.

## Shared motion foundation

This product bundles the canonical Brightdesk motion stylesheet locally at `src/motion.css`, loaded after `src/design-system.css`. Existing product controls use the shared fast timing and standard easing tokens (120 ms); the shared scale also defines 180 ms and 260 ms transitions. Reusable surface, interactive-control, overlay, progress and loading-indicator primitives are available for product-owned components.

The stylesheet is packaged with the desktop product and does not load from GitHub or another network service at runtime. The `prefers-reduced-motion: reduce` setting disables the shared transitions and spinner animation. Motion does not replace keyboard focus, accessibility semantics or component-specific state handling.

## Languages

The Notes window, with its ribbon, menus, panes, pop-up windows and File area, can be shown in 60 languages. The nine kinds of English differ only in spelling. Arabic, Hebrew, Persian and Urdu are shown right to left.

| No. | Language | No. | Language | No. | Language |
| ---: | --- | ---: | --- | ---: | --- |
| 1 | English (Australia) | 21 | French (France): Français (France) | 41 | Persian: فارسی |
| 2 | English (United States) | 22 | German (Germany): Deutsch (Deutschland) | 42 | Polish: Polski |
| 3 | English (United Kingdom) | 23 | Greek: Ελληνικά | 43 | Portuguese (Brazil): Português (Brasil) |
| 4 | English (Canada) | 24 | Gujarati: ગુજરાતી | 44 | Punjabi: ਪੰਜਾਬੀ |
| 5 | English (New Zealand) | 25 | Hausa | 45 | Romanian: Română |
| 6 | English (Ireland) | 26 | Hebrew: עברית | 46 | Russian: Русский |
| 7 | English (South Africa) | 27 | Hindi: हिन्दी | 47 | Sinhala: සිංහල |
| 8 | English (India) | 28 | Hungarian: Magyar | 48 | Slovak: Slovenčina |
| 9 | English (Singapore) | 29 | Igbo: Asụsụ Igbo | 49 | Spanish (Spain): Español (España) |
| 10 | Amharic: አማርኛ | 30 | Indonesian: Bahasa Indonesia | 50 | Swahili: Kiswahili |
| 11 | Arabic: العربية | 31 | Italian: Italiano | 51 | Swedish: Svenska |
| 12 | Bengali: বাংলা | 32 | Japanese: 日本語 | 52 | Tamil: தமிழ் |
| 13 | Burmese: မြန်မာ | 33 | Kannada: ಕನ್ನಡ | 53 | Telugu: తెలుగు |
| 14 | Chinese (Simplified): 简体中文 | 34 | Khmer: ខ្មែរ | 54 | Thai: ไทย |
| 15 | Chinese (Traditional): 繁體中文 | 35 | Korean: 한국어 | 55 | Turkish: Türkçe |
| 16 | Czech: Čeština | 36 | Malay: Bahasa Melayu | 56 | Ukrainian: Українська |
| 17 | Danish: Dansk | 37 | Malayalam: മലയാളം | 57 | Urdu: اردو |
| 18 | Dutch: Nederlands | 38 | Marathi: मराठी | 58 | Vietnamese: Tiếng Việt |
| 19 | Filipino | 39 | Nepali: नेपाली | 59 | Yoruba: Yorùbá |
| 20 | Finnish: Suomi | 40 | Norwegian: Norsk bokmål | 60 | Zulu: isiZulu |

- **Follows this computer the first time it opens.** Notes reads the computer's own language and region (never the internet, an address or any online service) and sets four things: the menu language, the spelling language, the dictation language and a typing font for that language's writing system. Each can be changed under Help, Languages, and a choice the person makes is kept: detection never changes it again. **Use this computer's language** on the same page follows the computer once more. Somebody who already used Notes before keeps their settings.
- When the computer's language has no menus yet, the menus are in English and the language page says so. Spelling, dictation and the font are still set where this copy has them. Dictation types English unless an offline speech model for the language is in this copy, and the language page says when it is not.
- The typing font is chosen only from fonts already on this computer, such as Noto Sans Thai, Noto Sans Arabic or Noto Sans JP. A free font that needs a download is only suggested by name; it is downloaded from the Brightdesk-Fonts catalogue only if the person chooses it.
- `src/language-catalogue.json` lists 108 languages: the ones offered by [Microsoft 365 Apps](https://learn.microsoft.com/en-us/microsoft-365-apps/deploy/overview-deploying-languages-microsoft-365-apps) (all 95) and by [Google](https://support.google.com/accounts/answer/32047?hl=en) ([Docs](https://support.google.com/docs/answer/187189?hl=en)), plus Amharic, Burmese, Khmer and seven more kinds of English, which Brightdesk added, with the writing systems a font needs for each. Menus are shown in 65 of them so far (56 translated, such as Portuguese (Portugal) using the Brazilian wording, and 9 kinds of English); the other 43 show English menus until their translations are added. The catalogue marks each translated menu as machine-made and not yet checked by a native speaker. `src/language-detection.js` makes the choices and is tested in `tests/language-detection.test.js` and, in the real window, `tests/language-detection.e2e.test.js`.
- Notes, and the names of notebooks, sections, pages and tags, stay as you typed them, even a section called "Important" or a page called "History".
- Command search finds a command by its name in the chosen language and by its English name. Keyboard shortcuts are the same in every language.
- When a file cannot be opened, a plain reason is shown in the chosen language, such as that the file is damaged or incomplete.
- **Not yet read by native speakers.** The translations were written by an AI assistant. Corrections are welcome.
- Messages are translated too: the notes at the bottom of the window, update messages and the questions and notes Notes shows in a small window, such as "Clear this page?". A name inside a message, such as a notebook, a section or an error from the computer, stays as it was written.
- Hover tips are translated too, including the longer button tips and the tips inside pop-up windows. A keyboard shortcut in a tip stays as it is, such as (Ctrl+Shift+F).
- The start page is translated too: every template's name, group, description and list of what is inside. The words inside notebooks made from a template stay as they are.
- **Menus in every language:** the Share menu's save items are translated too.
- **Template search in every language:** a template is found by the words shown in the chosen language, and by its English name.
- **Clearer wording:** the label Colour now names a colour to choose in the eight languages where it meant “in colour”, and the start page calls New by its own name in Greek, Tamil and Urdu.
- The Print page, the other File pages, Immersive Reader and the Fonts window are translated too. Names of fonts and of their styles stay as they are.
- The font list, the size list and the Fonts window now open in every language, and the two boxes show the font and size at the cursor. Before, this worked only in English.
- **Still in English:** the date under a page title, and a few messages of the older shared screens.
- In Arabic the window runs from right to left.

The words are in `src/window-words/`, one file for each language, and `src/window-words.js` shows them. The tests fail when a word, or a blank such as `{count}`, is missing.

Brightdesk Notes is connected to [Brightdesk-Localization](https://github.com/conz20/Brightdesk-Localization), which holds the wording of every Brightdesk product. New words added here reach it each day by themselves. Corrections from translators come back with `npm run words:update`, which changes only `src/window-words/`; run `npm test` afterwards and open a pull request. This is a developer step: the installed product already contains its words and needs no internet for them.

## Fonts and text sizes

The Font and Font size boxes are drop-down lists you can scroll through or type in. Select some text in a note, then choose its font and size from the Home ribbon. The boxes show the font and size at the cursor.

- The list holds about 2,070 free fonts: Google Fonts, Microsoft's open fonts, and fonts from SIL Global, Noto and other publishers. Fonts already on the computer appear too, including Aptos and other Microsoft fonts. Brightdesk never copies or supplies Microsoft's proprietary fonts. When a file asks for Calibri, Cambria, Arial, Times New Roman, Courier New, Georgia or Aptos and the computer does not have it, a built-in free font is drawn instead and the file keeps the name.
- Type the name of a language, in English or as its speakers write it, to see the fonts that suit it. More than 120 languages are listed.
- 160 font families are built in and work offline straight away, with at least one for every language in the list. They include free fonts with the same letter widths as Calibri, Cambria, Arial, Times New Roman, Courier New and Georgia.
- A cloud with a down arrow marks a font that is online. Choose its name to use it straight away while connected; it takes a moment to load each time. Click the cloud to download it: the cloud goes, and the font then also works offline in every Brightdesk product.
- **More fonts…** opens a larger view to preview, compare and install fonts.
- Windows that ask for a name or an answer have their normal size and spacing again. The font window no longer changes them.

The shared code in `src/vendor/brightdesk-fonts` and `src/vendor/brightdesk-type-preview` is copied from those repositories. `src/vendor/fonts-vendored.json` records the exact versions. Change it there, not here.

## Cross-platform consistency

The Windows, macOS and Linux editions use the same approved Brightdesk interface and supported product scope. Shared layout, typography, spacing, component states and navigation follow the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md). This product's original icon and approved accent remain the same on every operating system. Only operating-system integrations such as window controls, native file dialogs, keyboard conventions and package formats may adapt to platform conventions. The font tests run on Windows, macOS and Linux for every change to the source or tests (`.github/workflows/font-checks.yml`), and each pull request shows their results. When a document names a Windows or Office font the computer does not have, such as Verdana, Segoe UI, Consolas or Meiryo, a built-in free look-alike is drawn in its place and the document keeps the name. Segoe UI is drawn with Microsoft's own open-licence Selawik, which is built in. Inconsolata, Chakra Petch, Ubuntu Sans, Ubuntu Sans Mono and the Tibetan fonts Jomolhari and Uchen from Google Fonts can now be downloaded as well. Seven more Google Fonts families can be downloaded too: Cal Sans Text UI, Google Sans Gurage, Google Sans Khmer Loopless, Google Sans Lao Loopless, Google Sans Thai Loopless, Metropolitan Line and Sistype. When no font matches what you type in the font box, it says so straight under the box. The full font browser says so too. Typing a size that is not in the size list now says so too. As in Word, a font, size, text colour or highlight chosen with nothing selected is used for the next words you type at the cursor, and the font boxes show it until you move the cursor. This includes words entered with an input method, such as for Chinese, Japanese or Korean.

| Operating system | Configured package targets |
| --- | --- |
| Windows | x64 NSIS installer (.exe) |
| macOS | Universal disk image (.dmg), package installer (.pkg) and archive (.zip) |
| Linux | x64 AppImage (.AppImage) and Debian package (.deb) |

These are configured build targets, not confirmation that a package has passed its native build, installation, upgrade and removal checks. Each operating system must pass its own release verification before its download is described as available.

**Terms and first launch:** You agree to the Brightdesk Terms and Conditions once. On Windows and macOS the installer shows them, so the product opens straight away afterwards. On Linux `installer/install-linux.sh` shows them, so the product opens straight away afterwards too. A Linux package installed without that script shows them the first time the product opens. Accept continues; declining or closing the window exits the product.

**Updates and removal:** The approved product version and feature scope must remain aligned across all operating systems. Update packages must come from the same tested release. Native installation and removal controls can differ by operating system, but the expected outcome is consistent: remove the product without silently deleting local project data. Do not claim update, upgrade or uninstall verification for an operating system until its native workflow has passed. When official update delivery is configured, Brightdesk never downloads or installs updates in the background: customers choose **Download update** and then **Install update** themselves.

## The Notes window

- Work in the Notes window: a ribbon with File, Home, Insert and more, notebooks and pages at the side, and the page itself, in light and dark.
- Select text with the mouse and a small formatting bar appears just above it, as in OneNote: bold, italic, underline, highlight, text colour, bullets, numbering and indents. It uses the same commands as the Home ribbon and goes away when you type, click elsewhere or scroll.
- Right-click chosen words and the same formatting bar shows just above the menu, as OneNote does.
- The ribbon always fits the window: when it is narrow, small buttons keep only their icons (their names stay as tips), then whole groups fold into one button that opens them.
- The ribbon can be collapsed to its tabs and shown again, with the button at the end of the tab row, Ctrl+F1, or by double-clicking a tab. While collapsed, clicking a tab opens its commands over the page until one is used. The choice is remembered.
- Turn AutoSave on or off at the top left. When it is off, changes wait for Save, the title bar shows "Not saved", and closing asks whether to save.
- Undo and Redo take back any change, one step at a time.
- Dictate in 19 languages into any text box, and choose the language in the dictation bar. Speech becomes text on this computer, with no internet, and no sound is kept. Accuracy differs between languages. If unclear sound makes the speech files repeat themselves, the repeat is typed once.
- Use File for New, Open, Info, Save, Save as, Print, Share, Export and Options.
- Print from File or with Ctrl+P. Choose the printer, copies, pages, one or both sides, collating, direction, paper size, margins, pages per sheet and colour, with a preview of the real paper. Choose Save as PDF instead of a printer to keep a file.
- **Help with printing**, next to the Print button, explains the Print page and what to do when a printer is paused, offline or not taking jobs. It works offline and in every language of the window. A PDF that is saved from the Print page replaces an older one only when it is complete.
- The Print page starts with the default printer of the computer and says when a printer is paused or offline. It leaves out colour or two-sided printing when the printer has said it cannot do them, takes margins of your own in centimetres, and opens the printer settings of the computer to add a printer. What comes out of the printer is the same paper as the preview.
- The preview can also fit its width. A printer that refuses jobs is named, nothing is said to be sent to it, and a job for a paused or offline printer is said to wait. The state under the printer's name follows the printer after each job, and a printer that is gone says "Not found".
- **Keyboard shortcuts** for writing, headings, tags, dates, pages and sections, with the whole list under F1, and F11 to see only the page.
- **More keyboard shortcuts**: Alt and a letter opens a tab, headings 4 to 6, first and last page, next and previous section and zoom, F12 for Save as or export, Ctrl+W to close, and Alt+` to start dictation.
- Print the current page, section or notebook. Each page starts on new paper.
- Email your work as text, or save a PDF to attach. Notes opens your own email program; you choose who it goes to and press Send.
- One button, Light or dark, changes between the two. Its circle is half and half and turns over, and the new look sweeps across the window. Match my computer follows the computer. The same design is used on Windows, macOS and Linux. The font boxes change with the rest of the window.
- Open a section from the coloured tabs above the page. Right-click a notebook, section or page for its menu: new, rename, colour, move, email and delete.
- Delete a section or a notebook from its right-click menu. Both go to the recycle bin with their pages, and can be restored or removed for good there. The bin keeps up to 50 notebooks.
- Use OneNote's shortcuts: Ctrl+N new page, Ctrl+T new section, Ctrl+E search, Ctrl+1, 2 and 3 for To Do, Important and Question, Ctrl+Alt+1 and 2 for headings, Ctrl+Shift+N for normal text and Ctrl+Shift+E to email the page. On a Mac, use Command instead of Ctrl.

The print preview uses PDF.js 6.5.438 from Mozilla (Apache License 2.0), kept in `src/frame/pdfjs/` with its licence. The Print page is the shared one of [Brightdesk-Printing](https://github.com/conz20/Brightdesk-Printing/blob/main/docs/print-page.md), copied into `src/vendor/brightdesk-printing/` and never edited here. On 22 December 2026 real jobs were printed through a Linux print queue and the finished pages were compared with the preview. It has not been tried on Windows or macOS or on a physical printer yet.

`src/frame/` holds the window shared by the Brightdesk products, and `src/notes-window.js` holds the parts that belong to Notes. Dictation uses `sherpa-onnx` 2.0.4 and the Moonshine Tiny English model, a Thai Zipformer model for Thai, and the multilingual Whisper base model for 17 other languages, which `scripts/prepare-speech-model.js` fetches and checks when Notes is packaged; Notes itself never downloads them. On the three real Thai recordings supplied with the Thai model, it got 14% of characters wrong and Whisper base got 78% wrong. That is a small test, and those recordings may favour the Thai model. Dictation has been checked on Linux only, with a recording played through a pretend microphone. Real microphones, Windows, macOS and Australian accents are still to be tested.

If Notes' own speech files cannot start, Brightdesk Voice takes over for English. It runs the Moonshine model in its own native host, which the installer carries in `native-host/dictation`, and hears the microphone itself, on this computer. `src/frame/speech-backup.js` decides when Voice may help: only for English, and not when the microphone is missing or not allowed. Copies without that folder, such as Intel Macs, keep Notes' own dictation only. Voice dictation was checked in Brightdesk Voice's own CI on Linux, Windows x64 and Apple Silicon macOS with synthetic speech; it has not been tried inside an installed Notes yet.

## Keyboard shortcuts

Press F1 (Fn+F1 on a Mac) to see this list while you work.

| What it does | Mac | Windows | Linux |
| --- | --- | --- | --- |
| **Write** |  |  |  |
| Bold | Cmd+B | Ctrl+B | Ctrl+B |
| Italic | Cmd+I | Ctrl+I | Ctrl+I |
| Underline | Cmd+U | Ctrl+U | Ctrl+U |
| Strikethrough | Option+- | Alt+- | Alt+- |
| Superscript | Cmd+Shift+= | Ctrl+Shift+= | Ctrl+Shift+= |
| Subscript | Cmd+Shift+- | Ctrl+Shift+- | Ctrl+Shift+- |
| Highlight | Cmd+Option+H | Ctrl+Alt+H | Ctrl+Alt+H |
| Bullets | Cmd+. | Ctrl+. | Ctrl+. |
| Numbering | Cmd+/ | Ctrl+/ | Ctrl+/ |
| Increase indent | Option+Shift+Right | Alt+Shift+Right | Alt+Shift+Right |
| Decrease indent | Option+Shift+Left | Alt+Shift+Left | Alt+Shift+Left |
| Align left | Cmd+L | Ctrl+L | Ctrl+L |
| Align right | Cmd+R | Ctrl+R | Ctrl+R |
| Paste text only | Cmd+Shift+V | Ctrl+Shift+V | Ctrl+Shift+V |
| **Headings and tags** |  |  |  |
| Heading 1 | Cmd+Option+1 | Ctrl+Alt+1 | Ctrl+Alt+1 |
| Heading 2 | Cmd+Option+2 | Ctrl+Alt+2 | Ctrl+Alt+2 |
| Heading 3 | Cmd+Option+3 | Ctrl+Alt+3 | Ctrl+Alt+3 |
| Heading 4 | Cmd+Option+4 | Ctrl+Alt+4 | Ctrl+Alt+4 |
| Heading 5 | Cmd+Option+5 | Ctrl+Alt+5 | Ctrl+Alt+5 |
| Heading 6 | Cmd+Option+6 | Ctrl+Alt+6 | Ctrl+Alt+6 |
| Normal | Cmd+Shift+N | Ctrl+Shift+N | Ctrl+Shift+N |
| To Do tag | Cmd+1 | Ctrl+1 | Ctrl+1 |
| Important tag | Cmd+2 | Ctrl+2 | Ctrl+2 |
| Question tag | Cmd+3 | Ctrl+3 | Ctrl+3 |
| Remember for later tag | Cmd+4 | Ctrl+4 | Ctrl+4 |
| Definition tag | Cmd+5 | Ctrl+5 | Ctrl+5 |
| Highlight tag | Cmd+6 | Ctrl+6 | Ctrl+6 |
| Contact tag | Cmd+7 | Ctrl+7 | Ctrl+7 |
| Address tag | Cmd+8 | Ctrl+8 | Ctrl+8 |
| Phone number tag | Cmd+9 | Ctrl+9 | Ctrl+9 |
| Follow up today | Cmd+Shift+1 | Ctrl+Shift+1 | Ctrl+Shift+1 |
| Follow up tomorrow | Cmd+Shift+2 | Ctrl+Shift+2 | Ctrl+Shift+2 |
| Follow up this week | Cmd+Shift+3 \* | Ctrl+Shift+3 | Ctrl+Shift+3 |
| Follow up next week | Cmd+Shift+4 \* | Ctrl+Shift+4 | Ctrl+Shift+4 |
| Find tags | Cmd+Shift+F | Ctrl+Shift+F | Ctrl+Shift+F |
| **Add to the page** |  |  |  |
| Link | Cmd+K | Ctrl+K | Ctrl+K |
| Equation | Option+= | Alt+= | Alt+= |
| Screen clipping | Cmd+Shift+S | Ctrl+Shift+S | Ctrl+Shift+S |
| Today's date | Option+Shift+D | Alt+Shift+D | Alt+Shift+D |
| The time now | Option+Shift+T | Alt+Shift+T | Alt+Shift+T |
| The date and time | Option+Shift+F | Alt+Shift+F | Alt+Shift+F |
| **Pages and sections** |  |  |  |
| New page | Cmd+N | Ctrl+N | Ctrl+N |
| New page under this one | Cmd+Option+Shift+N | Ctrl+Alt+Shift+N | Ctrl+Alt+Shift+N |
| New section | Cmd+T | Ctrl+T | Ctrl+T |
| Next page | Cmd+Fn+Down | Ctrl+Page Down | Ctrl+Page Down |
| Previous page | Cmd+Fn+Up | Ctrl+Page Up | Ctrl+Page Up |
| First page | Option+Fn+Left | Alt+Home | Alt+Home |
| Last page | Option+Fn+Right | Alt+End | Alt+End |
| Next section | Ctrl+Tab | Ctrl+Tab | Ctrl+Tab |
| Previous section | Ctrl+Shift+Tab | Ctrl+Shift+Tab | Ctrl+Shift+Tab |
| Move this page up | Option+Shift+Up | Alt+Shift+Up | Alt+Shift+Up |
| Move this page down | Option+Shift+Down | Alt+Shift+Down | Alt+Shift+Down |
| Make this page a subpage | Cmd+Option+\] | Ctrl+Alt+\] | Ctrl+Alt+\] |
| Move this page up a level | Cmd+Option+\[ | Ctrl+Alt+\[ | Ctrl+Alt+\[ |
| Switch notebook | Cmd+G | Ctrl+G | Ctrl+G |
| Back to the page before | Option+Left | Alt+Left | Alt+Left |
| Forward again | Option+Right | Alt+Right | Alt+Right |
| Page title | Cmd+Shift+T | Ctrl+Shift+T | Ctrl+Shift+T |
| Lock every protected section | Cmd+Option+L | Ctrl+Alt+L | Ctrl+Alt+L |
| **Find and view** |  |  |  |
| Search all notes | Cmd+E | Ctrl+E | Ctrl+E |
| Find | Cmd+F | Ctrl+F | Ctrl+F |
| Find on this page, or the next match | Fn+F3 | F3 | F3 |
| Previous match on this page | Shift+Fn+F3 | Shift+F3 | Shift+F3 |
| Spell check | Fn+F7 | F7 | F7 |
| Thesaurus | Shift+Fn+F7 | Shift+F7 | Shift+F7 |
| Email this page | Cmd+Shift+E | Ctrl+Shift+E | Ctrl+Shift+E |
| Read aloud | Cmd+Option+Space \* | Ctrl+Alt+Space | Ctrl+Alt+Space |
| Dock to the side of the screen | Cmd+Option+D \* | Ctrl+Alt+D | Ctrl+Alt+D |
| Page in new window | Cmd+M | Ctrl+M | Ctrl+M |
| Only the page | Fn+F11 \* | F11 | F11 |
| Zoom to 100% | Cmd+0 | Ctrl+0 | Ctrl+0 |
| Zoom in | Cmd++ or Cmd+= | Ctrl++ or Ctrl+= | Ctrl++ or Ctrl+= |
| Zoom out | Cmd+- | Ctrl+- | Ctrl+- |
| **Everywhere** |  |  |  |
| Save | Cmd+S | Ctrl+S | Ctrl+S |
| Open a file | Cmd+O | Ctrl+O | Ctrl+O |
| Print | Cmd+P | Ctrl+P | Ctrl+P |
| Undo | Cmd+Z | Ctrl+Z | Ctrl+Z |
| Redo | Cmd+Y | Ctrl+Y | Ctrl+Y |
| Cut | Cmd+X | Ctrl+X | Ctrl+X |
| Copy | Cmd+C | Ctrl+C | Ctrl+C |
| Paste | Cmd+V | Ctrl+V | Ctrl+V |
| Search for a command | Option+Q | Alt+Q | Alt+Q |
| Show or hide the ribbon | Cmd+Fn+F1 | Ctrl+F1 | Ctrl+F1 |
| Move to the next part of the window | Fn+F6 | F6 | F6 |
| Move to the previous part of the window | Shift+Fn+F6 | Shift+F6 | Shift+F6 |
| Save as, or export | Fn+F12 | F12 | F12 |
| Close the window | Cmd+W | Ctrl+W | Ctrl+W |
| Start or stop dictation | Option+\` | Alt+\` | Alt+\` |
| Show this list | Fn+F1 | F1 | F1 |
| Open a tab | No shortcut | Alt and the letter of the tab | Alt and the letter of the tab |

\* macOS normally uses these keys itself. To use them here, turn off the macOS one in System Settings > Keyboard > Keyboard Shortcuts.

Some Linux desktops also keep a few Alt and Ctrl+Alt keys for themselves. You can change those in the settings of the desktop.

## Notes workspace and interoperability

- Organise local notebooks into section groups, sections, pages and nested subpages. Start pages from built-in blank, meeting, project, study, lecture, study-guide, to-do, weekly planner, reading, journal, research and Cornell templates, plus Brightdesk-native dot-paper and colour-page styles.
- Edit and search notes locally, with tags, page versions, attachments, reminders and drawing tools.
- Recover deleted pages and their nested subpages from a local recycle bin before choosing permanent deletion.
- Pin a page with **Pin page** in the Organise pane to list it under **Pinned pages** at the top of the page list, newest pin first, from any notebook. Pages in locked sections are not listed. Pins are saved with the notebook on this device.
- Saving a Brightdesk `.bdesk` project includes Notes attachments from active pages and the recycle bin; restore verifies attachment checksums and recreates the local files.
- Import compatible portable notebook folders through a read-only inspection and preview, then confirm conversion into a separate Brightdesk notebook.
- Export Brightdesk notebooks to the compatible portable folder format with page content, supported attachments and bounded metadata; existing destination folders are not overwritten.
- Import local Microsoft OneNote `.one` sections, `.onetoc2` notebook folders and `.onepkg` cabinet notebook packages through the local native helper; export Brightdesk notebooks to `.one`/`.onetoc2` formats.
- When the primary OneNote parser cannot read a selected section or notebook index, a second read-only compatibility parser can recover supported `.one` content, embedded files and handwriting; it also reads OneDrive/SharePoint revision-store packaging.
- Exchange notebooks between compatible folder formats and Microsoft OneNote through the Brightdesk Notes model and its adapters. See the [three-way integration blueprint](docs/NOTES_THREE_WAY_INTEGRATION_BLUEPRINT.md) and [current OneNote export implementation notes](docs/ONENOTE_EXPORT_RESEARCH.md).

**Compatibility and release boundaries:** The compatible portable folder format version 0 is a draft and is unstable, with no embedded version marker. Unchanged imported Markdown pages retain their original source for portable-folder round-trips; edited pages export as HTML rather than restoring stale source. Protected sections and unsupported embedded OneNote content remain outside the supported scope. `.onepkg` archives are extracted locally under strict CAB path and size limits. Brightdesk's internal OneNote read-back is not proof of acceptance by Microsoft OneNote desktop; independent open/save/reopen testing remains outstanding. The portable-folder and OneNote adapters and their regression tests are committed on `main`, but independent application acceptance and Windows/macOS/Linux verification remain outstanding. These integrations are not described as release-verified until those checks pass.
## Separate NoteCraft and Microsoft OneNote sources

These integrations live in separate, correctly named folders on the default `main` branch:

- `vendor-notecraft/` contains Brightdesk's separate NoteCraft portable-notebook folder integration.
- `vendor-onenote/` contains the Microsoft OneNote reader, writer and package helper, and its NoteCraft-derived source dependencies consolidated under `vendor-notecraft/third-party/`.

Keep these two integrations separate. Do not combine them into one shared folder or move either to a separate working branch. Some OneNote format crates retain the upstream name `ideademic-notecraft`; those are OneNote implementation dependencies, not the separate portable NoteCraft integration in `vendor-notecraft/`.

### Start-up and import/export repair (16 December 2026)

- The Notes window starts without script errors again. Page scripts no longer clash in the shared global scope, and the toolbar import and export buttons are connected to their handlers.
- Attaching a file, portable notebook-folder import and export, and OneNote export planning no longer stop with an error. Attachments larger than about 4 MB pass their base64 check instead of overflowing the regular-expression stack.
- Language settings are no longer nested inside a hidden workspace.
- `tests/page-startup.test.js` and `tests/notes-interop-regressions.test.js` cover these cases.

## Desktop installers

| Platform | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) and archive (.zip) |
| Linux | x64 AppImage and Debian package (.deb) |

Installers are built and verified by this repository's release workflow. Publishing a GitHub Release is a separate manual choice and is disabled by default.

The complete ten-product desktop suite remains available from [Brightdesk-suite](https://github.com/conz20/Brightdesk-suite).

### Brightdesk Notes on a Mac

The Mac installers are offered to customers once Apple has approved them and one has opened with no warning on a real Mac. Nobody is asked to change a security setting. macOS asks once for the microphone the first time you dictate. The last screen of the Mac installer appears in the language your Mac uses; any language Brightdesk Notes does not offer shows English.

A check for updates sends nothing about you, your work or your computer: `tests/update-privacy.test.js` checks this.

## Quality and security

Pull requests and pushes run one Ubuntu-based product validation job, including the dependency lock, third-party licence, release-preflight and high-severity dependency checks. Windows/macOS cross-platform tests and native-helper checks are separate owner-triggered workflows so they do not consume the private Actions allowance on every push. Dependabot checks npm packages and GitHub Actions weekly.

The macOS installer is universal: it runs on Apple-chip and Intel Macs. After the installer matrix, a GitHub-hosted Intel Mac (`macos-15-intel`) takes the same macOS installer, checks that its Rust OneNote helper exports and reads back a notebook there, and installs it, uses it without internet, installs it again and uninstalls it. Each installer also gets a SHA-256 checksum: it is written and checked on the machine that built it, checked again on the Intel Mac, and checked once more before an approved release, which then attaches only the installers and one `SHA256SUMS.txt` file.

## Run from source

Use Node.js **26.15.1**.

The current `main` branch pins Electron **45.8.3**, which embeds Node.js **24.24.0**. Word import previews use Mammoth **1.13.1**. Word export uses the docx library **9.18.0**. Brightdesk Voice is installed from its pinned Git revision over HTTPS, so a fresh install does not need GitHub SSH keys. Electron's bundled runtime is separate from the development runtime. The separate consolidated toolchain update in [Brightdesk Notes PR #51](https://github.com/conz20/Brightdesk-Notes/pull/51) remains a draft and is not treated as merged or verified.

    npm ci
    npm start

To build and verify an installer on its native operating system:

    npm run dist:product:mac
    npm run verify:product:mac

Use win on Windows or linux on Linux instead of mac.

## Project structure

- src/ — Brightdesk desktop renderer and product modules.
- `src/branding/icons/notes.svg` — original Brightdesk Notes application icon.
- `src/branding/previews/notes.svg` — vector drawing of the real window.
- scripts/ — build and release verification tools.
- tests/ — automated product and shared-engine tests.

## Related project

[Brightdesk Office Suite](https://github.com/conz20/Brightdesk-suite) brings all ten approved Brightdesk products together in one desktop installer.

## Licence and project identity

Brightdesk Notes source code is licensed under the standard MIT License in [LICENSE](LICENSE). MIT permits use, modification and redistribution of covered code, including commercial use and sale, provided the required notices are retained. Official Brightdesk downloads remain free of charge; that distribution policy does not narrow the MIT rights already granted.

MIT does not grant a general right to present a modified build as an official Brightdesk release or to use Brightdesk branding misleadingly. Third-party dependencies, fonts and other bundled resources retain their own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The portfolio-wide [licensing and brand standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/LICENSING_AND_BRAND_STANDARD.md) and [official release identity policy](https://github.com/conz20/Brightdesk-suite/blob/main/BRAND-AND-RELEASE-IDENTITY.md) explain those boundaries.

## CI and installer build cadence

The routine private-repository validation pipeline is prepared in [`.circleci/config.yml`](.circleci/config.yml). It uses pinned Node.js **26.15.1** and Rust **1.101.0**, runs the Node.js tests, Rust formatting/tests/Clippy, Linux native-helper build, release preflight, dependency audit and README freshness check. It is configured for the `main` branch only and uses one medium Linux Docker job.

**Activation is required:** the repository owner must create or sign in to a CircleCI Free account, connect GitHub, and grant the CircleCI GitHub App access to **Brightdesk-Notes only**. This gives CircleCI access to the private source code so it can check out and validate the repository. CircleCI's published Free plan currently states no credit card is required, includes 30,000 credits per month (up to 3,000 minutes on the medium Docker resource class used here), and supports up to five active users. Free credits are capped; builds stop when they are exhausted. Do not select a paid plan or purchase extra credits. See [CircleCI Free pricing](https://circleci.com/pricing/) and [CircleCI's GitHub connection steps](https://circleci.com/docs/guides/getting-started/create-project/).

Until that one-time connection is approved, **CircleCI has not run and no passing result is claimed**. GitHub Actions automatic push, pull-request and scheduled runs are disabled for this private repository while the monthly included compute is exhausted. Its owner-only manual workflows remain available from `main` for the cross-platform tests and installer builds. The installer workflow defaults to **off**; release publishing remains a separate explicit opt-in. No repository is made public and no paid Actions usage is enabled.

## Documentation freshness

The root README is maintained alongside the product, not as an end-of-project task. Every pull request that changes application code, tests, UI, design assets, screenshots, icons, configuration, dependencies, packaging, or build/release workflows must also update this README in the same pull request. Keep feature status, screenshots and visual references, application icons, setup/build instructions, platform compatibility, and repository links aligned with the latest verified implementation. Describe planned or untested functionality as planned, never as completed. The **README freshness** GitHub Actions check requires a root `README.md` update whenever a pull request or direct push to `main` changes a non-Markdown file; a passing check confirms inclusion, while reviewers remain responsible for checking factual accuracy and current visuals.


## Shared local storage foundation

This product vendors the browser-compatible JSON storage helper from [Brightdesk Common Libraries](https://github.com/conz20/Brightdesk-Common-Libs/blob/0f1bd6bc1c4d88466dea4bd35f89f69660ad7d3c/src/browser/json-storage.js). The upstream commit is `0f1bd6bc1c4d88466dea4bd35f89f69660ad7d3c`; the source Git blob is pinned to `c32eed522d283bcf24aeda25729c79f655b37497`.

The checked-in copy is loaded locally before the renderer. It is not fetched from a package registry or any remote service at runtime. Existing document keys are preserved: current documents continue to save under `brightdesk-docs-v3`, legacy `brightdesk-docs-v2` data remains readable, and setup preferences remain under `brightdesk-app-setup-v1`. Document content and settings remain on this device.

## Customer network policy

Once installed, this product uses the internet for two things: to check for, download and install official Brightdesk updates, and to load or download a free font marked with a cloud and arrow when you choose it or open your own work that uses it. Fonts come from the publisher's public files, no account is needed, and nothing you write is sent. The product does not provide separate in-product installer downloads, customer accounts, passwords, profiles, subscriptions, cloud storage or online services. Normal product work remains local and available offline. Initial installer distribution takes place outside the running product. Spelling checks run locally. Already-installed, integrity-verified dictionaries remain available offline. Entries that are not included in this build are catalogue information only and cannot be downloaded in-product. Future dictionary pack discovery, download and updates must use verified official Brightdesk resources; automatic hybrid fallback and the complete pack catalogue are still pending for this product.


## Shared local JSON storage

Notes uses the Brightdesk Common-Libs JSON storage helper from a checked-in local copy at `src/vendor/brightdesk-common-libs/json-storage.js`. The renderer loads it before `app.js`; no package registry, GitHub access or runtime network request is required. `src/vendor/brightdesk-common-libs/UPSTREAM.json` records the exact upstream revision and Git blob SHA. The consumer test verifies that provenance and the local storage contract.

## Application identity

The Electron main process validates the configured product ID against the shared ten-product catalogue exported by `src/standalone-downloads.js`. The startup import is covered by `tests/main-product-catalog.test.js`, which guards the approved product list so unsupported IDs cannot enter the product launch path.

## Test discovery

`npm test` uses Node.js 26's built-in automatic test discovery (`node --test`). It runs discovered test files under `tests/`, including newly added regression tests, without maintaining a manually curated file list. Platform-specific installer acceptance must still be run on the relevant native operating system; a macOS test run does not verify Windows or Linux installer behaviour.

## Offline acceptance

`tests/offline-acceptance.e2e.test.js` opens the real Notes three times with the network turned off, using a new, empty profile. `tests/offline/network-recorder.js` blocks every connection the main process or any window tries to make and writes each attempt down. The test checks:

- the first-start agreement, a new page, and a bundled language pack all work without a connection;
- typing still saves while an update check fails, and the check can be tried again without restarting;
- after closing and reopening, all the work is still there and local search finds it;
- no request carries the notes, and nothing tries to reach anywhere except the official update locations. In the current run, Notes made no network attempts at all.

The installed-program check (`scripts/verify-offline-work.js`) accepts that the Windows and macOS installers collect the Terms agreement during installation, so the installed program opens straight into the product there. On Linux the check still requires the first-launch Terms window.

If that check cannot find the note it made, it lists the saved files before and after Notes was opened again and says which of them hold the note. This separates a note missing from the disk from a note that Notes did not load.

It needs a display, so `npm test` skips it. Run it with `BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline` on Windows or macOS, and add `xvfb-run -a` in front on Linux. Set `BRIGHTDESK_OFFLINE_REPORT` to a folder to keep the evidence files. `.github/workflows/offline-acceptance.yml` runs it on Windows, macOS and Linux for every change to Notes and keeps the evidence for 30 days.

This runs Notes from its source code.

### Offline acceptance on the installed program

`scripts/verify-installed-acceptance.js` runs the cases of the Brightdesk offline-first test matrix on the program the installer puts in place. `scripts/verify-installer.js` calls it for every installed form (Windows installer, macOS disk image and package, Linux deb package and AppImage), and the installer workflow keeps a report of every case for 30 days (the `Brightdesk-Notes-offline-evidence-<platform>` files of each run). The internet is replaced by a stand-in that refuses requests, or later lets a secure connection begin and hangs up, and keeps the first bytes of each request. It checks:

- OF-003: a notebook, a section and pages are made, edited and reordered; a local text file is attached and opened; search finds the page and the file's words; the bundled speech model starts and processes one second of generated sound with no internet, and the report says which words, if any, came out of that made-up sound; recognising real speech is not checked (the test computers have no microphone);
- OF-004: a Markdown file is imported through the real file field, converted back to Markdown locally and found by search. "OF-004 export file" then presses Export Markdown in the installed program, answers the system's Save window inside the program's main process (reached with `--inspect`, nothing in Notes changed for the test) and reads the Markdown file back from disk; if the main process cannot be reached, that case is recorded as not run;
- OF-005: a backup stopped half way (the `.part` folder its writer leaves) is not offered, the last complete backup opens with every note, and a new one can be made. The notebooks themselves live in Chromium's local storage, whose journal cannot be stopped at a chosen byte from outside;
- OF-007 and OF-008: an optional font download and the update check fail cleanly offline while typing still saves; after reconnecting, nothing is repeated by itself and asking for new fonts works again without a restart;
- OF-010: unique marker words in notes, file names and folders appear in no request, and only the update and Brightdesk-Fonts addresses are asked for;
- OF-011: bundled fonts and language packs work offline and a language that is not provided gives only its own message. A wrong word typed in a text box gets a correction from the right-click menu;
- OF-012: notes in the earlier one-page storage format become a notebook page offline and are saved in the current format.

`tests/installed-acceptance.test.js` proves the stand-in internet catches customer words in an address, a header or the start of a secure connection. The update check is not yet configured in these builds, so a real update feed failing has not been tested, and the offline-first status stays **In progress**.

## Dependency security

ExcelJS's nested `unzipper` dependency is pinned to the patched `0.12.5` release. The lockfile and regression test guard the resolved version, and GitHub Actions runs the high-severity npm audit.

## Imported Microsoft source code

The Microsoft Fluent UI Web Components source snapshot is committed on this repository's `main` branch under `src/vendor/microsoft/fluentui-web-components/` for engineering review. It is not yet loaded by the Brightdesk Notes runtime. Before use, the complete FAST dependency set must be bundled locally, Brightdesk styling and accessibility reviewed, and product tests passed. See [the Microsoft source import map](docs/MICROSOFT_SOURCE_IMPORT_MAP.md).

Brightdesk is an independent product and is not affiliated with Microsoft. These source imports do not change that.

## Installer build script

`scripts/build-app.js` starts electron-builder's own CLI with the running Node.js binary rather than `npx` through a shell, so installer builds on Windows also work from folders whose paths contain spaces or shell characters. `tests/build-app-invocation.test.js` covers this.

The installer builder uses `tar` 8.2.3, which fixes the high-severity `tar` notices of December 2026, including those published late in the month. `tar` is a build tool only and is not part of the installed app.

Saving and exporting never write into the old file. `src/safe-save.js` writes a complete new file beside it, flushes it to the disk and only then gives it the old file's name, so a save that stops half-way leaves the last saved file whole.

## README freshness check

`.github/workflows/readme-freshness.yml` declared its checkout settings twice, so GitHub rejected the file and the check never ran. It now has a single checkout configuration and runs on every push and pull request.

## Local dependency folder

The `.gitignore` file keeps the locally installed `node_modules/` folder out of the repository, so dependency installs never show up as untracked changes.


## Native integration source

The portable NoteCraft folder importer, exporter and related feature adaptations live in [`vendor-notecraft/`](vendor-notecraft/). That folder contains the Brightdesk Notes integration code and its source and compatibility notes.

Microsoft OneNote helper code remains separately under [`vendor-onenote/`](vendor-onenote/), including the OneNote reader/writer, package helper and OneNote-specific licences. The NoteCraft-derived source libraries it uses remain together in `vendor-notecraft/`.

Brightdesk Notes remains the product and owns its customer interface and branding. NoteCraft folder format 0 is draft and unstable; successful internal import/export tests do not replace acceptance against the independent NoteCraft application.

### Start-up repair, 17 December 2026

Brightdesk Notes could not open after the recycle bin and NoteCraft folder changes of 16 and 17 December. The line that starts `reorderNotesNotebook` in `src/app.js` had been removed by accident, and two files in `vendor-notecraft` still loaded `notes-markdown` from their old folder. Both are repaired.

The window also stayed unusable because `src/preload.js` loaded another source file, which Electron's sandbox does not allow. The page already loads that file itself, so the extra copy was removed. `tests/notes-interop-regressions.test.js` now checks every preload script.

Notebook folder export now accepts pages that keep their original Markdown, including pages with attachments, and applies the same content checks to them. A Markdown page that fails those checks is exported as cleaned HTML instead. Repeated export and import no longer adds another attachment list each time.

### Installer tooling

Notes uses electron-builder 26.18.1 and electron-updater 6.8.12, the same versions as the other Brightdesk products. The Windows uninstaller patch expects that version, and `tests/nsis-uninstaller-patch.test.js` fails if the two differ.

The OneNote helper is built on one machine and packed on another. GitHub does not keep file permissions between them, so the installer build makes the helper executable again on macOS and Linux before packing it.

### Spelling dictionaries and the network

On Windows and Linux, Electron's built-in spell checker used to download dictionaries from a Google server when the program opened. `src/spellcheck-network.js` stops that. English word lists (Australia, Canada, United Kingdom and United States) come with Brightdesk Notes in `src/spelling/` instead, and `src/bundled-spelling.js` puts them where the checker looks. Spelling follows the English of the computer. Windows uses its own list where it has one. macOS uses its own spell checker.

Wrong words are underlined in red while somebody types. A right click in a text box offers up to five corrections, with Cut, Copy and Paste (`src/spelling-menu.js`). There is no "add to dictionary" yet. There are also lists for French, German, Spanish, Italian, Russian, Turkish, Dutch, Swedish, Greek, Persian, Hebrew, Romanian, Danish, Czech, Indonesian, Korean, Norwegian, Polish, Brazilian Portuguese, Slovak, Ukrainian and Vietnamese. Windows checks other languages where it has them. Linux does not. `tests/spelling.e2e.test.js` checks this in the real program, with the offline checks.

The word lists are the files Electron publishes with version 45.8.3 (`src/spelling/files.json` has their SHA-256). They are made from SCOWL. Their licences are beside them.

### NoteCraft export and ordinary text

The export safety check now looks for event handlers and unsafe addresses inside HTML tags only. Pages with ordinary text such as "one = 1" or "Data: 5 rows" can be exported. Event handlers without a space before them, and addresses disguised with HTML codes, are refused as well.

### Spelling in more languages

The word lists described above are for English. The lists for French, Italian, Russian, Dutch, Swedish, Persian and Romanian are also the files Electron publishes. Those for German, Spanish, Turkish, Greek, Hebrew and Danish are made from the makers' own files with Chromium's converter, and so are those for Czech, Indonesian, Korean, Norwegian, Polish, Brazilian Portuguese, Slovak, Ukrainian and Vietnamese, from the packages of Ubuntu 24.04. `src/spelling/more-languages.json` has their SHA-256 and licences, `README-more-languages.txt` has the notes of their makers, and the source files are in Brightdesk-Localization. `src/more-spelling.js` puts a list where the checker looks when its language is chosen.

Arabic, Filipino, Finnish, Hungarian, Malay and Urdu are checked by `src/own-spelling.js` on Windows and Linux, because the built-in checker has no good list for them. It runs Hunspell, the engine LibreOffice and Firefox use, in a thread of its own on this computer. `src/own-spelling/` has the engine, the lists and their licences, and each file's SHA-256 is checked before use. With these, 37 of the 60 languages have spelling.

### Saved work after a sudden stop

`src/storage-durability.js` writes saved work to disk every second. Before this, work shown as saved could be lost if the program was forced to stop within a few seconds. Changes from the last second or so can still be lost.

### A window that stops

If the Notes window stops working, `src/frame/window-recovery.js` says so and offers **Restart** and **Close**. Before this, the window stayed blank without a word. Restart opens the window again with the saved work. Changes that had not been saved, with AutoSave off, may be lost, and the message says so. After three stops within two minutes, it also says what else to try. The message is in the language chosen for the menus, and in English if those words cannot be read. Nothing is sent anywhere.

`tests/window-recovery.e2e.test.js` stops the real window by force and looks for the saved work afterwards. It runs with the offline acceptance tests.

When a save fails, closing the window says so and keeps it open until the work is saved or the person chooses otherwise. The question is in the language chosen for the menus.

Saved work that cannot be read is never written over. Brightdesk Notes keeps the damaged copy on this computer, starts without it, says so in the chosen language and offers to save the copy as a file. The next damaged copy takes its place.

### Language files after an update

The program used to refuse to start when the language file on the computer differed from its own, which every update with new wording would have caused. `src/language-pack-store.js` now replaces that file with the copy inside the program. A changed file is never used.

### Mac install window and Linux software centres

The `.dmg` opens a window in the colours of the Brightdesk Notes icon. `scripts/make-mac-window.js` draws only the background, from `installer/mac-window/layout.js`; the icon in the window is the product's own. The window still needs to be looked at on a real Mac.

`installer/linux/org.brightdesk.notes.metainfo.xml` is what Linux software centres show about Brightdesk Notes. The `.deb` puts it in place. Screenshots and the release date are added when the first version is published.

### Installer icon

The Windows, macOS and Linux installers use the icon files in `installer/icons/`, made from `src/branding/icons/notes.svg`. Sizes up to 48 pixels use a simpler drawing, so the icon stays clear on a taskbar. The finished installers still need to be looked at on a real Windows, macOS and Linux computer. The 16 and 32 pixel Mac icons are stored in macOS's classic colour and mask form, because macOS can misread PNG pictures at those sizes. `tests/installer-icon.test.js` checks this, and the daily Mac job asks macOS itself to open every size.

### Files opened from the computer

`src/open-from-computer.js` lists the kinds of file Brightdesk Notes offers to open, and keeps the file that was asked for until the window is ready. Windows and Linux name the file when the program starts; macOS sends it to the program. While Brightdesk Notes is open, a second file goes to the open window. The window is told only that a file is waiting, so it cannot ask for a file by name.

The installers offer Brightdesk Notes under Open with and never take a kind of file away from another program: `installer/file-types.nsh` does this on Windows, and `electron-builder.app.config.js` on macOS and Linux. `scripts/verify-open-file.js` tries it with the installed program in the installer checks on Windows, macOS and Linux.

### Recent work

The Files page of the Brightdesk Suite lists what was worked on last. For that, `src/recent-work.js` keeps the title and the time of up to 20 changed pieces of work in the folder `Brightdesk Recent Work`, beside this program's own data folder. The work itself is not copied and nothing leaves the computer. Deleted work is taken off the list.

Opening the program while it is already open now shows the open window. Two copies at once could not both save their work.


### Button names in a narrow window

When the window is too narrow for every name, small buttons show only their icon. Buttons without an icon, such as Heading 1, Heading 2 and Normal, keep their name. `tests/ribbon-fit.test.js` checks this.

### Readable text

The hint in an empty box, the hint on an empty page, the number in the recycle bin and the name on every section tab have colours chosen for this: all can be read in light and dark mode (a contrast of at least 4.5 to 1). `tests/readable-text.test.js` checks this.

### Mac microphone and camera permission

A signed Mac build blocks the microphone and camera unless the installer declares them. `installer/entitlements.mac.plist` now does, so dictation and local voice conversion can ask for permission once the installers are signed. This has not been tested in a signed build, because signing credentials are not set up yet.

## Local voice conversion

Brightdesk Notes opens the shared Brightdesk Voice conversion manager from its own Electron shell. The manager imports compatible local VFRM model packages, records the user's licence and source-voice permission confirmations on this device, selects input/output devices, and starts or stops the native local conversion session. Dictation remains a separate speech-to-text feature.

The installer builds the pinned local RVC CPU host and matching oneDNN THREADPOOL runtime and packages them as native resources alongside existing Notes assets. No model weights or voice samples are bundled. Imported model assets have their own licences and consent requirements.

**Rollout status:** part of the current source, not yet in a released installer. Automated checks build the installers with the Voice engine inside on Windows x64, macOS universal and Linux x64. Converting a real voice with a licensed model, microphone and speakers has not been tested yet.

### Passwords, sound, words in pictures and handwriting

- **Password-protected sections.** Review > Password encrypts the pages and files of a section on this computer (AES-256, with a key opened by the password). Saved work and project copies hold only the locked form. A section locks again with Lock all (Ctrl+Alt+L), after ten minutes without use and when Notes closes. A forgotten password cannot be recovered. Pages deleted from a protected section are deleted for good, because the recycle bin has no password.
- **Sound recording.** Insert > Record sound records into the open page, with pause and stop. The recording is a file of the page and plays in Page details. One recording can be about 50 minutes long.
- **Words in pictures.** Notes reads the words in attached PNG, JPEG, GIF and WebP pictures, so search finds them, and Copy words copies them. Reading works best with English.
- **Handwriting to text.** Draw > Ink to text turns pen writing, or only the selected part, into typed text. Undo brings the drawing back. Check the result, because unclear writing can be read wrongly.
- **Handwriting to equations.** Draw > Ink to equation reads fractions, roots, powers, sums and integrals written with the pen, or only the selected part. The result opens in the equation editor with a preview, so it can be corrected before it goes on the page. Undo brings the drawing back. It works offline. Write one equation at a time, with clear letters: unclear writing can be read wrongly.
- **All of this works without the internet.** Reading uses the PP-OCRv5 mobile model from PaddleOCR (Apache-2.0) and ONNX Runtime Web (MIT). Both are packed with Notes.
- **OneNote helper in installers.** The installer settings looked for the OneNote helper in an old folder and then left it out. Both are repaired, and `tests/notes-packaging.test.js` checks it.

### Writing, tables, finding and page tools

- **Sums as you type.** Type a sum and an equals sign, such as `3*12.50=`, then a space or Enter, and the answer appears. It knows brackets, powers, percent, roots and a few functions. Text that is not one clear sum is left alone.
- **Table tools.** A tab that appears while the cursor is in a table: add and delete rows and columns, merge and split cells, cell colours, a header row, sorting, and saving the table as a CSV file. Tab goes to the next cell and adds a row at the end.
- **Find on page.** F3 marks every match on the open page, also when part of a word is bold, and steps through them. Nothing on the page changes.
- **More tags.** Remember for later, Definition, Highlight, Contact, Address and Phone number, on Ctrl+4 to Ctrl+9. Find tags can make a summary page with a link to each tagged line. Words in protected sections are left out of it.
- **More styles.** Headings 3 to 6, Quote, and Code with colours. Clear formatting, and Paste text only (Ctrl+Shift+V).
- **Symbols, calendars and dates.** Insert has a symbol and emoji picker, a calendar for a month or a whole year, and the date and time in the styles of the chosen language.
- **Templates of your own.** Insert > New page > Save page as template keeps any page as a template. Right-click a section to choose what its new pages start from.
- **Lock page.** Review > Lock page keeps the words and drawing of a page as they are until it is unlocked. It is not a password.
- **Getting around.** Back and Forward (Alt+Left and Alt+Right), Recent edits, Switch notebook (Ctrl+G), Duplicate for pages and sections, Make subpage, Move up a level, and Copy link to page.
- **Pictures.** Turn a picture, show only a part of it, and describe it for people who cannot see it. The attached file itself never changes.
- **Columns.** View > Columns sets a page in one, two or three columns, on the screen and in print.
- **Thesaurus.** Review > Thesaurus, or Shift+F7, lists English words that mean the same as the chosen word, with opposites. Choosing one puts it on the page, and Undo takes it back. It works offline and is for English only. The words are from WordNet 3.1 by Princeton University, with crude and abusive words and most names left out (`src/thesaurus/`, made by `scripts/build-thesaurus.js`).
- **Live captions.** Review > Live captions shows what is said near this computer as text in a bar at the bottom, in the same languages as Dictate. It works offline. Sound is never kept, and the words are gone when the bar closes unless you choose Put on page. It hears the microphone, not the sound of other programs.
- **Page in new window.** View > Page in new window, or Ctrl+M on Windows and Linux, opens the page in a small window that can stay on top of other programs. Changes show in both windows. Only the main window saves. Drawings show only in the main window, and pages with text boxes open only there.
- **Ribbon commands.** View > Ribbon commands: untick a command and it leaves the ribbon at once. Its keyboard shortcut keeps working, and Show all commands brings everything back.
- **Key tips.** Press Alt, or F10, and every tab shows a letter. Press the letter to open the tab, and every command shows one too. Esc goes back.
- **Notes linked to sound.** What you write while recording gets a small time at its end. Click it to hear what was said then. Untick Link notes to sound on the recording panel to leave the times out.
- **Linked notes.** Review > Linked notes: name the web address or page you are reading, and each paragraph you write gets a link to it. Notes only keeps the address; it opens in your browser when you click it.
- **Several pages at once.** Hold Ctrl (Command on a Mac) and click pages in the list, or hold Shift for everything between. Right-click to move, duplicate or delete them together. Deleted pages go to the recycle bin.
- **Ruler.** Draw > Ruler puts a ruler on the drawing. A line drawn along its edge is straight. Drag it, or turn it with its Rotate button or the mouse wheel.
- **Window colour.** View > Colour gives the window one of seven colours, in light and in dark.
- **My pens.** Draw > Keep this pen remembers up to ten pens with their colour and thickness. Right-click one, or press Delete on it, to remove it.
- **Check accessibility.** Review lists pictures without a description, tables without a header row, headings that skip a level, and links that show only an address.
- **Text direction, ink replay and calendar files.** View sets a page to run from right to left. Draw > Replay draws the ink again from the start. Follow up > Save as calendar file saves open tasks for another calendar program.
- **Folders of Markdown notes.** File > Open brings in an Obsidian vault or another folder of Markdown notes as a new notebook, with its links, tags and pictures. The folder is only read. Hidden folders and shortcuts to other places are skipped.

All of this works without the internet. It is Brightdesk's own code; NoteCraft was only used to see which tools were missing.

### More page tools

- **Screen clipping.** Insert > Screen clipping steps aside, shows a picture of the screen and keeps the part you drag over. Any attached picture can also be shown inside the page.
- **Video recording.** Insert > Record video records a short video with the camera, about four minutes for one file. The camera opens only after that button is pressed.
- **Recordings to text.** Write out words, beside a recording in Page details, types what was said. It understands English and uses the speech files that come with Notes.
- **Spreadsheets in a page.** Insert > Spreadsheet adds a small sheet with formulas. Cells copied from another spreadsheet can be pasted into it.
- **Insert space and Format Painter.** Insert space pushes the page down from where you drag. Format Painter copies the look of one text to another, and a double-click keeps it on.
- **Follow-up tasks and Find Tags.** Follow up adds a task for today, tomorrow, this week or next week, with a reminder at nine in the morning. A click on the box ticks a task. Find tags lists every tag and marks late tasks.
- **Dated backups.** Notes makes one backup on each day it is used and keeps the newest ten on this computer. History > Backups goes back to one, after backing up the notebooks as they are now. Backups asked for in the same second are made one after another, and each is kept.
- **Open a TXT, MD or BDESK file from the computer:** double-click it, or right-click it and choose Open with. A program you already use for these files stays the one that opens them.
- **Opening a file never loses your notebooks.** File > Open puts a text or Markdown file on a new page beside your other pages. Opening a Brightdesk project replaces the notebooks, so they are backed up first and the list of backups opens, ready to go back. If the backup cannot be made, or the file has no notebooks in it, nothing changes. `tests/open-keeps-notebooks.e2e.test.js` checks this in the real window.
- **Read aloud.** View > Read aloud reads the page, or only the words that are selected, with a voice of the computer. The sentence and the word are marked as it reads, and the speed and the voice can be changed. Only voices that work on the computer itself are used, so no words leave it.
- **Immersive Reader.** View > Immersive Reader shows the page in a calm full view with large text, wide spacing, paper colours, syllables and a line focus, and can read it aloud.
- **File printout.** Insert > File printout shows the pages of a PDF on the page. Word, Excel and text files get a PDF copy that is made on the computer, with simpler formatting than the original. The file itself is kept with the page.
- **Rule lines and grid lines.** View > Rule lines puts narrow, college, standard or wide lines, or one of four grids, on a page. The words sit on the lines. Dotted paper is visible on the screen again.
- **Stickers.** Insert > Stickers has 26 original Brightdesk stickers in three sizes.
- **Dock to side.** View > Dock to side makes Notes a narrow window at the right of the screen that stays in front of other programs. Full window puts it back.
- **Merging sections.** Right-click a section and choose Merge into another section to move all its pages there. Sections with a password are not merged.
- **Opening and saving OneNote notebooks.** The OneNote helper builds and passes its own tests again, every paragraph it saves names an author as the format asks, and names with a space before the dot are refused. The choices under File > Open and File > Export reach their tools again. Files have been saved and read back on Linux, but not yet opened in Microsoft OneNote.
- **Colour on bold text.** A colour, font or size on bold or italic text is now kept when the page is opened again.
- **Templates with real pictures**: 17 ready-made pages (among them meeting notes, a project overview, lecture and Cornell notes, a weekly planner, a to-do list, a journal, reading notes, a recipe, a travel plan, research notes and a class schedule) and 7 papers on the Home and New pages. Search or choose a group, look at a large picture, then press Create. The pictures are taken from Brightdesk Notes itself, in light and dark, so they show what opens. They come with the product and work offline. Some carry words or figures from ArtCraft's open-source DeckCraft, under the MIT licence; `THIRD_PARTY_NOTICES.md` has the credit.
- **Opens on Home, like Word**: the window starts on the Home page, with a blank file, the template pictures and recent work. Back or Esc goes straight to your work, and File > Options > Start up turns this off. The Save button on the Save as page looks the same before and after Print was opened. Insert equation has the look of the other main buttons. A new page has the cursor in its name, also when you choose it while the window is still starting. `tests/start-on-home.test.js`, `tests/save-button-look.test.js` and `tests/start-typing.e2e.test.js` cover it.
- **The empty file on top, with a real picture**: like Word, the empty file sits on its own "Start new" row above the templates on Home and New, as a large card with a picture of what opens, taken from the product itself in light and dark. `npm run templates:pictures blank` takes it again. A new section and a new notebook have their own picture beside it.
- **Light pictures, templates that follow your mode**: the template pictures you click on are always the light version, in light and dark mode alike. Once opened, a template follows your mode, so in dark mode it shows dark.
- **Your own templates**: import a template downloaded from Microsoft, Google, Canva or any other site (.docx, .dotx, .docm or .dotm). It is checked first: the file must really be what its name says, nothing inside may try to escape the file or swell to a huge size, and files holding programs are refused. Macros, ActiveX controls and objects from other programs are removed, and links that would fetch something are dropped. The computer's own virus scanner checks it too where one can be used (Microsoft Defender on Windows, ClamAV on Linux; macOS has none a program can call). A file that fails is moved to a quarantine folder and never opened. Imported templates appear under **Your templates** on the New page with a preview, open as new work and can be removed. They are kept in this product's user-data folder (`Templates/Imported`), apart from the built-in templates, so updates and reinstalling leave them in place, and they work offline. **Find templates online** opens template websites in your web browser; Brightdesk downloads nothing itself. Every installer build checks that an imported template is still there after installing again, after uninstalling and after installing fresh, on Windows, macOS and Linux. The reasons for refusing or changing a template are shown in every language Brightdesk speaks.


## Local Rust engine

OneNote sections, notebooks and packages are read and written on this computer by a small Rust program. Exported notebooks name Brightdesk Notes as the author of each paragraph, as Microsoft's format requires, and never the person. They have been read back by an independent reader; opening them in Microsoft OneNote itself is not yet checked. Every installer build starts the packaged program and checks that Rust exports a notebook and reads it back inside it, on Windows, macOS and Linux. Rust works only on this computer and has no network access. If the OneNote helper crashes without an answer, Brightdesk Notes starts it once more on a fresh private copy of the files. If it stops again, a plain message says that nothing was changed; the technical reason is written only to the local program log. There is no JavaScript OneNote reader or writer, so OneNote files need this helper. All other notebook work does not.

## The former Suite

Brightdesk Notes is a product of its own. The former Suite's welcome page, product list and product centre have been removed. If saved settings cannot be read, Notes still opens.

## While the window opens

Nothing is drawn until the Brightdesk Notes window has started. Before this, the page the window is built from showed for a moment each time the window opened.

## When the checks run

Every check runs on every change to Brightdesk Notes, on Windows, on macOS (Apple silicon and an Intel Mac) and on Linux: the tests, and the installers, which are built, installed and used offline, with their voice parts. The same checks also run once a day, early in the morning Sydney time, and in runs started by hand. A release builds and checks its own installers and their voice parts before anything is published. The owner asked for no check to be skipped, so a change can wait longer for GitHub's machines.

### Dependency security note

The build-time `js-yaml` dependency is locked to patched version `4.3.3` to address GHSA-2xrw-5p2q-h55j. Electron Builder remains pinned at `26.18.1`. This is a dependency and lockfile security update only; it does not change the product UI, customer data formats or application workflows.

### Stage 2 attachment replacement protection

Notes attachment replacement during restore, lock/unlock and recovery now uses the same flushed, atomic safe-save helper as document exports. The new failure-injection test stops the actual attachment replacement at file creation, partial write, flush and rename, verifies the previously stored attachment stays byte-for-byte intact with no partial file left behind, then confirms a subsequent replacement succeeds. Attachment IDs, file formats and the Notes customer workflow are unchanged.

