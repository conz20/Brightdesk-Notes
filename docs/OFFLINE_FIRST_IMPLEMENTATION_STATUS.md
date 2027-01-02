# Brightdesk Notes — Offline-First and Rust Implementation Status

**Repository:** Brightdesk-Notes  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

## The Options tab in the order of Word, 3 January 2027

Branch `feat/options-window`.

- **What it does:** File, Options is one tab with the pages of Word in its order, with Customise the ribbon and Quick Access Toolbar and more switches. People can make tabs and groups of their own. The choices are kept on this computer. Import and Export use a file that somebody chooses. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 1161 passed, 0 failed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, every page and every switch is clicked, in light and dark. No request was attempted.
- **Windows and macOS:** outstanding until the checks have run there.

## Ribbon and toolbar with ticks only, 2 January 2027

Branch `feat/settings`.

- **What it does:** both lists of the page are about ticks. A tick shows a tab, or puts a button in the title bar. Nothing is added, removed or moved by hand, and nothing leaves its group. The ribbon also fits the window as soon as it is drawn, so the page under it does not move. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 1106 passed, 0 failed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed, with the network off. No request was attempted.
- **Windows and macOS:** outstanding until the checks have run there.

## Ribbon and toolbar, 2 January 2027

Branch `feat/settings`.

- **What it does:** File, Options, Ribbon and toolbar lists everything on the ribbon behind arrows, with the pictures of the ribbon, and changes the small buttons in the title bar. The choices are kept on this computer. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 1102 passed, 0 failed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, the list is compared with the ribbon itself, and a button is added to the title bar, moved, pressed, removed and still there after the window loads again. No request was attempted.
- **Also repaired:** the Draw tab was finished a moment late, so its Ink to text button could be put on another tab. It is now finished straight away.
- **Windows and macOS:** outstanding until the checks have run there.

## Settings in one place, 2 January 2027

Branch `feat/settings`, made from `97e992b5f3ac32a0419f2c3dc457ac28fd61b670`.

- **What it does:** File, Options shows every setting as groups of pages, with a search. Each switch is kept on this computer. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 1104 tests: 1091 passed, 0 failed, 13 skipped.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, every page opens, every switch is turned over and back, and search finds a setting. No request was attempted.
- **Windows and macOS:** outstanding until the checks have run there.

## Rust native support inventory

A Rust helper already exists at vendor-onenote, with a separate OneNote parser/reader integration under vendor-notecraft/third-party. It provides local OneNote import/format processing and is configured for native helper packaging. The helper has Rust source, a pinned parser dependency and licence notices. However, the repository audit says a committed locked Cargo dependency graph and exact-head native compile/installer acceptance were still outstanding. Treat it as existing Rust functionality whose **build, packaging and runtime acceptance are not yet verified**, not as proof that the everyday notebook experience is backed by Rust.

**Candidate workload:** local OneNote .one/.onetoc2 parsing and bounded attachment/content analysis. Reuse the existing helper and parser; do not add a second Rust engine for the same data path. Any new Rust work must be an isolated, measured local notebook/search/attachment workload with equivalent JavaScript fallback.

Required outcome:
- Generate and commit a reproducible locked Cargo dependency graph for the existing helper, subject to repository toolchain and licence rules.
- Build/package the helper for Windows, universal macOS and Linux and verify the installed Notes app invokes it using the existing bounded local protocol.
- The helper may only access user-selected staged files beneath its staging root; no network, shell execution or access outside the approved staging root.
- Preserve the Notes model, local storage and import validation; no remote sync/sharing/AI is part of this task.
- Benchmark any new Rust processing against the existing JavaScript path with synthetic or legally usable fixtures.
- Keep the JavaScript notebook/editor path usable if native helper loading or parsing fails.

## Offline-first acceptance record

