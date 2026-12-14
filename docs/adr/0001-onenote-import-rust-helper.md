# ADR 0001: Isolate OneNote parsing in a Rust helper process

- Status: Accepted for implementation planning
- Date: 14 December 2026
- Decision owners: Brightdesk Notes maintainers
- Scope: Local import of OneNote `.one` sections and `.onetoc2` notebook folders

## Context

Brightdesk Notes is an Electron product using the repository-required Node.js 24.22.2 runtime. It has no existing Rust workspace, native helper packaging path or OneNote parser. The candidate parser, `msiemens/onenote.rs`, is a Rust library, not a Node-API module. Its current published source is version 2.1.1, uses Rust edition 2024, declares Rust 1.85 as its minimum supported version, and is licensed MPL-2.0.

The parser supports OneNote desktop `.one` section files and `.onetoc2` notebook tables of contents, including nested section groups. It exposes typed page content, timestamps, warnings, images, embedded files, ink and handwriting recognition. It is read-only: it does not write OneNote files.

The 2.1.1 changelog records security hardening for cyclic/repeated outline references, deep recursive structures, chained revision data, malformed ranges and short reads. The parser also has fuzz targets for complete sections, notebooks and object graphs. These are useful safeguards, not proof that every untrusted file is harmless.

## Decision

Use a small **Rust command-line helper process** launched only by the Electron main process. Do not load the parser into the renderer and do not create a Node-API/native addon.

The helper is a separate process with a versioned, bounded JSON protocol over stdin/stdout. This keeps Rust ABI concerns outside the Electron runtime, makes the parsing failure boundary explicit, and lets Windows, macOS and Linux build the same helper interface for their own platform. A parser panic, abort or resource failure therefore terminates the helper rather than the Notes renderer process.

The helper will initially support only:
- `inspect-section`: parse one staged `.one` file;
- `inspect-notebook`: parse a staged `.onetoc2` and its local `.one` section/group files.

The parser dependency will be pinned to the exact version `onenote_parser = "=2.1.1"` with the default `native-fs` feature. Do not enable the optional `onepkg` feature.

## Input isolation and path policy

The main process stages user-selected input before launching the helper:

- A selected `.one` file is copied into a new, private temporary root.
- A selected `.onetoc2` file causes the selected notebook folder to be scanned and only regular `.one` and `.onetoc2` files to be copied, preserving subfolder names required for section groups.
- Symbolic links, special files, non-portable path components, case-insensitive path collisions and files that change during copying are rejected.
- Initial limits are 128 MiB per file, 256 MiB total staged OneNote data, 10,000 staged OneNote files, 20,000 directory entries and 32 directory levels. These are defensive first-pass limits and must be validated against representative customer notebooks before release.
- Each import receives a unique temporary root with restrictive permissions. The original notebook is never modified. The staging root is deleted in a `finally` path after success, failure or cancellation.

The parser itself validates `.onetoc2` references as Windows paths on every host and rejects absolute paths, parent-directory traversal and invalid components. Staging is an additional boundary: it ensures the parser sees only a private copy of selected regular files rather than the customer's live notebook tree.

Do not pass renderer-supplied file paths to the helper. The main process owns the native file dialog result, canonicalises it, stages the files and passes only a relative path below the staging root. Do not invoke the helper through a shell. The main process must enforce a timeout, cancellation, stdout/stderr bounds and strict response validation. Standard output is protocol data only; diagnostics use standard error and are length-limited.

## Protocol contract

Protocol version 1 is one JSON request followed by EOF and exactly one JSON response followed by EOF. The helper does not read commands from environment variables or interpret arbitrary command-line strings.

Request envelope:

```json
{
  "protocolVersion": 1,
  "operation": "inspect-section",
  "inputPath": "Section.one"
}
```

For a notebook, `operation` is `inspect-notebook` and `inputPath` is the staged relative path to the selected `.onetoc2` file.

The helper resolves the relative path beneath its working directory and rejects absolute paths, empty components, `.`, `..`, drive prefixes, alternate separators and paths that escape the staging root. No output path, executable name, shell argument, environment variable or arbitrary parser feature is accepted from the request.

The response envelope contains `protocolVersion`, `status` and either a typed `section`/`notebook` result or a bounded error object. The request and target result shapes are specified in [OneNote helper protocol v1](../ONENOTE_HELPER_PROTOCOL_V1.md). The Node-side client validates the operation-matched result kind, title and warning envelope; deeper typed data validation is a separate main-process gate. Warnings from the parser's `Report` values must be preserved with notebook, section and page context wherever the API exposes it. The renderer must not receive parser-produced HTML or trust parser-provided file names as paths.

Attachments will be written to a main-process-created output subdirectory using generated identifiers, never upstream filenames. The helper response will carry validated metadata and identifiers only. The main process will verify each output file's containment, size, type signature and SHA-256 before moving its bytes into the existing trusted Notes attachment store.

## Why not Node-API

