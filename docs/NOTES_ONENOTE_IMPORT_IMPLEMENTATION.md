# Brightdesk Notes OneNote import — implementation status

## Supported source formats

The first import path accepts a local OneNote .one section file or a .onetoc2 notebook table-of-contents file selected from its notebook folder. .onepkg is deliberately deferred; it requires a separate bounded CAB extraction layer and adversarial archive testing.

## Current import flow

1. The Notes UI invokes a native file picker in the Electron main process.
2. The user selects a .one file or .onetoc2 file.
3. A translated Cancel control becomes available while inspection runs. It sends a sender-checked cancellation request to the main process; the child helper is terminated and staging checks the abort signal while scanning/copying.
4. The main process stages a private copy of the selected input. For .onetoc2, only regular .one and .onetoc2 files under the selected notebook directory are copied.
5. Staging rejects symbolic links, special files, unsafe/non-portable paths, case-insensitive path collisions, source changes during copy and files exceeding configured byte/file/depth budgets.
6. The main process launches the platform-specific Rust helper with shell=false, no user-controlled command arguments, a minimal environment, a bounded timeout and stdout/stderr limits.
7. The helper parses the file locally and returns a versioned JSON result. The staging directory is cleaned in a finally path after the helper call, including when the user cancels.
8. The renderer builds a new Notes notebook in memory, previews counts and warnings, then asks the user to confirm.
9. After confirmation, the new notebook is appended to a clone of the current Notes workspace. The combined workspace is validated before persistence. Existing notebooks are preserved.

## Converted in the first pass

- Notebook title and flat section-group display paths.
- Section order and page order.
- Page hierarchy levels converted to Brightdesk page/subpage relationships, with impossible jumps clamped safely and reported.
- Page titles, valid creation/update timestamps and paragraph content.
- Rich-text bold, italic, underline, strikethrough, superscript and subscript runs.
- Safe HTTP, HTTPS and mailto hyperlinks; links are not opened automatically.
- Simple text tables in reading order.
- Visible page tags within Brightdesk Notes limits.
- Parser warnings and unsupported-content warnings; the confirmation preview includes the affected page title when the warning carries one.
- Paragraph tabs and line breaks are retained. Other C0 control bytes in source text are replaced with spaces before the typed result reaches the renderer.

All HTML is constructed from typed data using escaped text and a fixed tag/style allow-list. The helper does not generate HTML.

## Not yet converted

- Embedded image bytes and embedded file bytes are not extracted to the trusted Notes attachment store yet. The affected block stays visible as a warning/placeholder.
- Vector handwriting/ink is not recreated as editable Notes strokes yet. Recognized text may be retained when available; the non-converted drawing is reported.
- Embedded documents/objects and unsupported OneNote structures remain visible warning blocks.
- Source authors and OneNote-specific properties without a corresponding Brightdesk Notes field are not claimed as preserved.
- .onepkg import is not supported.

## Limits and security boundaries

The staging module currently enforces 128 MiB per source file, 256 MiB total copied bytes, 10,000 OneNote files, 20,000 directory entries and 32 directory levels. The Rust helper applies parser-side page, block, text, run, table, warning, recursion and response caps. The section-group depth is capped at 32 levels in both the Rust serializer and Node response validator. The Node helper independently checks its protocol response, staged relative path, process timeout/cancellation and stream sizes.

The parser runs in a separate local process. No OneNote content is uploaded or sent to a remote service. The original OneNote files are read and copied into a temporary staging area; they are not modified.

## Packaging and platform status

- The helper path resolver supports Windows, macOS and Linux.
- The inspection Cancel control, accessible name, live cancellation status and cancel-failure message are translated in en-AU, fr-FR, de-DE and es-ES. Cancellation propagates through the main-process IPC bridge, staging scans/copies and the helper process. The staging directory is cleaned in a `finally` path.
- The Rust workflow builds a native helper for Windows x64 and Linux x64.
- On macOS, the workflow cross-compiles both `aarch64-apple-darwin` and `x86_64-apple-darwin`, combines them with `lipo`, and uploads one universal helper binary for the universal app installer.
- The installer job depends on the Rust helper matrix and downloads the matching platform binary.
- The standalone Brightdesk Notes electron-builder config packages the helper outside ASAR under `resources/onenote-helper/`.
- A pre-package verifier checks that the helper exists, is executable on macOS/Linux, and contains both macOS architecture slices before the installer is built.
- The Rust source has not yet produced a verified build in this work session. Cargo.lock has not been committed, no current three-platform Actions result has been confirmed, and no installed app has yet been accepted on Windows/macOS/Linux.

## Focused test coverage

The current feature branch includes focused tests for staging, process-client protocol/cancellation, the new runtime's cleanup behavior, typed-result conversion, helper resource path mapping, and preview-first UI integration. The current isolated harness results for the new work are:

| Suite | Result |
| --- | ---: |
| Typed OneNote result conversion | 12/12 (isolated source/test harness) |
| OneNote runtime cleanup and cancellation propagation | 7/7 (isolated source/test harness) |
| Helper packaging paths | 3/3 |
| Helper resource verification | 4/4 |
| OneNote UI integration and cancellation wiring | 2 targeted checks passed in isolated source/test harnesses |

Safe rich-text link and text-content checks (HTTP/HTTPS/mailto allowlisting, dropping unsafe URLs, preserving tabs/line breaks and neutralising other control bytes) passed 10/10 in a focused helper harness. The universal helper resource verifier passed 4/4 tests, including macOS arm64+x86_64 slice requirements. The four bundled language packs validate with the translated Cancel label. A staging-cancellation regression test and helper AbortError regression test have been added; they have not yet been run with the repository's native Node test runner. These focused harness checks are not a replacement for the required Node.js 24.22.2 npm test run, Rust cargo test, Rust formatting/Clippy, real OneNote fixtures or native desktop acceptance.