| Requirement | Status | Evidence / commit |
| --- | --- | --- |
| Clean offline installation and first launch | Not yet evidenced | Outstanding |
| Create, edit, organise, save, close and reopen notebooks | Not yet evidenced | Outstanding |
| Notebooks, sections, pages/subpages, local search and attachments offline | Not yet evidenced | Outstanding |
| Local OneNote import/export and attachment processing | Not yet evidenced | Outstanding |
| Interrupted-save and recovery/version restore | Not yet evidenced | Outstanding |
| Local workflow continues during loss of connectivity | Not yet evidenced | Outstanding |
| Optional update/language-resource failure affects only that feature | Not yet evidenced | Outstanding |
| Approved optional functionality returns without app restart | Not yet evidenced | Outstanding |
| Outbound destinations limited to approved official update/resource hosts | Not yet evidenced | Outstanding |
| No note text, attachment contents, filenames or paths leave the device | Not yet evidenced | Outstanding |
| Installed fonts/dictionaries/language resources work offline | Not yet evidenced | Outstanding |
| Notebook migrations and backups preserve existing data offline | Not yet evidenced | Outstanding |
| Existing Rust OneNote helper builds and works from the packaged Notes app | Not yet evidenced | Outstanding |
| Helper staging-root, protocol and no-network security checks | Not yet evidenced | Outstanding |
| Rust format, Clippy, Cargo tests and native helper integration tests | Not yet evidenced | Outstanding |
| Windows packaged helper verification | Not yet evidenced | Outstanding |
| macOS universal packaged helper verification | Not yet evidenced | Outstanding |
| Linux packaged helper verification | Not yet evidenced | Outstanding |

## Evidence format

Record repository, full commit SHA, build/version, OS/version/architecture, network isolation method, test procedure, result, benchmark and CI/report link. Use synthetic data; keep personal notes, attachment content and private paths out of logs.

No feature may be marked complete solely because its design, parser source, or documentation exists.

## Packaged Rust evidence, 20 December 2026

GitHub does not start jobs for this private repository: its message names failed account payments or the spending limit. That hid a Rust helper that did not compile.

Linux x64 was checked by hand with Node.js 26.14.0, Rust 1.97.0 and Electron 45.8.0: format, Clippy with warnings as errors, 48 Rust tests, and a notebook exported and read back inside the packaged program.

**Outstanding:** Windows, macOS, the pinned Rust 1.101.0, and opening an exported notebook in Microsoft OneNote.

## Installed product evidence, 20 December 2026

`node scripts/verify-installer.js <win|mac|linux> <installer folder>` installs the finished installer, makes work through the product's own window with the internet cut off, ends the program without warning, opens it again, loses and regains the connection, installs again over the top, checks the work is still there, and uninstalls. Node.js 26.14.0, Electron 45.8.0.