A Node-API bridge would couple parser integration to native module builds and packaging for the Electron/Node ABI, and would execute parsing inside the Electron process. That is avoidable for a read-only import task. The process helper uses a simple stable protocol and can be restarted or terminated independently.

## Why not WebAssembly

A WASM build is possible in the upstream project, but the initial import needs native filesystem access to a staged notebook tree and lazy attachment streams. Adding WASI or a custom virtual filesystem would introduce another integration layer and would not remove the need for file staging, limits and warning conversion. Re-evaluate only if the process helper becomes a demonstrated deployment problem.

## Explicit exclusions

- `.onepkg` remains deferred. The optional upstream package reader decompresses CAB entries into an in-memory snapshot and the inspected API boundary does not provide Brightdesk-configurable per-entry and aggregate expansion limits. Do not enable it until an independently reviewed bounded CAB extraction layer and adversarial archive tests exist.
- Do not access OneDrive, SharePoint, Graph, Microsoft accounts or remote export services. Import is local and offline.
- Do not write or round-trip into the OneNote format.
- Do not claim exact OneNote fidelity. Unsupported structures must appear in an import report rather than being silently discarded.

## Packaging and licence gates

The helper is built from source for Windows x64 and Linux x64. The macOS build cross-compiles arm64 and x86_64 slices and combines them into one universal executable with `lipo`, matching the universal macOS Notes installer. The binary must be included outside Electron ASAR under a private application resource directory and resolved by the main process using a fixed platform mapping. The renderer cannot select the executable path.

Before the helper is distributed:
- generate and commit the Cargo.lock from the shared lockfile job;
- compile and run helper protocol tests plus Clippy on all three operating systems;
- verify the helper binary is included in each desktop installer and is executable with least privilege;
- verify process timeout, cancellation, stdout/stderr limits and cleanup on all supported systems;
- retain the MPL-2.0 licence and notices, and make corresponding MPL-covered source available to recipients as required by the licence;
- add the exact parser source revision and third-party licence entry to Brightdesk notices and the licence verifier.

## Implementation sequence

1. [x] Review the published parser API, 2.1.1 changelog, path checks, typed model and MPL-2.0 licence.
2. [x] Choose the isolated Rust helper process boundary.
3. [x] Add bounded local staging for `.one` and `.onetoc2` inputs, with regression tests.
4. [x] Document the version 1 request, result, attachment and warning schema in `docs/ONENOTE_HELPER_PROTOCOL_V1.md`.
5. [x] Add the Node-side helper client: fixed platform path resolution, path-component symlink checks, no-shell launch, operation-matched JSON response checks, bounded title/warning metadata, output limits, timeout and cancellation. Add focused protocol tests.
6. [x] Add the Rust helper crate and exact `onenote_parser = "=2.1.1"` dependency; implement the version 1 request parser, `.one`/`.onetoc2` parser path and first typed page/text/table conversion in source.
7. [x] Add a three-platform Rust CI workflow that generates a shared Cargo lockfile and runs formatting, tests and release builds on Ubuntu, Windows and macOS.
8. [x] Retain the upstream MPL-2.0 licence and a parser-specific third-party notice.
9. [ ] Obtain and commit the generated Cargo.lock; run and review the Windows, universal macOS and Linux CI results.
10. [x] Add standalone Notes helper resource configuration, platform-matched Rust artifact downloads, and the Electron main-process native inspect bridge.
11. [x] Add preview/confirm and atomic creation of a separate Notes notebook from typed text, rich-text and table results; add main-process cleanup of temporary staged source files.
12. [x] Add a translated OneNote Cancel control through inspection and local attachment storage. Propagate abort signals through main-process IPC, bounded staging and the helper child process; check renderer cancellation before/after each local attachment write and roll back all stored attachments before notebook commit.
13. [x] Complete supported image/embedded-file extraction and bounded editable ink conversion; unsupported structures remain visible warnings/placeholders.
14. [x] Persist recoverable warnings in an escaped, translated OneNote import report page with source page references, warning codes, a 150-detail display cap and an explicit omitted count.
15. [ ] Validate real licensed OneNote fixtures, malformed inputs, resource limits and import fidelity on Windows, macOS and Linux.

**Current state:** the branch contains bounded local staging for .one/.onetoc2, a Node-side no-shell helper client, a Rust helper manifest/source pinned to onenote_parser 2.1.1, a parser-specific MPL-2.0 notice, typed notebook conversion, safe attachment extraction, editable handwriting conversion and a preview/confirm Notes workflow. Recoverable warnings are retained as a translated, bounded OneNote import report page in the imported notebook. Report fields are escaped, warning details are limited to 150 with an omitted-count notice, and the original content page remains selected. Literal section-group path segments are kept distinct from actual nested group paths, including when a source name contains a slash. The Cargo lockfile is still not committed, Rust source has not been compiled in a confirmed successful matrix, and no native Windows/macOS/Linux installer acceptance or real licensed OneNote fixture acceptance is claimed. .onepkg remains deferred until bounded CAB extraction is independently designed and tested.
