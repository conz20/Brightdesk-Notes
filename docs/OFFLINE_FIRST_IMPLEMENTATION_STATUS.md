# Brightdesk Notes — Offline-First and Rust Implementation Status

**Repository:** Brightdesk-Notes  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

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

**Outstanding:** Windows, macOS, the pinned Rust 1.100.1, and opening an exported notebook in Microsoft OneNote.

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