| System | Result |
| --- | --- |
| Windows Server 2025 x64, installer, commit `7fa773e`, [GitHub job 156323781042](https://github.com/conz20/Brightdesk-Notes/actions/jobs/156323781042) | Passed |
| macOS arm64, disk image and package, commit `7fa773e`, [GitHub job 156323781073](https://github.com/conz20/Brightdesk-Notes/actions/jobs/156323781073) | Passed |
| Linux x64, deb and AppImage, commit `7fa773e`, [GitHub job 156323781034](https://github.com/conz20/Brightdesk-Notes/actions/jobs/156323781034) | Passed |
| Later merges of `main`, on Linux x64 from the source | Full test suite, required Rust and offline use passed; the installers are built and tested again in the pull request |
| macOS on Intel processors | Outstanding: GitHub's free Macs are Apple silicon; the universal build is not yet run on an Intel Mac |

The internet is replaced by a local stand-in that records every request made by the windows and by the program behind them. Nothing was requested until new fonts were asked for, and then only `raw.githubusercontent.com` was contacted. Automatic updates stay switched off until a release exists.

**Still outstanding:** upgrading from an older version (no earlier release exists, so the same version was installed again), Intel Macs, and importing and exporting files through the installed window while offline. With every network connection removed from the test computer, the full test suite passes, including a font download that drops halfway.

## Computer language detection, 27 December 2026

Branch `feat/computer-language-2026-12-27`, made from main at `6c4c5a0d6924fff4e7b191efc4ca4de051297c50`.

- **What it does:** the first start reads only the computer's own settings (Electron `app.getPreferredSystemLanguages()`, `app.getSystemLocale()`, `app.getLocale()` and `app.getLocaleCountryCode()`) and sets the menu, spelling, dictation and typing-font languages. No network request is made; the end-to-end check records every request the window makes that is not inside Brightdesk and expects none.
- **Offline:** the language packs, dictionaries, speech files and fonts it chooses from are all already on the computer. A font that would need a download is only named, never loaded.
- **Commands and results (Linux, Ubuntu 24.04 container, x64, Node.js 26.14.0, Electron from package-lock):**
  - `node --test tests/language-detection.test.js` — 17 of 17 passed. Without this change the file fails, because `src/language-detection.js` does not exist.
  - `npm test` — 953 tests: 945 passed, 0 failed, 8 skipped (the 4 end-to-end checks of this change, which need a display, and 4 that were skipped before).
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline` — 6 of 6 passed, the existing offline acceptance and font checks included.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/language-detection.e2e.test.js` — 4 of 4 passed: German, Thai, Welsh and Arabic computers; no requests outside the computer.
- **Windows and macOS:** outstanding until the Offline acceptance workflow on this pull request has run there. A test on Linux is not evidence for them.
- **Not yet done:** menus for the 59 catalogue languages that have no translation yet (marked "none yet" in the catalogue); the 33 translated menu packs are machine-made and marked as not yet checked by a native speaker; spelling for a language without a Brightdesk dictionary on Windows and Linux; dictation in languages without an offline speech model.

## OneNote helper crash, 30 December 2026

Branch `fix/rust-failure-fallback-2026-12-30`, made from main at `6c2998b4e15e5828b2b4309091c0995400e991e4`.

- **What it does:** If the OneNote helper crashes without an answer, Brightdesk Notes starts it once more on a fresh private copy of the files. If it stops again, a plain message says that nothing was changed; the technical reason is written only to the local program log. There is no JavaScript OneNote reader or writer, so OneNote files need this helper. All other notebook work does not.
- **Not started again:** a helper that answered (a damaged file, for example), timed out or was cancelled.
- **Commands and results (Linux x86_64 container, Node.js 26.14.0):**
  - `node --test tests/notes-onenote-helper-stopped.test.js` — 7 of 7 passed. Without the change, 5 of them fail. Real programs that crash stand in for the helper.
  - `npm test` — 1019 tests: 1010 passed, 0 failed, 9 skipped.
- **Windows and macOS:** outstanding until the installer checks on the pull request have run there.

## Opening a file keeps the notebooks, 1 January 2027

**What was wrong.** File > Open replaced every notebook with the opened file, without a question. Only the backup made once a day was left, so anything written after it was lost. This was seen in the real window with a text file and with a project.

**What happens now.** A text file becomes a new page. A project is checked, the notebooks are backed up, and only then does it take their place. A file of another product, a damaged project, or a backup that cannot be made leaves everything as it was. No network is used.

| Check | Where | Result |
| --- | --- | --- |
| `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/open-keeps-notebooks.e2e.test.js` | Linux x64, run from source | Passed. The same test fails without the change. |
| The same test | Windows, macOS | **Outstanding** |
| Installed copy | Windows, macOS, Linux | **Outstanding** |

## Update checks send no identifier, 1 January 2027

- **What was wrong:** the update library adds a lasting random number for each computer to every update check, and Brightdesk Notes did not stop it. That breaks section 4 of the contract.
- **What changed:** every computer now sends the same word. `tests/update-privacy.test.js` runs the real library and reads the headers it would send.
- **Also:** the steps for getting past a macOS security warning are gone from the install window, the installer's last screen and the README (owner's decision, 1 January 2027).
- **Checked on Linux x86_64, Node.js 26.15.1.** An installed copy, Windows and macOS: outstanding.

## Files opened from the computer, 1 January 2027

Branch `feat/open-from-computer-2027-01-01`.

- **What changed:** TXT, MD and BDESK files open by double-clicking them, or with Open with. File > Open now also takes the Markdown files it lists; before, it refused them.
- **What is kept:** a text or Markdown file is a new page beside the others. A project replaces the notebooks only after they are backed up. A file that cannot be used changes nothing.
- **Privacy:** the window is told only that a file is waiting, never its name or place. No network is used, and `scripts/verify-open-file.js` fails if anything about the files leaves the computer.

| Check | Where | Result |
| --- | --- | --- |
| `npm test` | Linux x64, Node.js 26.15.1 | Passed |
| `scripts/verify-open-file.js` with the packed program (not installed from a package) | Linux x64 | Passed: a file at the start, a second one while it is open, and a damaged one |
| The same script after installing, and the "Open with" entries | Windows, macOS, Linux | **Outstanding** until the installer checks of this branch have run |
| A real double-click by a person | Windows, macOS, Linux | **Outstanding** |
